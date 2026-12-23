import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateImage } from '../lib/images.mjs';
import { assTime, buildAss, fillTimings } from '../lib/captions.mjs';
import { readStream } from '../lib/ollama.mjs';
import { bodySceneCount, normalizeScript } from '../lib/script.mjs';
import { loadSkills, parseSkill } from '../lib/skills.mjs';
import { wordTimings } from '../lib/voice.mjs';

test('skills load with frontmatter', async () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
  const skills = await loadSkills(dir);
  assert.ok(skills.some((s) => s.type === 'core'));
  assert.ok(skills.filter((s) => s.type === 'style').length >= 5);
  assert.ok(skills.every((s) => s.description && s.body));
  assert.equal(parseSkill('just text', 'x').type, 'style');
});

test('caption times are formatted and ordered', () => {
  assert.equal(assTime(61.237), '0:01:01.24');
  const t = fillTimings([{ word: 'a', start: 0 }, { word: 'b', start: null }, { word: 'c', start: 9 }], 2);
  assert.ok(t[1].start >= t[0].start);
  assert.equal(t[2].start, 2);
});

test('content cannot inject ASS override codes', () => {
  const ass = buildAss({ headline: '{\\fs500}big', words: [{ word: '{\\an5}hi', start: 0 }], duration: 1 });
  assert.ok(!ass.includes('{\\fs500}'));
  assert.ok(!ass.includes('{\\an5}'));
});

test('word timings map onto the original words', () => {
  assert.deepEqual(wordTimings('Hi there friend', '0,0.1\n3,0.4'), [
    { word: 'Hi', start: 0.1 },
    { word: 'there', start: 0.4 },
    { word: 'friend', start: null },
  ]);
});

test('script output is cleaned', () => {
  const scene = { narration: 'Go **now** 🚀', headline: 'one two three four five six seven', visual: 'road' };
  const s = normalizeScript({ title: 't', hook: scene, body: [], cta: scene, hashtags: ['#a b', 'ab', '!'] });
  assert.equal(s.scenes[0].narration, 'Go now');
  assert.equal(s.scenes[0].headline.split(' ').length, 6);
  assert.deepEqual(s.hashtags, ['#ab']);
});

test('Ollama stream chunks are joined, even when a line is split', async () => {
  const enc = new TextEncoder();
  const parts = ['{"message":{"content":"{\\"a\\""}}\n{"mess', 'age":{"content":":1}"}}\n{"done":true}\n'];
  assert.equal(await readStream(parts.map((p) => enc.encode(p))), '{"a":1}');
});

test('a numbered idea sets the scene count', () => {
  assert.equal(bodySceneCount('3 habits that help students focus', 30), 3);
  assert.equal(bodySceneCount('5 common money mistakes', 15), 5);
  assert.equal(bodySceneCount('Promote my 2 year old bakery', 45), 6);
});

test('karaoke captions are capitals that stay highlighted, without a headline', () => {
  const ass = buildAss({ headline: 'Title', words: [{ word: 'you', start: 0 }, { word: 'pick', start: 0.5 }], duration: 1, style: 'karaoke' });
  assert.ok(!ass.includes('TITLE'));
  assert.ok(ass.includes('{\\c&H00E5FF&}YOU{\\c&HFFFFFF&} {\\c&H00E5FF&}PICK'));
});

test('AI image replies are saved and errors are reported', async () => {
  const file = path.join(os.tmpdir(), `reel-studio-test-${process.pid}.jpg`);
  const base = { prompt: 'p', accountId: 'a'.repeat(32), token: 't', file };
  const reply = (status, body) => async () => ({ ok: status === 200, status, json: async () => body });
  await generateImage({ ...base, fetcher: reply(200, { result: { image: Buffer.from('jpg').toString('base64') } }) });
  assert.equal(await readFile(file, 'utf8'), 'jpg');
  await rm(file);
  await assert.rejects(generateImage({ ...base, fetcher: reply(401, { errors: [{ message: 'bad token' }] }) }), /401: bad token/);
});
