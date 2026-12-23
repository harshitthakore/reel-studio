// Picks a background for each scene: your own files, Pixabay stock, or a generated gradient.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateImage } from './images.mjs';

const VIDEO = /\.(mp4|mov|webm|mkv)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const PALETTES = [
  ['0x1a1a40', '0x7b2ff7'],
  ['0x0f3443', '0x34e89e'],
  ['0x42047e', '0xf0544f'],
  ['0x141e30', '0x2a7fff'],
  ['0x3a1c71', '0xd76d77'],
  ['0x000428', '0x005c97'],
];

export async function listMedia(dir) {
  const files = await readdir(dir).catch(() => []);
  return files.filter((f) => VIDEO.test(f) || IMAGE.test(f)).sort().map((f) => path.join(dir, f));
}

async function cached(file, maxAgeMs, produce) {
  const info = await stat(file).catch(() => null);
  if (info && Date.now() - info.mtimeMs < maxAgeMs) return readFile(file);
  const data = await produce();
  await writeFile(file, data);
  return data;
}

// Pixabay's API terms ask for 24 h response caching and no permanent hotlinking,
// so both the search result and the clip are kept on disk.
async function pixabay({ query, key, cacheDir, used }) {
  await mkdir(cacheDir, { recursive: true });
  const id = createHash('sha1').update(query.toLowerCase()).digest('hex').slice(0, 16);
  const body = await cached(path.join(cacheDir, `${id}.json`), 24 * 3600_000, async () => {
    const url = new URL('https://pixabay.com/api/videos/');
    url.search = new URLSearchParams({ key, q: query.slice(0, 100), per_page: '20', safesearch: 'true' });
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  });
  const hits = JSON.parse(body.toString()).hits || [];
  const hit = hits.find((h) => !used.has(h.id));
  if (!hit) return null;
  used.add(hit.id);
  const rendition = [hit.videos.medium, hit.videos.small, hit.videos.tiny].find((v) => v?.url);
  const clip = path.join(cacheDir, `${Number(hit.id)}.mp4`);
  await cached(clip, Infinity, async () => {
    const res = await fetch(rendition.url, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`Pixabay download HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  });
  return { type: 'video', file: clip, credit: `Video by ${hit.user} on Pixabay: ${hit.pageURL}` };
}

/**
 * source: 'auto' (my media, then Pixabay, then generated) | 'ai' | 'media' | 'pixabay' | 'generated'
 */
export async function pickVisual({ source, index, query, mediaFiles, pixabayKey, cacheDir, used, warn, ai }) {
  if (source === 'ai') {
    try {
      await generateImage(ai);
      return { type: 'image', file: ai.file };
    } catch (err) {
      warn(`AI image for scene ${index + 1} failed (${err.message}), using a generated background.`);
    }
  }
  if ((source === 'auto' || source === 'media') && mediaFiles.length) {
    const file = mediaFiles[index % mediaFiles.length];
    return { type: VIDEO.test(file) ? 'video' : 'image', file };
  }
  if ((source === 'auto' || source === 'pixabay') && pixabayKey && query) {
    try {
      const found = await pixabay({ query, key: pixabayKey, cacheDir, used });
      if (found) return found;
      warn(`No Pixabay clip for "${query}", using a generated background.`);
    } catch (err) {
      // Never let the key reach logs or the UI.
      warn(`Pixabay failed (${err.message.replaceAll(pixabayKey, '***')}), using a generated background.`);
    }
  }
  return { type: 'generated', colors: PALETTES[index % PALETTES.length] };
}
