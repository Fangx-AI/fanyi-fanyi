#!/usr/bin/env node
/**
 * 翻译翻译 CLI —— 师爷从库里翻出一条最像的提示词。
 *
 *   node bin/fanyi.mjs match "帮我写个周报" "weekly report" --top 8 --json
 *   node bin/fanyi.mjs show as-0231
 *   node bin/fanyi.mjs list --source aishort --limit 20
 *   node bin/fanyi.mjs stats
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BM25, search } from '../src/search.mjs';
import { hydrate } from '../src/doc.mjs';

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

/** 默认铸到哪个 skills 目录：有 .dsh 就 dsh，只有 .claude 就 claude。 */
function defaultSkillsDir() {
  const home = os.homedir();
  const dsh = path.join(home, '.dsh', 'skills');
  const claude = path.join(home, '.claude', 'skills');
  if (fs.existsSync(claude) && !fs.existsSync(dsh)) return claude;
  return dsh;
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
    console.log(`师爷在岗。Node ${process.versions.node} · ${total} 条提示词`);
    console.log(`  ${sample}`);
    console.log(`  数据: ${dataFile}`);
  },

  forge() {
    const id = flags.id ? String(flags.id) : positional[0];
    if (!id) {
      console.error('用法: fanyi forge <id> [--phrase "写周报,周报"] [--name weekly-report] [--dir 目录] [--force] [--dry]');
      process.exit(1);
    }
    const { docs } = loadCorpus();
    const doc = docs.find((d) => d.id === id) || docs.find((d) => d.id.endsWith(id));
    if (!doc) {
      console.error(`没有这个 id: ${id}`);
      process.exit(1);
    }

    const phrases = String(flags.phrase || doc.title)
      .split(/[,，、|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const name = flags.name || `fanyi-${doc.id}`;
    const dir = path.resolve(String(flags.dir || defaultSkillsDir()));
    const target = path.join(dir, name);

    const desc = `用户说「${phrases.join('」「')}」或提出类似需求时使用。这条来自翻译翻译库《${doc.title}》，按固定提示词把用户的材料整理成可直接用的结果。`;
    const md = `---
name: ${name}
description: ${desc.replace(/\n/g, ' ')}
---

# ${doc.title}

## 什么时候用

用户说「${phrases.join('」「')}」，或提出同类需求时。

${doc.desc ? `${doc.desc}\n\n` : ''}## 怎么干

1. 缺的关键信息一次只问一个，别追着问三四个。
2. 下面这段提示词是主体，**原文照用**，不要改写规则、不要另起一套：

\`\`\`\`text
${doc.prompt}
\`\`\`\`

3. 提示词里的占位符（如 \`[输入内容]\`、\`{{topic}}\`）用用户给的信息填。用户没给的部分，问，或者留空并说明。
4. 输出用中文，格式按提示词里要求的来。

## 出处

- 翻译翻译库 \`${doc.id}\` ·《${doc.title}》· 来源 \`${doc.source}\`
- 上游：${doc.url}
- 许可：${doc.license || '见上游'}
- 重新铸：\`node bin/fanyi.mjs forge ${doc.id} --force\`
`;

    if (flags.dry) return process.stdout.write(md);

    if (fs.existsSync(target) && !flags.force) {
      console.error(`${target} 已经存在，加 --force 覆盖`);
      process.exit(1);
    }
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, 'SKILL.md'), md, 'utf8');
    fs.writeFileSync(
      path.join(target, 'fanyi.json'),
      JSON.stringify({ id: doc.id, title: doc.title, source: doc.source, url: doc.url, license: doc.license, phrases, forgedAt: new Date().toISOString() }, null, 2) + '\n',
      'utf8',
    );
    console.log(`师爷铸好了：${path.join(target, 'SKILL.md')}`);
    console.log(`以后直接说「${phrases[0]}」就行。`);
  },

  help() {
    console.log(`翻译翻译 —— 把大白话翻译成精品提示词

  fanyi match <需求...> [--top 8] [--json]   检索（可传多个中/英关键词）
  fanyi show <id> [--json]                   看完整提示词
  fanyi forge <id> [--phrase "写周报"]        把翻出来的一条铸成你自己的 skill
  fanyi list [--source x] [--tag y] [--limit] 浏览
  fanyi stats                                库统计
  fanyi doctor                               安装自检（Node 版本、数据、检索）`);
  },
};

if (!cmd || !COMMANDS[cmd]) {
  COMMANDS.help();
  process.exit(cmd ? 1 : 0);
}
COMMANDS[cmd]();
