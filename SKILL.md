---
name: fanyi
description: 翻译翻译。用户说「翻译翻译」并跟上一句大白话需求时，从本地 3000+ 条精品提示词库里翻出最合用的一条，展示出来并按它执行；用户明确要求“找条现成提示词/翻个提示词/用提示词库”时也用这个流程。用户没提提示词、只是普通提问时不要触发。
---

# 翻译翻译

用户说人话，师爷把合适的提示词翻出来。核心动作只有三步：**听懂他要干什么 → 从库里翻 → 用翻出来的那条干活**。

## 什么时候动手

- 用户说了「翻译翻译」（可以带后缀，比如「翻译翻译，帮我写个周报」「翻译翻译这个需求」）。
- 用户明确说「给我找条提示词」「用你的提示词库」「翻个提示词」。
- 用户只说「翻译翻译」没带内容：默认翻**上一条消息**里的需求；上一条也没有，就问一句「翻什么？」。

不要触发：用户只是普通提问（「怎么减肥」「帮我改下这段话」），没有提到提示词库也没有说触发词——那就正常回答，不要为了用库而用库。

## 第一步：把话翻译成能检索的关键词

从用户原话里剥掉触发词和口水话，得到 2–4 条查询（一次全部传给检索器，它会自己融合）：

1. **原话**（保留，去掉「翻译翻译」）
2. **中文关键词**（去掉「帮我」「一下」这类，留名词和动作，如 `周报 汇报 老板`）
3. **英文关键词**（把意图直译成英文任务词，这是关键：库里 90% 的提示词是英文，中文原话搜不到它们）。例：`weekly report status update`、`resignation letter`、`debug python error`
4. 可选：换个说法再给一条（同义词、更专业的说法）

英文关键词要写成**任务名**而不是逐字翻译：`写周报` → `weekly report writing`，`合同有没有坑` → `contract review risks`。

拿不准英文怎么写的，先查这张表（库里 90% 是英文条目，翻错词就搜不到）：

| 用户这么说 | 英文查询词 |
| --- | --- |
| 周报、日报、汇报 | `weekly report` `status update` |
| 简历、求职、找工作 | `resume` `cv` `job interview` |
| 辞职、离职 | `resignation letter` |
| 加薪、谈薪 | `salary negotiation` `raise` |
| 合同、协议、条款 | `contract review` `legal agreement` |
| 邮件、回复、催进度 | `email` `follow up` |
| 论文、开题、文献 | `thesis` `academic writing` `literature review` |
| 润色、改写、降重 | `rewrite` `paraphrase` `polish` |
| 翻译 | `translation` `translate to english` |
| PPT、汇报页 | `presentation slides` `pitch deck` |
| 小红书、公众号、爆款 | `xiaohongshu` `social media copy` `viral post` |
| 文案、广告、slogan | `copywriting` `advertising` |
| 报错、跑不起来 | `debug` `error fix` `troubleshoot` |
| 正则、SQL、Excel 公式 | `regex` `sql query` `excel formula` |
| 面试、答辩 | `interview prep` `pitch` |
| 讲清楚、解释概念 | `explain like i'm 5` `teach` |
| 考前突击、学习计划 | `study plan` `exam prep` |
| 健身、减肥、食谱 | `workout plan` `diet plan` |
| 亲密关系、吵架、沟通 | `relationship advice` `conflict` |
| 心情差、焦虑 | `mental health` `therapy` |
| 写小说、人物设定 | `story writing` `character` |
| 生日、祝福、贺词 | `birthday message` `blessing` |

表里没有的，就用你最直接的英文任务名（一般是「动词 + 对象」），再补一条同义词。

## 第二步：检索

在本 skill 所在目录下运行（Node ≥ 18）。如果当前目录不在 skill 目录里，先定位一下：

```bash
ls ~/.dsh/skills/fanyi/bin/fanyi.mjs 2>/dev/null || ls ~/.claude/skills/fanyi/bin/fanyi.mjs 2>/dev/null
```

Windows 上路径是 `%USERPROFILE%\.dsh\skills\fanyi` 或 `%USERPROFILE%\.claude\skills\fanyi`。找到后把下面的 `node bin/fanyi.mjs` 换成绝对路径调用即可。

```bash
node bin/fanyi.mjs match "<原话>" "<中文关键词>" "<english keywords>" --json --top 8
```

输出是一个 JSON，关键字段：

