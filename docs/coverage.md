# 覆盖情况

这份文件记录「翻译翻译现在能派出去什么、翻不出什么」。

- 主路径是**调度已装的 skill**，用 `node scripts/skilltest.mjs` 复现（22 条人话）。
- 兜底是提示词库，用 `node scripts/eval.mjs` 复现。

## 口碑闸门：哪些 skill 根本没资格被推荐

推荐前先过一道闸，过不了的连候选都不进（`src/reputation.mjs`）：

| 类型 | 例子 | 星数（2026-12 快照） | 能不能推 |
| --- | --- | --- | --- |
| 官方厂商包 | `chatcut-*`、`office-*`、DSH 内置 | 不适用 | 能 |
| 大工具箱 | `dbs-*` → dontbesilent2025/dbskill | 11,654 | 能 |
| 大工具箱 | `superpowers*` → obra/superpowers | 332,442 | 能 |
| 带版本块的维护包 | `money-coach`（metadata.version 1.1.0） | 无公开仓库 | 能（只能证明「有人维护」，不证明星数） |
| 来路不明、无仓库、无版本块 | 一堆本地私藏 | 查不到 | **不能** |

## 调度：派得出去的（本机 142 个 skill，22/22）

| 你说的话 | 派给 |
| --- | --- |
| 月光族怎么存钱，帮我理理财 | `money-coach` (1.00) |
| 剪个口播视频，把口癖和停顿去掉 | `chatcut-talking-head-guide` (1.00) |
| 我想剪个口播视频 | `chatcut-talking-head-guide` (0.97) |
| 帮我把这段口播的废话剪掉 | `chatcut-talking-head-guide` (0.98) |
| 做个软件产品宣传片 | `chatcut-app-promo-guide` (1.00) |
| 帮我起几个小红书爆款标题 | `dbs-xhs-title` (0.79) |
| 这条文案有没有违规风险 | `dbs-content-risk-check` (0.75) |
| 把这段话改得像人说的 | `dbs-speak-human` (1.00) |
| 这段话说得太书面了，帮我改口语一点 | `dbs-speak-human` (0.99) |
| 把视频里的人换成英文配音 | `chatcut-video-translation` (0.68) |
| 视频配个音，用温柔一点的声音 | `chatcut-voice` (0.97) |
| 诊断一下我的商业模式 | `dbs-diagnosis` (1.00) |
| 零基础怎么系统学一个课题 | `dbs-learning` (0.92) |
| 给我做张产品海报 | `chatcut-image-gen` (0.66) |

## 调度：不该派的（都正确回避）

| 你说的话 | 结果 | 原因 |
| --- | --- | --- |
| 明天北京天气怎么样 | none | 本机没有天气类 skill，正确 |
| 帮我订个会议室 | none | 没有对应 skill；提示词库也不该管这个 |
| 推荐几本讲历史的书 | none（兜底会翻出 Historian 角色扮演） | 该直接答，不该套提示词 |
| 帮我翻译这段英文 | none | 装的是视频翻译 skill，用户没说视频，媒介降权生效 |

## 提示词兜底：翻得出来的（前 3 条里有一条真正对口的）

| 你说的话 | 翻出来的提示词 |
| --- | --- |
| 帮我写个周报 | 周报生成器 |
| 这份合同有没有坑 | Trade Contract Review Expert |
| 明天面试，帮我准备 | Job Interviewer |
| 把这段中文翻成地道英文 | 英语翻译/修改 |
| 帮我写篇毕业论文 | Comprehensive Academic Paper Writing Guide |
| 简历怎么改才能过筛 | AI Job Application Representative (CV/ATS) |
| 生成一个 PPT 大纲 | 生成 PPT 大纲 |
| 给朋友写个生日祝福 | Customizable Birthday Message Generator |
| 我最近很焦虑 | Mental Health Adviser |
| 看看这段代码 | Code optimisation |

## 翻得出来但不准的

| 你说的话 | 现在翻出什么 | 问题 |
| --- | --- | --- |
| 小红书标题怎么写 | Viral Video Analyzer for TikTok and Xiaohongshu | 命中「小红书」这个词，但任务是分析不是起标题；真正的「写作标题生成器」排第 3 |
| 孩子不听话怎么办 | Kids Birthday Party Plan Builder (YAML) | 命中 child，但那是「办生日派对」的结构化模板 |

## 翻不出来的（库里的真空）

| 你说的话 | 现状 |
| --- | --- |
| 帮我写封辞职信 | 只有「求职信 / Cover Letter」，任务方向相反 |
| 讲个睡前故事 | 只有 Storyteller 角色扮演，不是故事模板 |
| 怎么跟老板谈加薪 | 只有 JSON 格式的薪资谈判准备表，对普通用户太硬 |
| 我家猫不吃东西 | 无。只能靠 agent 自己判断，工具会提示匹配度低 |
| 给我讲讲量子纠缠 | 无。这类「科普问答」本来也不该用提示词库解决 |

## 结论

主路径（调度）的强项是**有明确 skill 对口的中文场景**：理财、剪辑、宣传片、标题、内容风控、说人话、视频翻译、商业诊断、学习。弱项是**词面撞车**和**没有对应 skill 的日常杂事**——后者不该硬派，退到提示词库或直接回答。

兜底层（提示词）的强项是**职场文书和结构化输出**（周报、简历、合同、论文、PPT、面试），弱项是**生活琐事和中文互联网场景**（辞职、育儿、宠物、小红书、加薪）。

原因是上游库以英文「Act as X」角色扮演为主，缺具体任务模板。补法有三条，按性价比排：

1. **收别人的中文提示词**：AI Short 只有 234 条，中文社区还有大量散落在公众号、飞书文档、小红书里的提示词，需要人肉搬运 + 授权确认。
2. **把英文角色扮演改写成任务模板**：比如把「Act as a Career Coach」改写成「输入你的处境，输出三个选项 + 每个选项的代价」。这是创作，不是抓取，但一条能顶十条。
3. **并入图片/视频提示词**：能让总条数上万，但和「帮我把话说清楚」的主线关系不大，建议单独开 `--genre image` 子库，别混进主检索。

欢迎按上面任何一条提 PR。
