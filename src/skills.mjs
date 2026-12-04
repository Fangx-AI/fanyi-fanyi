// Find the skills already installed on this machine, so 师爷 can hand the job
// over instead of doing it himself. We only read frontmatter — name and
// description are all it takes to know whether a skill fits.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Where agents keep their skills. Override with FANYI_SKILL_DIRS (path-list). */
export function skillRoots({ extra = [] } = {}) {
  const home = os.homedir();
  const roots = [];
  const env = process.env.FANYI_SKILL_DIRS;
  if (env) roots.push(...env.split(path.delimiter).filter(Boolean));
  roots.push(
    path.join(home, '.dsh', 'skills'),
    path.join(home, '.claude', 'skills'),
    path.join(home, '.agents', 'skills'),
    path.join(home, '.codex', 'skills'),
  );
  roots.push(...extra);
  return [...new Set(roots.map((r) => path.resolve(r)))];
}

const unquote = (s) => s.replace(/^["']|["']$/g, '').trim();

/**
 * Minimal YAML frontmatter reader: `key: value`, quoted strings, and the two
 * block scalars (`|` keeps newlines, `>` folds). Nested maps such as
 * `metadata:` are indented, so they simply don't match a top-level key.
 */
export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const lines = m[1].split(/\r?\n/);
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const hit = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[i]);
    if (!hit) continue;
    const [, key, rest] = hit;
    if (rest === '|' || rest === '>' || rest === '|-' || rest === '>-') {
      const buf = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === '')) {
        buf.push(lines[++i].trim());
      }
      out[key] = (rest.startsWith('|') ? buf.join('\n') : buf.join(' ')).trim();
      continue;
    }
    out[key] = unquote(rest);
  }
  return out;
}

/** Read one skill directory. Returns null when it isn't a skill. */
export function readSkill(dir) {
  const file = path.join(dir, 'SKILL.md');
  if (!fs.existsSync(file)) return null;
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  const fm = parseFrontmatter(raw);
  const hasMeta = /^metadata:/m.test(raw);
  const description = (fm.description || '').replace(/\s+/g, ' ').trim();
  if (!description) return null;
  return {
    name: String(fm.name || path.basename(dir)).trim(),
    description,
    dir,
    // A version/license block means somebody packages and maintains it, even
    // when there is no public repo to count stars on.
    packaged: hasMeta,
  };
}

/** All skills under the roots, first root wins when names collide. */
export function discoverSkills({ roots = skillRoots(), extra = [] } = {}) {
  const seen = new Map();
  // The same skill is often installed for several agents, and its frontmatter
  // name doesn't always match the directory (chatcut-video-translation ships as
  // `video-translation`). Keying on both keeps one copy — the first root wins.
  const seenDirs = new Set();
  const all = [...roots, ...extra];
  // How many agents ship the same skill — the only "热度" signal that is
  // actually observable on this machine.
  const installed = new Map();
  for (const root of all) {
    if (!fs.existsSync(root)) continue;
    try {
      for (const e of fs.readdirSync(root, { withFileTypes: true })) {
        if (!e.isDirectory()) continue;
        installed.set(e.name, (installed.get(e.name) || 0) + 1);
      }
    } catch {
      /* unreadable root: skip */
    }
  }
  for (const root of all) {
    if (!fs.existsSync(root)) continue;
    let entries;
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (seenDirs.has(entry.name)) continue;
      const skill = readSkill(path.join(root, entry.name));
      if (!skill || seen.has(skill.name)) continue;
      seenDirs.add(entry.name);
      seen.set(skill.name, { ...skill, installs: installed.get(entry.name) || 1 });
    }
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}
