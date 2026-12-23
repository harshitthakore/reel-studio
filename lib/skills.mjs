// A "skill" is a folder in skills/ holding a SKILL.md: frontmatter + instructions.
// The same layout as Agent Skills, so many public skills can be dropped in and trimmed.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export function parseSkill(text, folder) {
  const match = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const meta = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const kv = line.match(/^([\w-]+):\s*(.*)$/);
      if (kv) meta[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return {
    id: folder,
    name: meta.name || folder,
    description: meta.description || '',
    // "core" skills are always applied; "style" skills are chosen per reel.
    type: meta.type === 'core' ? 'core' : 'style',
    body: (match ? match[2] : text).trim(),
  };
}

export async function loadSkills(dir) {
  const skills = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    try {
      const text = await readFile(path.join(dir, entry.name, 'SKILL.md'), 'utf8');
      skills.push(parseSkill(text, entry.name));
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  return skills.sort((a, b) => a.id.localeCompare(b.id));
}
