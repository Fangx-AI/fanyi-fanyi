// 「口碑」只用能查证的东西：这技能包是谁出的、那个仓库有多少星、在这台机器上
// 被几个 agent 装过。查不到星的小仓库就不推荐——宁可回落到提示词或直接答。
//
// star 数是 2026-12 现查的快照（gh search repos / gh api），会过期，
// 重查命令：gh search repos "<名字>" --json fullName,stargazersCount

/** 推荐门槛：仓库不足这个星数，不进候选。 */
export const MIN_STARS = 50;

const KNOWN = [
  // 官方厂商出品，随产品发，不算星
  [/^chatcut-/, { tier: 'vendor', label: 'ChatCut 官方技能包', repo: null, stars: null }],
  [/^office-/, { tier: 'vendor', label: '随 DSH 内置', repo: null, stars: null }],
  [
    /^(image-gen|video-gen|voice|voice-isolation|transcription|music|multicam-sync|shader-gen|visual-analysis|digital-human|hypit|web-browser|widget-forms|skill-creator)$/,
    { tier: 'vendor', label: '随 DSH 内置', repo: null, stars: null },
  ],
  // 有公开仓库的，只认查到的星数
  [
    /^dbs-/,
    { tier: 'bundle', label: 'dbskill 工具箱', repo: 'dontbesilent2025/dbskill', stars: 11654 },
  ],
  [
    /^superpowers/,
    { tier: 'bundle', label: 'superpowers 技能集', repo: 'obra/superpowers', stars: 332442 },
  ],
];

/** Star count for a known repo, or null when we never verified it. */
export function reputationOf(name = '') {
  for (const [re, meta] of KNOWN) if (re.test(name)) return { ...meta };
  return { tier: 'unknown', label: '', repo: null, stars: null };
}

/**
 * Can this skill be put in front of the user at all?
 * Unknown provenance is not recommended: we can't tell a 3-star toy from a
 * 10k-star toolkit, and recommending blind is how you end up shipping junk.
 */
export function isRecommendable(name = '', packaged = false) {
  const rep = reputationOf(name);
  if (rep.tier === 'vendor') return true;
  if (typeof rep.stars === 'number') return rep.stars >= MIN_STARS;
  // No repo to count: only trust it when it ships a versioned package block.
  return packaged;
}

/** Same-provenance tie-break, capped so it can't outrank a bad description. */
export function reputationBonus(rep, installs = 1) {
  const base = rep.tier === 'vendor' ? 0.04 : rep.tier === 'bundle' ? 0.03 : 0;
  const breadth = Math.min(0.02, 0.005 * Math.max(0, installs - 1));
  return base + breadth;
}
