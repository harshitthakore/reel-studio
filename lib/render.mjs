import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { run } from './run.mjs';

const W = 1080;
const H = 1920;
const FPS = 30;

export async function duration(file) {
  const out = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number(out.trim());
}

function background(visual, seconds) {
  const cover = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`;
  if (visual.type === 'video') {
    return {
      input: ['-stream_loop', '-1', '-i', visual.file],
      filter: `${cover(W, H)},fps=${FPS},eq=brightness=-0.08`,
    };
  }
  if (visual.type === 'image') {
    return {
      input: ['-loop', '1', '-framerate', String(FPS), '-i', visual.file],
      // Slow "Ken Burns" zoom; upscaling first keeps it from jittering.
      filter: `${cover(1620, 2880)},zoompan=z='min(1+0.0007*on,1.2)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},eq=brightness=-0.08`,
    };
  }
  const [c0, c1] = visual.colors;
  return {
    input: ['-f', 'lavfi', '-i', `gradients=s=${W / 4}x${H / 4}:c0=${c0}:c1=${c1}:speed=0.02:r=${FPS}:d=${seconds}`],
    filter: `scale=${W}:${H},vignette=PI/5`,
  };
}

/** Render one scene. `ass` and `out` are file names inside `dir` (avoids filter path escaping). */
export async function renderScene({ dir, visual, wav, ass, seconds, out }) {
  const bg = background(visual, seconds);
  await run(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      ...bg.input,
      '-i', wav,
      '-filter_complex', `[0:v]${bg.filter},ass=${ass},format=yuv420p[v];[1:a]aresample=48000,apad[a]`,
      '-map', '[v]', '-map', '[a]',
      '-t', seconds.toFixed(3),
      '-r', String(FPS),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21',
      '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
      out,
    ],
    { cwd: dir },
  );
}

export async function findMusic(dir) {
  const files = (await readdir(dir).catch(() => [])).filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f));
  return files.length ? path.join(dir, files[Math.floor(Math.random() * files.length)]) : null;
}

/** Join the scenes, optionally duck music under the voice, and normalise loudness. */
export async function assemble({ dir, clips, music, out }) {
  await writeFile(path.join(dir, 'scenes.txt'), clips.map((c) => `file '${c}'`).join('\n'), 'utf8');
  const inputs = ['-f', 'concat', '-safe', '0', '-i', 'scenes.txt'];
  const loudness = 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000';
  let filter = `[0:a]${loudness}[a]`;
  if (music) {
    inputs.push('-stream_loop', '-1', '-i', music);
    filter =
      '[0:a]asplit=2[voice][key];[1:a]volume=0.25,aresample=48000[m];' +
      '[m][key]sidechaincompress=threshold=0.03:ratio=8:release=400[duck];' +
      `[voice][duck]amix=inputs=2:duration=first:normalize=0,${loudness}[a]`;
  }
  await run(
    'ffmpeg',
    ['-y', '-v', 'error', ...inputs, '-filter_complex', filter, '-map', '0:v', '-map', '[a]',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out],
    { cwd: dir },
  );
}
