#!/usr/bin/env node
// Build the committed corpus: fetch raw sources -> normalise -> filter -> dedupe
// -> data/prompts.jsonl + data/manifest.json

import fs from 'node:fs';
import path from 'node:path';
import { loadSources, SOURCES, ROOT } from './sources.mjs';
import { checkEntry, qualityScore } from './quality.mjs';
import { cjkRatio, normalize } from './tokenize.mjs';
import { hydrate } from './doc.mjs';
import { genreOf } from './genre.mjs';

const DATA = path.join(ROOT, 'data');

const args = process.argv.slice(2);
const refresh = args.includes('--refresh');

const { entries: raw, report } = await loadSources({ refresh });

const dropped = new Map();
const drop = (reason) => dropped.set(reason, (dropped.get(reason) || 0) + 1);

const seenPrompt = new Set();
const kept = [];
for (const entry of raw) {
  const bad = checkEntry(entry);
  if (bad) { drop(bad); continue; }

  // Exact duplicate bodies (the two upstreams overlap on the classic prompts,
  // and prompts.chat itself has repeats under different titles).
  const key = normalize(entry.prompt).slice(0, 4000);
  if (seenPrompt.has(key)) { drop('duplicate'); continue; }
  seenPrompt.add(key);

  // Display language follows the title the user actually reads; prompt bodies
  // are usually English even for Chinese-labelled entries.
  entry.lang = cjkRatio(entry.title) > 0.12 ? 'zh' : 'en';
  entry.genre = genreOf(entry);
  entry.quality = qualityScore(entry, SOURCES[entry.source]?.prior || 0);
  kept.push(entry);
}

kept.sort((a, b) => (a.source === b.source ? a.id.localeCompare(b.id) : a.source.localeCompare(b.source)));

fs.mkdirSync(DATA, { recursive: true });
const lines = kept.map((e) => {
  const { id, source, sourceId, url, title, titleAlt, desc, prompt, tags, lang, popularity, quality, kind, genre } = e;
  return JSON.stringify({ id, source, sourceId, url, title, titleAlt, desc, prompt, tags, lang, popularity, quality, kind, genre });
});
fs.writeFileSync(path.join(DATA, 'prompts.jsonl'), lines.join('\n') + '\n');

const perSource = {};
let tokensTotal = 0;
for (const e of kept) tokensTotal += hydrate(e).tokens.length;

for (const e of kept) {
  perSource[e.source] = (perSource[e.source] || 0) + 1;
}

const manifest = {
  name: '翻译翻译',
  version: '0.1.0',
  builtAt: new Date().toISOString(),
  total: kept.length,
  perSource,
  dropped: Object.fromEntries(dropped),
  languages: kept.reduce((acc, e) => ((acc[e.lang] = (acc[e.lang] || 0) + 1), acc), {}),
  genres: kept.reduce((acc, e) => ((acc[e.genre] = (acc[e.genre] || 0) + 1), acc), {}),
  avgPromptChars: Math.round(kept.reduce((n, e) => n + e.prompt.length, 0) / Math.max(1, kept.length)),
  avgTokens: Math.round(tokensTotal / Math.max(1, kept.length)),
  sources: Object.fromEntries(
    Object.entries(SOURCES).map(([k, v]) => [k, { label: v.label, repo: v.repo, license: v.license }])
  ),
};
fs.writeFileSync(path.join(DATA, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

console.log(`原始 ${raw.length} 条 → 入库 ${kept.length} 条`);
console.log('每源:', perSource);
console.log('丢弃:', Object.fromEntries(dropped));
console.log(`语种: ${JSON.stringify(manifest.languages)} · 平均 ${manifest.avgPromptChars} 字符 / ${manifest.avgTokens} tokens`);
console.log(`写出 data/prompts.jsonl (${(fs.statSync(path.join(DATA, 'prompts.jsonl')).size / 1048576).toFixed(2)} MB)`);
