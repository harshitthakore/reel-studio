// AI scene images from Cloudflare Workers AI (FLUX.1 schnell), which has a free daily allowance.
import { writeFile } from 'node:fs/promises';

const MODEL = '@cf/black-forest-labs/flux-1-schnell';

// Repeated in every prompt so the scenes look like one film. Edit to change the look or the character.
export const LOOK =
  'High quality 3D animated movie style, soft cinematic lighting, warm colors, shallow depth of field. ' +
  'If a person appears, it is the same young adult with short black hair and a teal shirt. ' +
  'Main subject in the middle of the frame. No text, no letters, no watermark.';

export function imagePrompt(scene) {
  return `${scene.image || `${scene.visual}. ${scene.narration}`} ${LOOK}`.slice(0, 2048);
}

export async function generateImage({ prompt, accountId, token, file, fetcher = fetch }) {
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('CLOUDFLARE_ACCOUNT_ID should be 32 letters and digits');
  const res = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, steps: 6 }),
    signal: AbortSignal.timeout(120_000),
  });
  const data = await res.json().catch(() => ({}));
  const image = data.result?.image;
  if (!res.ok || !image) {
    throw new Error(`Cloudflare HTTP ${res.status}: ${data.errors?.[0]?.message ?? 'no image returned'}`);
  }
  await writeFile(file, Buffer.from(image, 'base64'));
}
