---
name: fanyi
description: 翻译翻译。用户说「翻译翻译」并跟上一句大白话需求时，师爷先在本机已装的 skill 里挑一个最对口的，直接调它干活；没有对口的 skill 才从 3000+ 条提示词库里翻一条照着做。用户明确说「该用哪个 skill」「帮我找个 skill」「翻个提示词」时也走这个流程。普通提问、用户没提 skill 或提示词时不要触发。
---

# 翻译翻译

师爷不自己干活，也不现编提示词。他干一件事：**把一句人话翻译成「这活该交给谁」，然后把活交出去**。

- 本机装了 skill → 挑一个，直接调用它（`skill` 工具），让它干。
- 没有对口的 skill → 从 3199 条提示词里翻一条，照着它的结构干。

不要自己写一套提示词冒充，也不要把 skill 里的步骤复述一遍——**调用**，不是转述。

## 什么时候动手

- 用户说「翻译翻译」（可带后缀：「翻译翻译，帮我理理财」「翻译翻译这个需求」）。
- 用户说「这活该用哪个 skill」「帮我找个 skill」「翻个提示词」。
- 只说「翻译翻译」没带内容：默认取**上一条消息**的需求；上一条也没有，就问「翻什么？」。

不触发：普通提问（「怎么减肥」「帮我改下这段」）里没提触发词、也没提 skill/提示词库，就正常回答。

## 第一步：听懂，并且只跑一条命令

剥掉触发词和口水话，把用户原话原样传进去（**不要自己先改写、先总结**，检索器吃得下大白话）：

```bash
node bin/fanyi.mjs route "<用户原话>" --json
```

Windows 上是 `%USERPROFILE%\.dsh\skills\fanyi\bin\fanyi.mjs` 或 `%USERPROFILE%\.claude\skills\fanyi\bin\fanyi.mjs`；不确定就先找：

```bash
ls ~/.dsh/skills/fanyi/bin/fanyi.mjs 2>/dev/null || ls ~/.claude/skills/fanyi/bin/fanyi.mjs 2>/dev/null
```

输出一个 JSON，先看 `kind`：

| `kind` | 意思 | 你该做的 |
| --- | --- | --- |
| `skill` | 派给某个已装的 skill | 见第二步 |
| `prompt` | 没有对口 skill，翻到一条提示词 | 见第三步 |
| `none` | 两边都没合适的 | 直说没翻到，问一句或直接答，别硬套 |

`skill` 分支的字段：`skill.name`（要加载的名字）、`skill.confidence`（把握 0–1）、`skill.coverage`、`skill.dir`、`skill.description`、`skill.why`（撞上的词）、`alternatives`（备选）。

## 第二步：派活（kind = skill）

1. **先看一眼 `skill.description`**，确认它真的管这摊事。
   - `confidence ≥ 0.6` 且描述对得上 → 直接派。
   - `0.5 ≤ confidence < 0.6`，或者描述看着不对口（比如用户问「这段英文怎么翻」，命中的是视频字幕翻译）→ 别硬派：先看 `prompt` 有没有，没有就问用户一句。
2. **派之前说一句**，把**能接这活的前三个**都摆出来，每个一句话：

   ```text
   师爷听明白了。能接这活的有三个：
   - <name>（推荐，<依据>）—— <一句话，30 字内>
   - <备选> —— <一句话>
   - <备选> —— <一句话>
   我按推荐的来，想换说一声。
   ```

   - **依据只许用真东西**：`skill.reputation`（官方技能包 / 工具箱）、`skill.installs`（本机几个 agent 都装了）、描述是否最对口。**不许编 star 数、下载量、用户评价。**
   - **小仓库不推**：`route` 已经滤过一遍——只留官方出品、星数 ≥50 的工具箱、以及带版本块的维护包；来路不明的一律不进候选。所以别自己从 `skills` 列表里捞一个陌生名字来凑数。
   - 只从 `route` 结果里挑：`skill` 是推荐项，`alternatives` 里最多再挑两个**真沾边**的；描述明显不对口就跳过，宁缺勿凑。
   - 每句都是一个动作的大白话（「把口播片子按文字稿剪干净」），不列功能、不术语、不搬英文原文。
   - 三行摆完直接按推荐项开工；只有 `confidence < 0.6`、或三个听着都不对时，才停下来问用户到底想干哪件。

