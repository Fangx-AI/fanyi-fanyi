// 「口碑」只有一个来源：这东西是谁出的、被多少人装。不编 star 数，不猜评分。
//
// 能拿到的硬信号只有两类：
//   1. 出处——官方厂商出的技能包，随产品一起发，坏了有人修；
//   2. 装机面——同一个 skill 同时出现在几个 agent 的技能目录里。
//
// 所以这里只给「档位」，不给分数：vendor > bundle > community > unknown。
// 打分时它只当同分时的偏置，不能盖过「描述对不上口」这种硬伤。

const TIERS = { vendor: 0.9, bundle: 0.78, community: 0.7, unknown: 0.55 };

const KNOWN = [
  [/^chatcut-/, 'vendor', 'ChatCut 官方技能包'],
  [/^office-/, 'vendor', '随 DSH 内置的办公组件'],
  [/^(image-gen|video-gen|voice|voice-isolation|transcription|music|multicam-sync|shader-gen|visual-analysis|digital-human|hypit|web-browser|widget-forms|skill-creator)$/, 'vendor', '随 DSH 内置'],
  [/^dbs-/, 'bundle', 'dbskill 工具箱'],
  [/^superpowers-/, 'bundle', 'superpowers 技能集'],
  [/^(money-coach|talking-head-guide|app-promo-guide|ugc-ad-guide|product-help)$/, 'bundle', '常用独立技能包'],
];

const DEFAULT = { tier: 'unknown', score: TIERS.unknown, because: '' };

/** Looks up a skill's provenance. Unknown skills get the neutral tier. */
export function reputationOf(name = '') {
  for (const [re, tier, because] of KNOWN) {
    if (re.test(name)) return { tier, score: TIERS[tier], because };
  }
  return { ...DEFAULT };
}

/** How much reputation is allowed to move a candidate: at most ±0.04. */
export function reputationBonus(rep, installs = 1) {
  const base = 0.04 * (rep.score - TIERS.unknown);
  const breadth = Math.min(0.02, 0.005 * Math.max(0, installs - 1));
  return base + breadth;
}
