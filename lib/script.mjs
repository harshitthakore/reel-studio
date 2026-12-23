import { chatJSON } from './ollama.mjs';

const BODY_SCENES = { 15: 2, 30: 4, 45: 6 };

const str = { type: 'string' };
const sceneSchema = {
  type: 'object',
  properties: { narration: str, headline: str, visual: str },
  required: ['narration', 'headline', 'visual'],
};

export function scriptSchema(bodyCount, withImages = false) {
  const scene = withImages
    ? {
        type: 'object',
        properties: { ...sceneSchema.properties, image: str },
        required: [...sceneSchema.required, 'image'],
      }
    : sceneSchema;
  return {
    type: 'object',
    properties: {
      title: str,
      hook: scene,
      body: { type: 'array', items: scene, minItems: bodyCount, maxItems: bodyCount },
      cta: scene,
      caption: str,
      hashtags: { type: 'array', items: str, minItems: 3, maxItems: 8 },
    },
    required: ['title', 'hook', 'body', 'cta', 'caption', 'hashtags'],
  };
}

export async function pickStyle({ model, idea, styles }) {
  if (styles.length === 1) return styles[0];
  const menu = styles.map((s) => `- ${s.id}: ${s.description}`).join('\n');
  const { style } = await chatJSON({
    model,
    temperature: 0,
    system: 'Pick the single best video style for the idea.',
    user: `Styles:\n${menu}\n\nIdea: ${idea}`,
    schema: {
      type: 'object',
      properties: { style: { type: 'string', enum: styles.map((s) => s.id) } },
      required: ['style'],
    },
  });
  return styles.find((s) => s.id === style) || styles[0];
}

/** Drop emoji and markdown that neither the voice nor the caption font handles well. */
export function clean(text) {
  return String(text ?? '')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeScript(raw) {
  const scenes = [raw.hook, ...(raw.body || []), raw.cta]
    .map((s) => ({
      narration: clean(s?.narration),
      headline: clean(s?.headline).split(' ').slice(0, 6).join(' '),
      visual: clean(s?.visual),
      ...(s?.image && { image: clean(s.image) }),
    }))
    .filter((s) => s.narration);
  if (scenes.length < 2) throw new Error('The model returned an empty script. Try a more detailed idea.');
  return {
    title: clean(raw.title) || scenes[0].headline || 'Reel',
    scenes,
    caption: String(raw.caption ?? '').trim(),
    hashtags: [...new Set((raw.hashtags || []).map((h) => '#' + String(h).replace(/[^\p{L}\p{N}_]/gu, '')))].filter(
      (h) => h.length > 1,
    ),
  };
}

const LIST = /\b([2-6])\b[^.!?\d]{0,30}?\b(?:habits|tips|ways|steps|mistakes|myths|reasons|things|facts|ideas|hacks|rules|secrets)\b/i;

/** "3 habits ..." needs exactly 3 body scenes; otherwise the length decides. */
export function bodySceneCount(idea, seconds) {
  return Number(idea.match(LIST)?.[1]) || (BODY_SCENES[seconds] ?? BODY_SCENES[30]);
}

export async function writeScript({ model, idea, seconds, skills, withImages = false, onText }) {
  const bodyCount = bodySceneCount(idea, seconds);
  const system = [
    'You write scripts for vertical short videos (Instagram Reels, TikTok, YouTube Shorts).',
    ...skills.map((s) => `## Skill: ${s.name}\n${s.body}`),
    '## Output rules',
    'narration: the exact words the voiceover says. Plain spoken English. Hook and call to action: one sentence. Each body scene: two sentences and 16 to 22 words, first what to do, then why it helps. No emoji, no stage directions.',
    'headline: 2 to 5 words shown large on screen. The hook headline names the topic, not one tip.',
    'Body scenes hold content only. Asking to save, follow or comment belongs in the call-to-action scene alone.',
    'visual: 1 to 3 simple words to search stock footage with, naming something a camera can film.',
    'Never invent statistics, quotes, prices or testimonials. Use only facts given in the idea or common knowledge.',
    ...(withImages ? ['image: one sentence describing the picture for this scene: who or what, doing what, where.'] : []),
  ].join('\n\n');
  const user = `Idea: ${idea}\n\nWrite a reel of about ${seconds} seconds: one hook scene, exactly ${bodyCount} body scenes, one call-to-action scene.`;
  return normalizeScript(await chatJSON({ model, system, user, schema: scriptSchema(bodyCount, withImages), onText }));
}
