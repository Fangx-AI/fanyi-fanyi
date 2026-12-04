# 翻译翻译

> 你给翻译翻译，什么叫惊喜。

装一个 skill，以后对着 AI 说人话就行：

> 翻译翻译，月光族怎么存钱，帮我理理财。

师爷不自己写提示词。他干一件事：**听懂你要干什么，从你已经装好的 skill 里挑一个最对口的，直接派它上场。** 没有对口的 skill，才从 3199 条提示词里翻一条照着做。

## 这东西治什么病

大部分人不是不会用 AI，是**不知道手上这堆工具该用哪个**。

- 想剪口播，装了 `chatcut-talking-head-guide`，但每次还是手动描述一遍需求，效果全看临场发挥。
- 想理财，装了 `money-coach`，却想不起来它、也不知道该喂它什么。
- 想做宣传片，知道有个 skill 叫 `chatcut-app-promo-guide`，但名字记不住，翻半天技能列表。

模型不缺 skill，缺的是一个**把「我要干这个」翻译成「该调那个」**的东西。这就是翻译翻译。

## 一条对话长什么样

````text
你：翻译翻译，月光族怎么存钱，帮我理理财

师爷听明白了。这活归 money-coach 管。

（用 skill 工具加载 money-coach，把「月光族怎么存钱，帮我理理财」原样交给它）
（money-coach 按自己的流程做诊断、记账、给方案）
````

没有对口的 skill 时，走提示词库：

````text
你：翻译翻译，帮我写个周报

师爷翻好了：《周报生成器》 [as-0210]

<details><summary>展开提示词</summary>

```text
Using the provided text below as the basis for a weekly report,
generate a concise summary that highlights the most important points...
focus on providing insights and analysis useful to stakeholders.
Respond in Chinese. Please begin by editing the following text: [工作内容]
```

</details>

（然后按这条提示词的结构，把这周的流水账写成周报）
````

判断不准时它会承认：

````text
你：翻译翻译

师爷：你只说了触发词，翻什么？上一条消息也可以。
````

## 安装

需要 Node.js ≥ 18，无其他依赖。

```bash
git clone https://github.com/Fangx-AI/fanyi-fanyi.git
cd fanyi-fanyi
```

装进 agent 的技能目录（装完自动跑自检）：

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

手动装就是把整个目录复制到：

| Agent | 放这里 |
| --- | --- |
| DeepSeek Harness | `~/.dsh/skills/fanyi` |
| Claude Code | `~/.claude/skills/fanyi` |
| 其他支持 Agent Skills 的 | `<skills 目录>/fanyi` |

装完跑 `node bin/fanyi.mjs doctor`：查 Node 版本、数据在不在、检索通不通、扫到了哪些 skill 目录。

## 它怎么挑

1. **扫**：启动时扫 `~/.dsh/skills`、`~/.claude/skills`、`~/.agents/skills`、`~/.codex/skills`（可用 `FANYI_SKILL_DIRS` 覆盖），读每个 `SKILL.md` 的 `name` 和 `description`。同一 skill 装了多份会按名字和目录名去重。
2. **算**：把用户原话（去掉「翻译翻译」这类触发词）和每个 skill 的「名字 + 描述」做 BM25，再算一个 `confidence`：命中覆盖率、命中强度、命中词数、名字是否被完整命中、有没有靠词表猜中的成分，全揉进去。
3. **判**：`confidence ≥ 0.5` 就派；`0.5–0.6` 之间要求 agent 自己再看一眼描述，别硬派；名字里带 `video`/`image`/`voice` 这类媒介、用户却没提这个媒介的，直接降权。
4. **兜底**：没有对口的 skill，才用同一套 BM25 在提示词库里翻，`coverage < 0.45` 就当没翻到——**错误提示词比没有提示词更坏**。

全程零依赖、纯本地，不联网、不上传你的话。

## 和别的项目不一样

| 你已经见过的 | 它解决的问题 | 缺的那一环 |
| --- | --- | --- |
| prompts.chat、AI Short、各种 awesome-prompts | 收集提示词 | 用户得自己翻几千条、自己判断哪条合用 |
| neuro-skill、skill-router 这类路由器 | 帮 agent 选该加载哪个 skill | 只有 skill，没有「翻不出时拿提示词兜底」；也不会替用户把话说成人话 |
| MCP 提示词服务（如 skills-server） | 给开发者接提示词库 | 要写配置、要懂 MCP，普通用户摸不到 |

翻译翻译只做一件事：**人话 → 派给谁 → 直接干活**。不要求用户记 skill 名，也不要求他逛库。

## 数据

提示词库是兜底层，不是主菜。

| 来源 | 条数 | 许可 |
| --- | --- | --- |
| [prompts.chat](https://github.com/f/prompts.chat) | 2965 | CC0-1.0 |
| [AI Short / ChatGPT-Shortcut](https://github.com/rockbenben/ChatGPT-Shortcut) | 234 | MIT |

原始 3539 条，入库 3199 条：剔除了 30 条越狱/无限制类、124 条过短、175 条超长、11 条重复。每条都保留上游链接，可回溯核对。详见 [NOTICE.md](NOTICE.md)。

**代码 MIT，提示词正文版权归原作者。**

## 已知短板

- **只在你已经装了的 skill 里挑。** 没有的不会去网上找、也不会替你装；这时候退到提示词库。
- **词面撞车会派错。** 说「视频配个音」，可能因为「视频」二字被派给 `video-shotcraft` 而不是 `chatcut-voice`——所以 0.5–0.6 区间要求 agent 看一眼描述再决定。
- **公开的任务型提示词总共 3500 条上下**，辞职信、育儿、宠物健康、本地生活这类生活琐事兜底也不够；上游库大多是 "Act as X" 的角色扮演，不是任务模板。
- **中文口语的同音、简称**（「整份 BP」「天眼查一下」）可能翻不出，它会如实说，而不是硬凑。

## 开发

```bash
npm test                    # 自检：提示词检索 + 调度断言
node scripts/skilltest.mjs  # 22 条人话的调度评测（当前 21/22）
node scripts/eval.mjs       # 22 条中文意图的提示词检索评测
node bin/fanyi.mjs route "剪个口播视频" --json
node bin/fanyi.mjs skills                    # 看它扫到了哪些 skill、从哪扫的
node bin/fanyi.mjs match "帮我写个周报" "weekly report" --json
node bin/fanyi.mjs doctor
```

目录：

```text
SKILL.md              给 agent 看的说明书（触发词、派活规矩、兜底流程）
bin/fanyi.mjs         CLI：route / skills / match / show / list / stats / doctor
src/skills.mjs        发现并解析本机已装的 skill
src/dispatch.mjs      调度打分：confidence、触发词剥离、媒介降权
src/search.mjs        BM25 检索与中英查询扩展
data/prompts.jsonl    兜底提示词（3199 条，7.1 MB）
scripts/skilltest.mjs 调度评测
```

## 名字

来自《让子弹飞》。张麻子让师爷「翻译翻译，什么叫惊喜」——师爷翻了一遍，说「惊喜就是……」。
这个 skill 就是那个师爷：你说人话，他告诉你这活该谁干。