- `results[].id` — 提示词 id，下一步要用
- `results[].title` / `titleAlt` — 中文名 / 英文名
- `results[].desc` — 一句话说明（中文的优先）
- `results[].score` — 综合分（只用于排序）
- `results[].coverage` — 命中覆盖率，**判断“像不像”主要看它**
- `results[].why` — 实际命中的词
- `weak` — 检索器自己给的「匹配度不高」标记

想看全文：

```bash
node bin/fanyi.mjs show <id> --json
```

`show` 返回 `prompt` 原文、`url`（上游出处）、`desc`、`tags`。

## 第三步：挑哪一条

按顺序判断：

1. **领域对不对**：用户问「租房合同有没有坑」，命中「创业技术律师 / 合同草案」算沾边但不准；命中「合同审查」才是对的。领域不对就当没翻到。
2. **任务对不对**：用户要「写辞职信」，翻出「求职信」是**错的**，别硬套。
3. 看 `coverage`：`< 0.3` 或者 `weak: true` 时，默认不采用，除非你读完提示词原文确认它确实贴切。反过来说，`coverage` 高也不等于对——短查询里一个词撞上就能把覆盖率撑到 0.7，所以**标题和说明仍然要你亲自看一眼**。
4. 看 `genre`：`image` / `video` 是画图、生成视频的提示词。用户问的不是做图做视频，就跳过它们，哪怕它排第一。
5. 最多挑 **1 条**。库里没有真正合适的，就直说「师爷没翻到合适的」，然后用自己的能力正常回答，并告诉用户缺哪类提示词。

不要因为「总得给一条」就挑一条勉强的——错误提示词比没有提示词更坏。

## 第四步：怎么呈现

先给一行明示，再给提示词，再干活：

```text
师爷翻好了：《周报生成器》 [as-0210]
这提示词会把你的流水账拆成「本周完成 / 下周计划 / 风险与求助」，再扩写成领导能直接看的一段。

<details><summary>展开提示词</summary>

```text
<提示词原文>
```

</details>

<然后按这条提示词的要求，用用户的信息产出结果>
```

规矩：

- 提示词原文要**原样**给出（不要改写、不要翻译替换原文），英文原文就贴英文；但前面要用**一句中文**说清它干什么、怎么用。
- 原文短于 600 字符就全文贴；更长时也贴全文，但放进折叠块，正文里不要重复一遍。
- 如果终端/界面不支持折叠，就用代码块。
- 提示词里有占位符（`[输入内容]`、`{{topic}}`、`你的行业`），用用户的话填进去；关键信息缺了，只问一个最短的问题，别一次问五个。
- 回答时**真的按提示词的规则来**（角色、步骤、输出格式），不然这个 skill 就没有意义。
- 别把库里其他候选也列出来，除非用户问「还有别的吗」。

## 第五步（可选）：把这套翻成他自己的 skill

用户说完之后又补一句「以后都用这个」「存成技能」「以后我说 XX 就走这套」时，别再检索一遍——直接把刚才用过的 id 铸成 skill：

```bash
node bin/fanyi.mjs forge <id> --phrase "写周报,周报" --dry     # 先看一遍
node bin/fanyi.mjs forge <id> --phrase "写周报,周报"           # 落盘
```

- 默认铸到 `~/.dsh/skills/<name>`（没有 `.dsh` 就 `~/.claude/skills`），`--dir` 可改，`--name` 可改目录名。
- `--phrase` 是他的触发词，逗号分隔；不给就用提示词标题。
- 铸完告诉他三件事：装在哪、以后说什么就触发、改触发词就改 SKILL.md 里的 description。
- 这条路径和「当场用」是一回事：**人话 → 提示词 → 提示词 → 可以固化成 skill**。别把它说成别的功能。

## 什么时候不要用库

- 提示词是角色扮演（「Act as a travel guide」）而用户要的是具体答案 → 直接答，别演。
- 用户要的东西专业度过高（具体科室诊断、具体法条判例），提示词只能给框架，别冒充专家。
- 用户已经给了完整提示词，让你「按这个来」→ 直接用他的，别替代。

## 库本身

- 数据：`data/prompts.jsonl`（每条含 id、标题、说明、原文、出处、许可证），`data/manifest.json`（构建信息）。
- 重建：`npm run build`（需要联网拉上游）；`npm run build:refresh` 强制重新下载。
- 统计：`node bin/fanyi.mjs stats`。
- 装上先自检：`node bin/fanyi.mjs doctor`（查 Node 版本、数据文件、检索是否正常，出问题会直接说哪坏了）。
- 这个库是只读的。用户想加提示词时，告诉他去仓库提 PR，不要就地改 `data/`。