3. **立刻用 `skill` 工具加载它**，然后把用户原话（含细节）原样交给它，让它按自己的流程干。不要自己先答一半，也不要把它的步骤抄给自己执行。
4. 加载失败、或者 skill 说要某个装不上的东西 → 说清楚卡在哪，再退回第三步或直接答。
5. **不要伪造 skill 名**。只派 `route` 返回的、`skills` 列表里真有的名字；用户问「有哪些」就跑 `node bin/fanyi.mjs skills`。

### 常见人话 → 该派给谁

| 用户说 | 派给 |
| --- | --- |
| 理财、存钱、月光、保险、房贷 | `money-coach` |
| 剪口播、去口癖、访谈切片、加字幕 | `chatcut-talking-head-guide` |
| 软件/App/网站宣传片、产品演示 | `chatcut-app-promo-guide` |
| 带货广告、实体产品广告 | `chatcut-ugc-ad-guide` |
| 生成图片、改图、封面、海报 | `chatcut-image-gen` |
| 配音、克隆声音、音效 | `chatcut-voice` |
| 视频翻译、多语言配音、对口型 | `chatcut-video-translation` |
| 起小红书标题 | `dbs-xhs-title` |
| 检查文案有没有违规风险 | `dbs-content-risk-check` |
| 把话改得像人说的、去 AI 味 | `dbs-speak-human` |
| 诊断商业模式、拆业务 | `dbs-diagnosis` |
| 系统学一个课题、连续学习 | `dbs-learning` |
| 做 PPT、Word、Excel | `office-pptx` / `office-docx` / `office-xlsx` |

表里没有的，以 `route` 结果为准；表只是让你心里有数。

## 第三步：兜底翻提示词（kind = prompt / 派不出去时）

```bash
node bin/fanyi.mjs show <prompt.id> --json
```

返回 `prompt` 原文、`url`、`desc`。挑与不挑：

- `prompt.coverage < 0.3` → 默认不采用，除非读完原文确认贴切。
- 短查询里一个词撞上就能把覆盖率撑到 0.7，**标题和说明仍然要亲自看一眼**。
- `genre` 是 `image` / `video` 的条目，用户不是要做图做视频就别用。
- 最多挑 1 条。没有真正合适的就直说「师爷没翻到合适的」，然后正常回答，并告诉用户缺哪类。

呈现（保留原样，不要改写提示词原文）：

```text
师爷翻好了：《<标题>》 [<id>]

<details><summary>展开提示词</summary>

```text
<提示词原文>
```

</details>

<然后按这条提示词的要求，用用户的信息产出结果>
```

英文原文就贴英文，前面用一句中文说清它干什么。占位符（`[输入内容]`、`{{topic}}`）用用户的话填；关键信息缺了只问一个最短的问题。

## 排错

- 报 `找不到 data/prompts.jsonl` → 跑 `npm run build`（需联网）。
- 报 `route` 一个 skill 都没有 → 本机没装别的 skill，或 `FANYI_SKILL_DIRS` 没指对；跑 `node bin/fanyi.mjs skills` 看它扫了哪些目录。
- 装完先自检：`node bin/fanyi.mjs doctor`（Node 版本、数据、检索、skill 发现）。

## 已知短板（别装没这回事）

- 它只在**已经装了的 skill**里挑，没有的就翻提示词，不会去网上找、也不会替你安装。
- 词面撞车会派错：`视频配个音` 可能派给 `video-shotcraft` 而不是 `chatcut-voice`——所以第二步要求你亲自看一眼描述。
- 中文口语里的同音、简称（「天眼查一下」「整份 BP」）可能翻不出，此时如实说，不要硬凑。

## 库本身

- 数据：`data/prompts.jsonl`、`data/manifest.json`；重建 `npm run build`；统计 `node bin/fanyi.mjs stats`。
- 只读。用户想加提示词，让他去仓库提 PR，不要就地改 `data/`。
- 这个 skill 的触发词写在上面 frontmatter 的 description 里，想改就说改哪句。
