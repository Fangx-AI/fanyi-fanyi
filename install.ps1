<#
  翻译翻译 安装脚本（Windows）

  默认装到 DeepSeek Harness 的技能目录：
    powershell -ExecutionPolicy Bypass -File install.ps1

  装到 Claude Code：
    powershell -ExecutionPolicy Bypass -File install.ps1 -Claude

  装到别处：
    powershell -ExecutionPolicy Bypass -File install.ps1 -SkillsDir "D:\skills\fanyi"
#>
param(
  [switch]$Claude,
  [string]$SkillsDir
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

if ($SkillsDir) {
  $target = $SkillsDir
} elseif ($Claude) {
  $target = Join-Path $env:USERPROFILE '.claude\skills\fanyi'
} else {
  $target = Join-Path $env:USERPROFILE '.dsh\skills\fanyi'
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  Write-Host "没找到 node。先装 Node.js 18 或更高版本：https://nodejs.org" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path (Join-Path $root 'data\prompts.jsonl'))) {
  Write-Host "这个目录里没有 data\prompts.jsonl，请在仓库根目录运行安装脚本。" -ForegroundColor Red
  exit 1
}

Write-Host "装到：$target"
New-Item -ItemType Directory -Force -Path $target | Out-Null

$skip = @('.git', '.cache', 'node_modules', 'install.ps1', 'install.sh')
Get-ChildItem -Path $root -Force | Where-Object { $skip -notcontains $_.Name } | ForEach-Object {
  Copy-Item -Path $_.FullName -Destination $target -Recurse -Force
}

Write-Host "复制完成，跑一下自检：" -ForegroundColor Cyan
& node (Join-Path $target 'bin\fanyi.mjs') doctor

Write-Host ""
Write-Host "装好了。重启你的 agent，然后说一句：" -ForegroundColor Green
Write-Host "  翻译翻译，帮我写个周报" -ForegroundColor Green
