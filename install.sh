#!/usr/bin/env bash
# 翻译翻译 安装脚本（macOS / Linux）
#
#   bash install.sh              # 装到 DeepSeek Harness (~/.dsh/skills/fanyi)
#   bash install.sh --claude     # 装到 Claude Code (~/.claude/skills/fanyi)
#   bash install.sh --dir PATH   # 装到指定目录

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="$HOME/.dsh/skills/fanyi"
CLAUDE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --claude) TARGET="$HOME/.claude/skills/fanyi"; CLAUDE=1; shift ;;
    --dir) TARGET="$2"; shift 2 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "不认识的参数：$1"; exit 1 ;;
  esac
done

command -v node >/dev/null 2>&1 || { echo "没找到 node。先装 Node.js 18+：https://nodejs.org"; exit 1; }
[ -f "$ROOT/data/prompts.jsonl" ] || { echo "这个目录里没有 data/prompts.jsonl，请在仓库根目录运行安装脚本。"; exit 1; }

echo "装到：$TARGET"
mkdir -p "$TARGET"

for item in "$ROOT"/*; do
  name="$(basename "$item")"
  case "$name" in
    install.ps1|install.sh|node_modules) continue ;;
  esac
  rm -rf "$TARGET/$name"
  cp -R "$item" "$TARGET/$name"
done

echo "复制完成，跑一下自检："
node "$TARGET/bin/fanyi.mjs" doctor

echo
echo "装好了。重启你的 agent，然后说一句："
echo "  翻译翻译，帮我写个周报"
