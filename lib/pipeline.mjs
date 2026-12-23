import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { imagePrompt } from './images.mjs';
import { buildAss } from './captions.mjs';
import { assemble, duration, findMusic, renderScene } from './render.mjs';
import { pickStyle, writeScript } from './script.mjs';
import { loadSkills } from './skills.mjs';
import { listMedia, pickVisual } from './visuals.mjs';
import { speak } from './voice.mjs';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUTPUT = path.join(ROOT, 'output');

export async function generateReel(
  { id, idea, model, style = 'auto', seconds = 30, voice = '', source = 'auto', captions = 'headline' },
  progress = () => {},
) {
  const dir = path.join(OUTPUT, id);
  await mkdir(dir, { recursive: true });
  const warnings = [];
  const warn = (message) => warnings.push(message);

  progress('Loading skills', 2);
  const skills = await loadSkills(path.join(ROOT, 'skills'));
  const core = skills.filter((s) => s.type === 'core');
  const styles = skills.filter((s) => s.type === 'style');

  let chosen = styles.find((s) => s.id === style);
  if (!chosen && styles.length) {
    progress('Choosing a style skill (the first run also loads the model)', 5);
    chosen = await pickStyle({ model, idea, styles });
  }

  progress(`Writing the script with skill "${chosen?.name ?? 'none'}"`, 12);
  const writing = `Writing the script with skill "${chosen?.name ?? 'none'}"`;
  const script = await writeScript({
    model,
    idea,
    seconds,
    skills: chosen ? [...core, chosen] : core,
    withImages: source === 'ai',
    // A full script is very roughly 2,000 characters; show real movement while it is written.
    onText: (text) => progress(`${writing} (${text.length} characters)`, 12 + Math.min(27, text.length / 75)),
  });
  await writeFile(path.join(dir, 'script.json'), JSON.stringify(script, null, 2), 'utf8');

  const mediaFiles = await listMedia(path.join(ROOT, 'media'));
  const used = new Set();
  const credits = [];
  const clips = [];

  for (const [i, scene] of script.scenes.entries()) {
    const n = i + 1;
    const step = 40 + (i / script.scenes.length) * 50;
    progress(`Scene ${n}/${script.scenes.length}: voiceover`, step);
    const { wav, words } = await speak({ text: scene.narration, dir, name: `scene${n}`, voice });
    const length = (await duration(wav)) + 0.15;
    await writeFile(path.join(dir, `scene${n}.ass`), buildAss({ headline: scene.headline, words, duration: length, style: captions }), 'utf8');

    if (source === 'ai') progress(`Scene ${n}/${script.scenes.length}: drawing the picture`, step + 2);
    const visual = await pickVisual({
      source,
      index: i,
      query: scene.visual,
      mediaFiles,
      pixabayKey: process.env.PIXABAY_API_KEY,
      cacheDir: path.join(ROOT, 'cache'),
      used,
      warn,
      ai: {
        prompt: imagePrompt(scene),
        accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
        token: process.env.CLOUDFLARE_API_TOKEN,
        file: path.join(dir, `scene${n}.jpg`),
      },
    });
    if (visual.credit) credits.push(visual.credit);

    progress(`Scene ${n}/${script.scenes.length}: rendering`, step + 4);
    await renderScene({ dir, visual, wav, ass: `scene${n}.ass`, seconds: length, out: `scene${n}.mp4` });
    clips.push(`scene${n}.mp4`);
  }

  progress('Assembling the final video', 92);
  const music = await findMusic(path.join(ROOT, 'music'));
  await assemble({ dir, clips, music, out: 'reel.mp4' });

  const post = [script.caption, script.hashtags.join(' '), ...credits].filter(Boolean).join('\n\n');
  await writeFile(path.join(dir, 'post.txt'), post, 'utf8');

  progress('Done', 100);
  return {
    id,
    title: script.title,
    style: chosen?.name ?? null,
    seconds: await duration(path.join(dir, 'reel.mp4')),
    video: `/output/${id}/reel.mp4`,
    file: path.join(dir, 'reel.mp4'),
    scenes: script.scenes,
    post,
    warnings,
  };
}
