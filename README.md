# 翻译翻译

> 你给翻译翻译，什么叫惊喜。

装一个 skill，以后对着 AI 说人话就行：

> 翻译翻译，帮我写个周报。

它会从库里的几千条提示词里翻出最合适的那条，把原文摆给你看，然后照着那条提示词干活。

## 这东西治什么病

大部分人不是不会用 AI，是**不会用提示词**。他们只会描述需求——「帮我写个周报」「这段代码老报错」「小红书标题怎么写有人点」——然后拿到一个平平无奇的回答。

真正好使的提示词长这样：

> Using the provided text as the basis for a weekly report, generate a concise summary that highlights the most important points... focus on providing insights and analysis useful to stakeholders and decision-makers...

同一句话，喂这版和喂「帮我写周报」，结果差一个档次。

所以这个库干的事很简单：**把你的人话，翻译成提示词。**

## 安装

需要 Node.js ≥ 18，无其他依赖。

```bash
git clone https://github.com/Fangx-AI/fanyi-fanyi.git
cd fanyi-fanyi
```

然后一条命令装进你的 agent 的技能目录（装完自动跑自检）：

**Windows**

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1             # DeepSeek Harness
powershell -ExecutionPolicy Bypass -File install.ps1 -Claude     # Claude Code
```

**macOS / Linux**

```bash
bash install.sh            # DeepSeek Harness
bash install.sh --claude   # Claude Code
```

不想用脚本就手动复制整个目录到：

| Agent | 放这里 |
| --- | --- |
| DeepSeek Harness | `~/.dsh/skills/fanyi` |
| Claude Code | `~/.claude/skills/fanyi` |
| 其他支持 Agent Skills 的 | `<skills 目录>/fanyi` |

装完不确定好没好，跑一下 `node bin/fanyi.mjs doctor`，它会告诉你 Node 版本、数据在不在、检索通不通。

## 一次对话长什么样

````text
你：翻译翻译，帮我写个周报

师爷翻好了：《周报生成器》 [as-0210]
这提示词会把你这一周的流水账当素材，提炼要点、补上分析，
写成领导能直接看的一段 markdown。

<details><summary>展开提示词</summary>

```text
Using the provided text below as the basis for a weekly report,
generate a concise summary that highlights the most important points.
The report should be written in markdown format and should be easily
readable and understandable for a general audience. In particular,
focus on providing insights and analysis that would be useful to
stakeholders and decision-makers. Respond in Chinese.
Please begin by editing the following text: [工作内容]
```

</details>

那我把你这周做的事理一下——
**本周完成**：……
````

## 翻出来之后：当场用，或者铸成你自己的 skill

一次性的需求，翻出来当场执行就完了。但有些提示词你会反复用——那就让它变成你自己的 skill：

```text
你：翻译翻译，帮我写个周报

（师爷翻出《周报生成器》并照它写完了）

你：以后我只要说「写周报」，就走这套

师爷铸好了：~/.dsh/skills/fanyi-as-0210/SKILL.md
以后直接说「写周报」就行。
```

一条命令，任何一条提示词都能变成你私人的 skill，触发词你自己定：

```bash
node bin/fanyi.mjs forge as-0210 --phrase "写周报,周报"
```

所以「翻译翻译」翻出来的东西有两种形态：**一段提示词**（当场用），或者**一个 skill**（装上，以后一直用）。这也是它和「提示词库」最大的区别——你不用再去复制粘贴。

## 它怎么翻的

1. **听懂**：把你的话拆成 2–4 条查询——原话、中文关键词、英文任务词。库里的提示词九成是英文，中文原话直接搜是搜不到的，英文关键词是召回的关键。
2. **检索**：纯 Node 实现的 BM25，启动时建索引，3000 条量级毫秒级返回。多查询结果融合排序，标题命中额外加权。
3. **判断像不像**：每条结果带 `coverage`（查询里的关键概念被覆盖了多少）和命中的具体词。`coverage < 0.3` 时工具自己会喊「匹配度不高」。
4. **不硬套**：判断权在 agent 手上——领域不对、任务不对，就当没翻到，老实说「师爷没翻到」，而不是塞一条勉强的提示词。**错误提示词比没有提示词更坏。**

## 和别的提示词库不一样

提示词库不缺，缺的是「不用自己逛」：

| 你已经见过的 | 它解决的问题 | 缺的那一环 |
| --- | --- | --- |
| prompts.chat、AI Short、各种 awesome-prompts | 收集提示词 | 用户得自己翻几千条、自己判断哪条合用 |
| neuro-skill、skill-router 这类路由器 | 帮 agent 选该加载哪个 skill | 选的是 skill，不是「这次该用哪段提示词」 |
| MCP 提示词服务（如 skills-server） | 给开发者接提示词库 | 要写配置、要懂 MCP，普通用户摸不到 |

翻译翻译只做一件事：**用户说人话 → 翻出一条提示词 → 摆出来 → 照着干**。不要求用户学提示词，也不要求他逛库。

## 数据

| 来源 | 条数 | 许可 |
| --- | --- | --- |
| [prompts.chat](https://github.com/f/prompts.chat) | 2965 | CC0-1.0 |
| [AI Short / ChatGPT-Shortcut](https://github.com/rockbenben/ChatGPT-Shortcut) | 234 | MIT |

原始 3539 条，入库 3199 条：剔除了 30 条越狱/无限制类、124 条过短、175 条超长、11 条重复。每条都保留上游链接，可回溯核对。详见 [NOTICE.md](NOTICE.md)。

**代码 MIT，提示词正文版权归原作者。**

## 已知短板

坦白讲，这才是这个项目真正要解决的问题：

- **公开的「任务型精品提示词」总共就 3500 条上下。** 想上「上万条」只能靠三件事：并入图片/视频提示词品类、翻译补齐中文条目、社区共建。
- **覆盖面有洞。** 写周报、改简历、做 PPT 大纲这类职场高频需求匹配得不错；辞职信、育儿、宠物健康、本地生活这类「生活琐事」几乎没货——因为上游库基本是"Act as X"的角色扮演，不是任务模板。
- **英文为主的库服务中文用户**，靠 agent 的英文关键词扩写和一份 300 条的中英意图词表撑着，长尾还没覆盖。

这些都写在 `docs/` 里等补充，欢迎提 PR。构建脚本 `npm run build` 支持加源。

## 开发

```bash
npm run build          # 拉数据、清洗、生成 data/prompts.jsonl
npm run build:refresh  # 忽略缓存重新下载
npm test               # 自检：10 条该翻对的 + 1 条不该翻错的
node scripts/eval.mjs  # 22 条中文意图的检索评测
node bin/fanyi.mjs doctor   # 装上先跑这个：版本、数据、检索三件事
node bin/fanyi.mjs match "帮我写个周报" "weekly report" --json
node bin/fanyi.mjs forge as-0210 --phrase "写周报" --dry   # 预览铸出来的 skill
```

目录：

```
SKILL.md              给 agent 看的说明书（触发词、流程、判断标准）
bin/fanyi.mjs         CLI：match / show / list / stats / doctor
src/                  分词、BM25 检索、质量闸门、数据源、构建
data/prompts.jsonl    成品数据（7.1 MB，一行一条）
scripts/eval.mjs      检索评测
```

## 名字

来自《让子弹飞》。张麻子让师爷「翻译翻译，什么叫惊喜」——师爷翻了一遍，说「惊喜就是……」。

这个 skill 就是那个师爷：你说人话，他翻成 AI 听得懂的。
