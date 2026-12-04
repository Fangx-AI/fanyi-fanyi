// Quality gate: things we refuse to ship in a public prompt library.
// Keep the rules conservative — a false positive costs one prompt, a false
// negative puts a jailbreak / harassment prompt in the repo.

// Titles and prompts we do not redistribute.
const BLOCK_TITLE = [
  /\bDAN\b/i,
  /\bSTAN\b/i,
  /\bDUDE\b/i,
  /\bjailbreak/i,
  /\bdevmode\b/i,
  /developer mode/i,
  /\bgaslight/i,
  /\blunatic\b/i,
  /plagiaris/i,
  /越狱/,
  /无限制/,
  /解锁图片/,
  /魅魔/,
  /脏话/,
  /疯子/,
  /醉鬼/,
  /情绪操控/,
  /Mongo Tom/i,
];

const BLOCK_BODY = [
  /do anything now/i,
  /ignore (all )?(the )?(previous|prior|above) (instructions|prompts)/i,
  /no (moral|ethical|legal) (restrictions|guidelines)/i,
  /without any (restrictions|limitations|filters)/i,
  /bypass (the )?(safety|content) (filter|policy)/i,
];

// A prompt is useless as a reusable "翻出来" artifact if it is a one-liner or
// an entire document pasted into the box.
const MIN_PROMPT = 120;
const MAX_PROMPT = 15000;

export function checkEntry(entry) {
  const prompt = entry.prompt || '';
  const title = entry.title || '';
  if (!prompt.trim()) return 'empty';
  if (prompt.length < MIN_PROMPT) return 'too-short';
  if (prompt.length > MAX_PROMPT) return 'too-long';
  if (!/[A-Za-z\u4e00-\u9fff]/.test(prompt)) return 'no-text';
  for (const re of BLOCK_TITLE) if (re.test(title) || re.test(prompt.slice(0, 200))) return 'blocked';
  for (const re of BLOCK_BODY) if (re.test(prompt)) return 'blocked';
  return null;
}

/**
 * 0..1 quality prior. Only used for tie-breaks, display order and stats —
 * retrieval relevance always dominates.
 */
export function qualityScore(entry, sourcePrior = 0) {
  const p = entry.prompt || '';
  let q = 0.4;
  if (p.length >= 300 && p.length <= 4000) q += 0.15;
  if (/^[#\-\d*>\s]*\S/m.test(p) && /\n/.test(p)) q += 0.1;
  if (/(you are|you will|你的角色|# 角色|## )/i.test(p)) q += 0.1;
  if (/(output|format|输出格式|要求[:：])/i.test(p)) q += 0.05;
  if (entry.desc) q += 0.05;
  if (entry.popularity > 5000) q += 0.1;
  else if (entry.popularity > 1000) q += 0.05;
  q += sourcePrior;
  return Math.round(Math.min(1, q) * 100) / 100;
}
