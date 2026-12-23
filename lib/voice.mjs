import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './run.mjs';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tts.ps1');
const powershell = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script];

export async function listVoices() {
  const out = await run('powershell.exe', [...powershell, '-ListVoices']);
  return out.split(/\r?\n/).filter(Boolean);
}

/**
 * Speak `text` into <dir>/<name>.wav.
 * Returns word timings [{ word, start }] in seconds.
 */
export async function speak({ text, dir, name, voice = '' }) {
  const textFile = path.join(dir, `${name}.txt`);
  const wav = path.join(dir, `${name}.wav`);
  const eventsFile = path.join(dir, `${name}.words`);
  await writeFile(textFile, text, 'utf8');
  const args = [...powershell, '-TextFile', textFile, '-OutWav', wav, '-EventsFile', eventsFile];
  if (voice) args.push('-Voice', voice);
  await run('powershell.exe', args);
  return { wav, words: wordTimings(text, await readFile(eventsFile, 'utf8')) };
}

/** Map the engine's "charPosition,seconds" lines onto the words of the original text. */
export function wordTimings(text, events) {
  const marks = events
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split(',').map(Number));
  return [...text.matchAll(/\S+/g)].map((m) => {
    const end = m.index + m[0].length;
    const hit = marks.find(([pos]) => pos >= m.index && pos < end);
    return { word: m[0], start: hit ? hit[1] : null };
  });
}
