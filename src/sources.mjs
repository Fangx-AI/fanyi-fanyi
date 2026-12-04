// Loads the upstream prompt collections into one normalised shape.
// Raw downloads live in .cache/ (git-ignored); only the normalised corpus is
// committed, so rebuilding never depends on the network at runtime.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasCJK } from './tokenize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache');

export const SOURCES = {
  'prompts.chat': {
    label: 'prompts.chat (Awesome ChatGPT Prompts)',
    repo: 'https://github.com/f/prompts.chat',
    license: 'CC0-1.0',
    prior: 0.0,
    files: { csv: 'https://raw.githubusercontent.com/f/prompts.chat/main/prompts.csv' },
  },
  aishort: {
    label: 'AI Short (ChatGPT-Shortcut)',
    repo: 'https://github.com/rockbenben/ChatGPT-Shortcut',
    license: 'MIT',
    prior: 0.05,
    files: {
      zh: 'https://raw.githubusercontent.com/rockbenben/ChatGPT-Shortcut/main/src/data/prompt_zh-Hans.json',
      en: 'https://raw.githubusercontent.com/rockbenben/ChatGPT-Shortcut/main/src/data/prompt_en.json',
    },
  },
};

async function ensure(url, name, { refresh = false } = {}) {
  const file = path.join(CACHE, name);
  if (fs.existsSync(file) && !refresh) return fs.readFileSync(file, 'utf8');
  fs.mkdirSync(CACHE, { recursive: true });
  const res = await fetch(url, { headers: { 'user-agent': 'fanyi-build/1.0' } });
  if (!res.ok) throw new Error(`下载失败 ${url} -> HTTP ${res.status}`);
  const text = await res.text();
  fs.writeFileSync(file, text);
  return text;
}

export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

/** prompts.chat: act / prompt / for_devs / type / contributor */
function loadPromptsChat(text) {
  const rows = parseCSV(text);
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = {
    act: header.indexOf('act'),
    prompt: header.indexOf('prompt'),
    type: header.indexOf('type'),
  };
  const seen = new Set();
  const out = [];
  for (const r of rows.slice(1)) {
    const title = (r[idx.act] || '').trim();
    const prompt = (r[idx.prompt] || '').trim();
    if (!title || !prompt) continue;
    let id = `pc-${fnv1a(title.toLowerCase())}`;
    while (seen.has(id)) id = `${id}x`;
    seen.add(id);
    out.push({
      id,
      source: 'prompts.chat',
      sourceId: title,
      url: `https://prompts.chat/prompts/${encodeURIComponent(title.toLowerCase().replace(/\s+/g, '-'))}`,
      title,
      titleAlt: '',
      desc: '',
      prompt,
      tags: (r[idx.type] || '').toLowerCase() === 'structured' ? ['structured'] : [],
      kind: (r[idx.type] || 'TEXT').toLowerCase(),
      popularity: 0,
    });
  }
  return out;
}

/** AI Short: bilingual entries with Chinese description + usage remark. */
function loadAIShort(zhText, enText) {
  const zh = JSON.parse(zhText);
  const en = JSON.parse(enText);
  const enById = new Map(en.map((e) => [e.id, e]));
  const out = [];
  for (const item of zh) {
    const z = item['zh-Hans'];
    if (!z || !z.prompt) continue;
    const e = enById.get(item.id)?.en || {};
    const desc = (z.remark || z.description || '').trim();
    out.push({
      id: `as-${String(item.id).padStart(4, '0')}`,
      source: 'aishort',
      sourceId: String(item.id),
      url: item.website || SOURCES.aishort.repo,
      title: z.title.trim(),
      titleAlt: (e.title || '').trim(),
      desc: desc.length > 200 ? desc.slice(0, 200) : desc,
      prompt: z.prompt.trim(),
      tags: Array.isArray(item.tags) ? item.tags : [],
      kind: 'text',
      popularity: Number(item.weight) || 0,
    });
  }
  return out;
}

export async function loadSources({ refresh = false } = {}) {
  const entries = [];
  const report = {};

  const pc = await ensure(SOURCES['prompts.chat'].files.csv, 'prompts.chat.csv', { refresh });
  entries.push(...loadPromptsChat(pc));
  report['prompts.chat'] = { loaded: entries.length };

  const before = entries.length;
  const zh = await ensure(SOURCES.aishort.files.zh, 'aishort.zh.json', { refresh });
  const enText = await ensure(SOURCES.aishort.files.en, 'aishort.en.json', { refresh });
  entries.push(...loadAIShort(zh, enText));
  report.aishort = { loaded: entries.length - before };

  return { entries, report };
}

export { ROOT, CACHE, hasCJK };
