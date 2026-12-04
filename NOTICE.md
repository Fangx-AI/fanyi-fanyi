# 数据来源与许可

本仓库的**代码**采用 MIT（见 `LICENSE`）。`data/prompts.jsonl` 里的**提示词正文**来自下列上游项目，版权归原作者，按上游许可证使用：

| 来源 | 上游仓库 | 许可证 | 本库条数 | 说明 |
| --- | --- | --- | --- | --- |
| prompts.chat | [f/prompts.chat](https://github.com/f/prompts.chat)（原 Awesome ChatGPT Prompts） | 数据 CC0-1.0，代码 MIT | 2965 | 社区众包，作者贡献 |
| AI Short | [rockbenben/ChatGPT-Shortcut](https://github.com/rockbenben/ChatGPT-Shortcut) | MIT | 234 | 中文优先，中英双语条目 |

处理规则：

- 只保留提示词原文、标题、说明、标签和上游链接，**不改写正文**。
- 每条记录带 `source`、`sourceId`、`url`，可回溯到上游原始条目。
- 入库前剔除的内容：越狱/无限制类条目、过短（<120 字符）或过长（>15000 字符）的条目、规范化后重复的条目。剔除数量记录在 `data/manifest.json` 的 `dropped` 字段。
- 如果上游作者要求移除某条，请在 issue 里给出 `id` 或上游链接，下一个版本构建时删除。

CC0 数据不要求署名，但这里仍然标注来源，一是尊重作者，二是方便用户核对提示词质量。
