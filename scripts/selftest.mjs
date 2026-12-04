// Smoke test for the matcher: high-confidence intents must land in the top 3.
// Run with `npm test`. The broader quality picture lives in scripts/eval.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BM25, search } from '../src/search.mjs';
import { hydrate } from '../src/doc.mjs';
import { discoverSkills } from '../src/skills.mjs';
import { indexSkills, route } from '../src/dispatch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = fs.readFileSync(path.join(ROOT, 'data/prompts.jsonl'), 'utf8')
  .split('\n').filter(Boolean).map((l) => hydrate(JSON.parse(l)));
const index = new BM25(docs);

const CASES = [
  { q: ['帮我写个周报', 'weekly report status update'], want: /周报|weekly report/i },
  { q: ['帮我看看这份合同有没有坑', 'contract review legal risks'], want: /contract review|合同/i },
  { q: ['明天要去面试，帮我准备一下', 'job interview preparation'], want: /interview|面试/i },
  { q: ['把这段中文翻成地道的英文', 'translate to natural english'], want: /翻译|translator|translate/i },
  { q: ['帮我写篇毕业论文', 'academic paper writing thesis'], want: /paper|thesis|论文/i },
  { q: ['简历怎么改才能过筛', 'resume ats improvement'], want: /resume|cv|简历/i },
  { q: ['帮我生成一个 PPT 大纲', 'presentation outline'], want: /ppt|presentation/i },
  { q: ['给朋友写个生日祝福', 'birthday wish message'], want: /birthday/i },
  { q: ['我最近很焦虑', 'anxiety mental health'], want: /mental health|anxiety|心理/i },
  { q: ['帮我看看这段代码', 'explain code'], want: /code|代码/i },
];

// When nothing on-topic exists, the matcher must say so instead of dressing up a
// cat image prompt as an answer. `weak` is the contract the skill relies on.
const NEGATIVE = [
  { q: ['我家猫不吃东西', 'cat not eating vet'] },
];

let pass = 0;
let fail = 0;

for (const c of CASES) {
  const results = search(index, c.q, { top: 3 });
  const hit = results.findIndex((r) => c.want.test(`${r.title} ${r.titleAlt} ${r.desc}`));
  const ok = hit >= 0;
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.q[0]}  →  ${results.map((r) => r.title).join(' | ') || '(空)'}`);
}

for (const c of NEGATIVE) {
  const results = search(index, c.q, { top: 3 });
  const ok = !results.some((r) => r.genre === 'image');
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.q[0]}（非做图需求，不该出现画图提示词）  →  ${results.map((r) => `${r.title}(${r.genre})`).join(' | ') || '(空)'}`);
}

// Dispatch: with skills installed, a few plain sentences must land on the right
// desk — and the trigger phrase alone must not send the agent in circles.
const skills = discoverSkills();
if (skills.length) {
  const skillIndex = indexSkills(skills);
  const DISPATCH = [
    { q: '月光族怎么存钱，帮我理理财', want: 'money-coach' },
    { q: '剪个口播视频，把口癖和停顿去掉', want: 'chatcut-talking-head-guide' },
  ];
  for (const c of DISPATCH) {
    const r = route(c.q, { skillIndex, promptIndex: index });
    const ok = r.kind === 'skill' && r.skill.name === c.want;
    ok ? pass++ : fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  派活「${c.q}」 → ${r.kind}${r.skill ? ':' + r.skill.name : ''}（期望 ${c.want}）`);
  }
  const bare = route('翻译翻译', { skillIndex });
  const ok = bare.kind === 'none';
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  只说触发词 → ${bare.kind}（期望 none，去看上一条）`);
} else {
  console.log('SKIP  本机没装别的 skill，跳过调度断言（不影响提示词检索）');
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
