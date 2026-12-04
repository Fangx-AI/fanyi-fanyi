#!/usr/bin/env node
/**
 * 翻译翻译 CLI —— 师爷听懂人话，决定把活派给谁。
 *
 *   node bin/fanyi.mjs route "帮我理理财"           先找本机 skill，找不到再翻提示词
 *   node bin/fanyi.mjs skills                       列出本机能派的 skill
 *   node bin/fanyi.mjs match "帮我写个周报" --top 8   只翻提示词库
 *   node bin/fanyi.mjs show as-0231
 *   node bin/fanyi.mjs stats
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BM25, search } from '../src/search.mjs';
import { hydrate } from '../src/doc.mjs';
import { discoverSkills, skillRoots } from '../src/skills.mjs';
import { indexSkills, route } from '../src/dispatch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');

const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith('--')) {
    const key = a.slice(2);
    const next = args[i + 1];
    if (next && !next.startsWith('--')) { flags[key] = next; i++; }
    else flags[key] = true;
  } else positional.push(a);
}

const cmd = positional.shift();

function loadCorpus() {
  const file = path.join(DATA, 'prompts.jsonl');
  if (!fs.existsSync(file)) {
    console.error('找不到 data/prompts.jsonl，先运行 npm run build');
    process.exit(1);
  }
  const docs = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => hydrate(JSON.parse(line)));
  return { docs, index: new BM25(docs) };
}

function manifest() {
  return JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8'));
}

function printMatchJSON(queries, results, weak) {
  const expanded = [...new Set(results.flatMap((r) => r.expanded))];
  const slim = results.map(({ expanded: _e, ...rest }) => rest);
  process.stdout.write(JSON.stringify({ ok: true, queries, expanded, weak, count: slim.length, results: slim }, null, 2) + '\n');
}

function truncate(s, n) {
  if (!s) return '';
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

const COMMANDS = {
  match() {
    const queries = positional.slice();
    if (!queries.length) {
      console.error('用法: fanyi match "你把需求说人话" ["english keywords" ...] [--top 8] [--json]');
      process.exit(1);
    }
    const top = Number(flags.top) || 8;
    const { index } = loadCorpus();
    const results = search(index, queries, { top });
    const best = results[0]?.coverage ?? 0;
    const weak = best < 0.3;

    if (flags.json) return printMatchJSON(queries, results, weak);

    if (!results.length) {
      console.log('师爷翻了半天，一条像的都没有。');
      return;
    }
    console.log(`师爷翻了翻，翻出 ${results.length} 条：\n`);
    results.forEach((r, n) => {
      const zh = r.titleAlt ? `${r.title} / ${r.titleAlt}` : r.title;
      console.log(`  ${String(n + 1).padStart(2)}. ${truncate(zh, 42)}  [${r.id}]  ${r.score.toFixed(2)} (覆盖 ${r.coverage})  ${r.source}`);
      if (r.desc) console.log(`      ${truncate(r.desc, 90)}`);
      if (r.why.length) console.log(`      命中: ${r.why.join(', ')}`);
      console.log('');
    });
    if (weak) console.log('⚠️ 匹配度不高，别硬套——先跟用户确认到底想干什么。');
    console.log(`看全文: node bin/fanyi.mjs show <id>`);
  },

  show() {
    const id = positional[0];
    if (!id) {
      console.error('用法: fanyi show <id>');
      process.exit(1);
    }
    const { docs } = loadCorpus();
    const doc = docs.find((d) => d.id === id) || docs.find((d) => d.id.endsWith(id));
    if (!doc) {
      console.error(`没有这个 id: ${id}`);
      process.exit(1);
    }
    if (flags.json) {
      const { tokens, ...rest } = doc;
      return process.stdout.write(JSON.stringify(rest, null, 2) + '\n');
    }
    console.log(`《${doc.title}》${doc.titleAlt ? ' / ' + doc.titleAlt : ''}`);
    console.log(`id: ${doc.id} · 来源: ${doc.source} · 语种: ${doc.lang} · 质量: ${doc.quality}`);
    if (doc.desc) console.log(`说明: ${doc.desc}`);
    if (doc.tags?.length) console.log(`标签: ${doc.tags.join(', ')}`);
    console.log(`原文: ${doc.url}`);
    console.log('---');
    console.log(doc.prompt);
  },

  list() {
    const { docs } = loadCorpus();
    let rows = docs;
    if (flags.source) rows = rows.filter((d) => d.source === flags.source);
    if (flags.tag) rows = rows.filter((d) => d.tags.includes(flags.tag));
    const limit = Number(flags.limit) || 40;
    if (flags.json) return process.stdout.write(JSON.stringify(rows.slice(0, limit), null, 2) + '\n');
    console.log(`${rows.length} 条（显示前 ${Math.min(limit, rows.length)}）`);
    for (const d of rows.slice(0, limit)) {
      console.log(`  [${d.id}] ${truncate(d.title, 40)}${d.titleAlt ? ' / ' + truncate(d.titleAlt, 30) : ''} (${d.source})`);
    }
  },

  stats() {
    const m = manifest();
    console.log(`翻译翻译 v${m.version} · 构建于 ${m.builtAt}`);
    console.log(`共 ${m.total} 条提示词`);
    for (const [k, v] of Object.entries(m.perSource)) console.log(`  ${m.sources[k]?.label || k}: ${v}`);
    console.log(`语种: ${JSON.stringify(m.languages)}`);
    console.log(`平均 ${m.avgPromptChars} 字符 / ${m.avgTokens} tokens`);
    console.log(`丢弃: ${JSON.stringify(m.dropped)}`);
  },

  doctor() {
    const problems = [];
    const major = Number(process.versions.node.split('.')[0]);
    if (major < 18) problems.push(`Node ${process.versions.node} 太老，需要 ≥ 18`);

    const dataFile = path.join(ROOT, 'data/prompts.jsonl');
    if (!fs.existsSync(dataFile)) problems.push('data/prompts.jsonl 不存在，跑 npm run build');

    let total = 0;
    if (!problems.length) {
      const m = manifest();
      total = m.total;
      if (total < 500) problems.push(`只加载到 ${total} 条，数据可能不完整`);
    }

    let sample = '';
    if (!problems.length) {
      const { index } = loadCorpus();
      const hit = search(index, ['帮我写个周报', 'weekly report'], { top: 1 })[0];
      if (!hit) problems.push('检索自检失败：周报都翻不出来');
      else sample = `自检通过：《${hit.title}》 coverage ${hit.coverage}`;
    }

    if (problems.length) {
      console.log('师爷今天不太行：');
      for (const p of problems) console.log(`  ✗ ${p}`);
      process.exit(1);
    }
    const skills = discoverSkills();
    const dirs = skillRoots().map((d) => (fs.existsSync(d) ? d : `${d}(无)`));

    console.log(`师爷在岗。Node ${process.versions.node} · ${total} 条提示词 · ${skills.length} 个 skill 可派`);
    console.log(`  ${sample}`);
    console.log(`  数据: ${dataFile}`);
    console.log(`  扫了: ${dirs.join(' · ')}`);
    if (!skills.length) console.log('  注意: 一个 skill 都没扫到，只能走提示词兜底（用 FANYI_SKILL_DIRS 指定目录）');
  },

  route() {
    const text = positional.join(' ').trim();
    if (!text) {
      console.error('用法: fanyi route "你把需求说人话" [--top 6] [--json]');
      process.exit(1);
    }
    const top = Number(flags.top) || 6;
    const skills = discoverSkills();
    const skillIndex = indexSkills(skills);

    let corpus = null;
    try {
      corpus = loadCorpus();
    } catch {
      // 没有提示词数据也能派活，只是少了兜底那一层
    }
    const d = route(text, { skillIndex, promptIndex: corpus?.index, top });

    if (flags.json) {
      const payload = { ok: true, queries: [text], skillCount: skills.length, ...d };
      return process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    }

    if (d.kind === 'skill') {
      console.log('师爷听明白了。');
      console.log(`  派给：${d.skill.name}   (把握 ${d.skill.confidence} · 覆盖 ${d.skill.coverage})`);
      console.log(`  它管：${truncate(d.skill.description, 100)}`);
      console.log(`  在哪：${d.skill.dir}`);
      if (d.skill.why.length) console.log(`  撞上：${d.skill.why.join(', ')}`);
      console.log(`\n下一步：用 skill 工具加载 ${d.skill.name}，把用户原话原样交给它。`);
      if (d.alternatives.length) {
        console.log('\n备选：');
        for (const s of d.alternatives.slice(0, 3)) console.log(`  ${s.name}  (把握 ${s.confidence})  ${truncate(s.description, 50)}`);
      }
      return;
    }

    if (d.kind === 'prompt') {
      const p = d.prompt;
      console.log('没有对口的 skill，师爷翻了一条提示词。');
      console.log(`  《${p.titleAlt ? p.title + ' / ' + p.titleAlt : p.title}》  [${p.id}]  覆盖 ${p.coverage}`);
      if (p.desc) console.log(`  说明：${truncate(p.desc, 90)}`);
      if (p.why.length) console.log(`  撞上：${p.why.join(', ')}`);
      console.log(`\n下一步：node bin/fanyi.mjs show ${p.id}，照着它的结构干活。`);
      return;
    }

    console.log('师爷两边都翻了，没有能直接用的。');
    console.log(`  ${d.hint}`);
    if (d.alternatives.length) {
      console.log('\n最接近的几个 skill（都没到线）：');
      for (const s of d.alternatives) console.log(`  ${s.name}  (把握 ${s.confidence})`);
    }
  },

  skills() {
    const roots = skillRoots();
    const all = discoverSkills({ roots });
    if (flags.json) {
      return process.stdout.write(
        JSON.stringify({ ok: true, count: all.length, roots, skills: all }, null, 2) + '\n',
      );
    }
    console.log(`本机能派 ${all.length} 个 skill：\n`);
    for (const s of all) console.log(`  ${s.name.padEnd(34)} ${truncate(s.description, 70)}`);
    console.log('\n来源目录：');
    for (const r of roots) if (fs.existsSync(r)) console.log(`  ${r}`);
  },

  help() {
    console.log(`翻译翻译 —— 听懂人话，把活派给最合适的 skill 或提示词

  fanyi route <需求>  [--top 6] [--json]    先派 skill，没有再翻提示词
  fanyi skills [--json]                     本机能派哪些 skill
  fanyi match <需求...> [--top 8] [--json]  只翻提示词库（可传中/英关键词）
  fanyi show <id> [--json]                  看完整提示词
  fanyi list [--source x] [--tag y] [--limit] 浏览
  fanyi stats                               库统计
  fanyi doctor                              安装自检（Node、数据、检索、skill 发现）`);
  },
};

if (!cmd || !COMMANDS[cmd]) {
  COMMANDS.help();
  process.exit(cmd ? 1 : 0);
}
COMMANDS[cmd]();
