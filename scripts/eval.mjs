import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BM25, search } from '../src/search.mjs';
import { hydrate } from '../src/doc.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = fs.readFileSync(path.join(ROOT, 'data/prompts.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => hydrate(JSON.parse(l)));
const index = new BM25(docs);

const CASES = [
  ['帮我写个周报', 'weekly report status update'],
  ['帮我写封辞职信', 'resignation letter'],
  ['帮我看看这份合同有没有坑', 'contract review legal risks'],
  ['明天要去面试，帮我准备一下', 'job interview preparation'],
  ['小红书标题怎么写才有人点', 'xiaohongshu catchy title'],
  ['把这段中文翻成地道的英文', 'translate to natural english'],
  ['帮我把这篇文章润色一下', 'polish and improve article'],
  ['我的 python 代码报错了', 'python error debugging troubleshoot'],
  ['帮我写篇毕业论文', 'academic paper writing thesis'],
  ['简历怎么改才能过筛', 'resume improvement ats'],
  ['帮我生成一个 PPT 大纲', 'presentation outline slides'],
  ['给朋友写个生日祝福', 'birthday wish message'],
  ['孩子不听话怎么办', 'parenting advice child behavior'],
  ['帮我设计一个 logo', 'logo design brand'],
  ['讲个睡前故事', 'bedtime story for kids'],
  ['帮我做一周减脂食谱', 'weight loss meal plan diet'],
  ['怎么跟老板谈加薪', 'negotiate salary raise with boss'],
  ['解释一下这段代码', 'explain this code'],
  ['帮我写个正则匹配手机号', 'regex for phone number'],
  ['我最近很焦虑', 'anxiety stress mental health'],
  ['我家猫不吃东西', 'cat not eating appetite'],
  ['给我讲讲量子纠缠', 'quantum entanglement explained'],
];

for (const [zh, en] of CASES) {
  const results = search(index, [zh, en], { top: 3 });
  const top = results[0];
  console.log(`\n### ${zh}`);
  if (!top) { console.log('  (无结果)'); continue; }
  console.log(`  weak=${top.coverage < 0.3} cov=${top.coverage}  ${top.title} / ${top.titleAlt}`);
  for (const r of results.slice(1)) console.log(`     - ${r.coverage}  ${r.title}`);
}
