# 覆盖情况

这份文件记录「这个库现在能翻出什么、翻不出什么」，用 `node scripts/eval.mjs` 复现。

## 翻得出来的（前 3 条里有一条真正对口的）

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

库现在的强项是**职场文书和结构化输出**（周报、简历、合同、论文、PPT、面试），弱项是**生活琐事和中文互联网场景**（辞职、育儿、宠物、小红书、加薪）。

原因是上游库以英文「Act as X」角色扮演为主，缺具体任务模板。补法有三条，按性价比排：

1. **收别人的中文提示词**：AI Short 只有 234 条，中文社区还有大量散落在公众号、飞书文档、小红书里的提示词，需要人肉搬运 + 授权确认。
2. **把英文角色扮演改写成任务模板**：比如把「Act as a Career Coach」改写成「输入你的处境，输出三个选项 + 每个选项的代价」。这是创作，不是抓取，但一条能顶十条。
3. **并入图片/视频提示词**：能让总条数上万，但和「帮我把话说清楚」的主线关系不大，建议单独开 `--genre image` 子库，别混进主检索。

欢迎按上面任何一条提 PR。
