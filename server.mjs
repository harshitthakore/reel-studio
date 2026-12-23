import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { listModels } from './lib/ollama.mjs';
import { generateReel, OUTPUT, ROOT } from './lib/pipeline.mjs';
import { loadSkills } from './lib/skills.mjs';
import { listVoices } from './lib/voice.mjs';

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const PORT = Number(process.env.PORT) || 8787;
const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const jobs = new Map();
let queue = Promise.resolve(); // one render at a time: the model and ffmpeg both want the whole CPU

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJSON(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20_000) throw new Error('Request too large');
  }
  return JSON.parse(raw);
}

const hasCloudflare = () => Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);

export function validate(body) {
  const idea = String(body.idea ?? '').trim();
  if (idea.length < 3 || idea.length > 2000) throw new Error('Idea must be between 3 and 2000 characters.');
  const model = String(body.model ?? '').trim();
  if (body.source === 'ai' && !hasCloudflare()) {
    throw new Error('AI images need CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env. Restart after saving.');
  }
  if (!model) throw new Error('Choose an Ollama model.');
  return {
    idea,
    model,
    style: String(body.style || 'auto'),
    voice: String(body.voice || ''),
    seconds: [15, 30, 45].includes(Number(body.seconds)) ? Number(body.seconds) : 30,
    source: ['auto', 'ai', 'media', 'pixabay', 'generated'].includes(body.source) ? body.source : 'auto',
    captions: body.captions === 'karaoke' ? 'karaoke' : 'headline',
  };
}

function start(input) {
  const id = `${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${randomUUID().slice(0, 6)}`;
  const job = { id, status: 'queued', step: 'Waiting for the previous reel', percent: 0 };
  jobs.set(id, job);
  queue = queue.then(async () => {
    job.status = 'running';
    try {
      job.result = await generateReel({ id, ...input }, (step, percent) => Object.assign(job, { step, percent }));
      job.status = 'done';
    } catch (err) {
      console.error(err);
      Object.assign(job, { status: 'error', error: err.message });
    }
  });
  return job;
}

async function serveVideo(req, res, id) {
  const file = path.join(OUTPUT, id, 'reel.mp4');
  const info = await stat(file).catch(() => null);
  if (!info) return send(res, 404, { error: 'Not found' });
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  let from = 0;
  let to = info.size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      from = Number(range[1]);
      if (range[2]) to = Math.min(to, Number(range[2]));
    } else {
      from = Math.max(0, info.size - Number(range[2]));
    }
    if (from > to) {
      res.writeHead(416, { 'content-range': `bytes */${info.size}` });
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader('content-range', `bytes ${from}-${to}/${info.size}`);
  }
  res.setHeader('content-type', 'video/mp4');
  res.setHeader('accept-ranges', 'bytes');
  res.setHeader('content-length', to - from + 1);
  createReadStream(file, { start: from, end: to }).pipe(res);
}

async function handle(req, res) {
  // Only this computer's own page may use the API (blocks DNS rebinding and cross-site posts).
  if (!ALLOWED_HOSTS.has(req.headers.host)) return send(res, 403, { error: 'Forbidden host' });
  const { pathname } = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(await readFile(path.join(ROOT, 'public', 'index.html')));
  }
  if (req.method === 'GET' && pathname === '/api/options') {
    const [models, voices, skills] = await Promise.all([
      listModels().catch(() => []),
      listVoices().catch(() => []),
      loadSkills(path.join(ROOT, 'skills')),
    ]);
    return send(res, 200, {
      models,
      voices,
      styles: skills.filter((s) => s.type === 'style').map(({ id, name, description }) => ({ id, name, description })),
      pixabay: Boolean(process.env.PIXABAY_API_KEY),
      cloudflare: hasCloudflare(),
    });
  }
  if (req.method === 'POST' && pathname === '/api/reels') {
    if (!req.headers['content-type']?.startsWith('application/json')) return send(res, 415, { error: 'Send JSON' });
    try {
      return send(res, 202, start(validate(await readJSON(req))));
    } catch (err) {
      return send(res, 400, { error: err.message });
    }
  }
  const job = pathname.match(/^\/api\/reels\/([\w-]+)$/);
  if (req.method === 'GET' && job) {
    return jobs.has(job[1]) ? send(res, 200, jobs.get(job[1])) : send(res, 404, { error: 'Unknown job' });
  }
  const video = pathname.match(/^\/output\/([\w-]+)\/reel\.mp4$/);
  if (req.method === 'GET' && video) return serveVideo(req, res, video[1]);
  send(res, 404, { error: 'Not found' });
}

createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: err.message });
    else res.destroy();
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Reel Studio running at http://localhost:${PORT}`));
