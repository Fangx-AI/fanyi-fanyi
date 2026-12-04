// 师爷的活儿：听懂一句人话，决定该把活派给谁。
// 第一顺位是本机已装的技能——它们带着自己的流程和工具，师爷只负责挑人；
// 挑不出来才回落到提示词，拿一条模板给模型照着写。
import { BM25, expandQuery, search } from './search.mjs';
import { tokenize, hasCJK } from './tokenize.mjs';
import { LEXICON } from './lexicon.mjs';
import { reputationOf, reputationBonus, isRecommendable } from './reputation.mjs';

const NAME_REPEAT = 1;
const IDF_CAP = 6;
const SATURATE = 5; // raw BM25 at which the score term is ~63% of full
const SKILL_MIN = 0.55;

const TRIGGER_RE = /(?:师爷[，,]?\s*)?给?翻译翻译|翻译一下(?=这|下|，|,|\s|$)/g;

/** Remove the trigger phrase, keep "帮我翻译这段英文" intact. */
export function stripTrigger(text) {
  return String(text)
    .replace(TRIGGER_RE, ' ')
    .replace(/^[\s，,。.！!？?：:、]+/, '')
    .replace(/[\s，,。.]+$/, '')
    .trim();
}

const MEDIUM_NAME = /(video|image|audio|voice|music|podcast|photo|design|poster)/i;
const MEDIUM_WORDS = {
  video: /视频|短片|片子|影片|video|clip/,
  image: /图|海报|封面|照片|picture|image|poster|cover/,
  poster: /海报|poster|封面/,
  photo: /照片|图|photo|picture/,
  audio: /声音|音频|配音|旁白|audio|voice|music/,
  voice: /声音|配音|旁白|朗读|voice|tts/,
  music: /音乐|配乐|歌|music|song|bgm/,
  podcast: /播客|podcast/,
  design: /设计|design|界面|ui|ux/,
  other: /./,
};
const PROMPT_MIN_COVERAGE = 0.45;

// "剪" is the whole request in "我想剪个口播视频", but a single Chinese character
// never survives bigram tokenization. Treat these action verbs as if the user had
// typed their English intent: they raise the bar for everyone (denominator) and
// only skills that actually say edit/cut/dub get the credit.
const ACTION_KEYS = ['剪', '剪辑', '剪掉', '配', '画', '拍'];

/** One BM25 index over skill name + description. ~100 skills, milliseconds. */
export function indexSkills(skills) {
  const docs = skills.map((s) => ({
    ...s,
    tokens: tokenize(`${s.name.replace(/[-_]/g, ' ')} `.repeat(NAME_REPEAT) + s.description),
  }));
  return new BM25(docs);
}

// Unlike the prompt corpus (English long-form, where Chinese bigrams are mostly
// noise), skill descriptions are short and often Chinese, so every term counts.
// Terms nobody ever wrote (`寮犱骇`, `鎾殑`) get the corpus-wide max idf, which
// would swamp the denominator. They can never match, so they don't count at all.
function queryTerms(index, original) {
  const terms = new Map();
  for (const term of tokenize(original)) {
    if (terms.has(term) || !index.postings.has(term)) continue;
    terms.set(term, Math.min(index.idfOf(term), IDF_CAP));
  }
  let mass = 0;
  for (const v of terms.values()) mass += v;
  return { terms, mass };
}

const evidence = (mass) => 1 - Math.exp(-Math.max(0, mass) / 2);

/**
 * Rank skills for a request. Confidence blends three signals, because lexical
 * score alone is happy to hand a 鐞嗗彂 request to a 鐞嗚储 skill:
 *   coverage    鈥?how much of what the user said actually landed
 *   saturation  鈥?absolute BM25 mass, squashed (a 2-word overlap caps out low)
 *   name hit    鈥?the user named the skill outright
 */
export function rankSkills(index, text, { top = 6 } = {}) {
  const expandedText = expandQuery(String(text)).text;
  const raw = index.scoreQuery(expandedText);
  const { terms, mass } = queryTerms(index, String(text));
  let totalMass = mass;
  for (const key of ACTION_KEYS) {
    if (!String(text).includes(key)) continue;
    for (const en of LEXICON[key] || []) {
      for (const term of tokenize(en)) {
        if (terms.has(term) || !index.postings.has(term)) continue;
        const idf = Math.min(index.idfOf(term), IDF_CAP);
        terms.set(term, idf);
        totalMass += idf;
      }
    }
  }
  const expandedTerms = new Set(tokenize(expandedText));
  let max = 0;
  for (let i = 0; i < raw.length; i++) if (raw[i] > max) max = raw[i];
  if (!max) return [];

  // The rarest thing the user said is the thing they actually want. Matching
  // 娴锋姤 says far more than matching 浜у搧, and "鎴戞兂瀛橀挶" is about 瀛橀挶, not 寮€濮?
  let keyTerm = null;
  let keyIdf = 0;
  for (const [term, idf] of terms) {
    if (idf > keyIdf) {
      keyIdf = idf;
      keyTerm = term;
    }
  }

  const flat = String(text).toLowerCase().replace(/[-_]/g, ' ');
  const order = [...raw.keys()].sort((a, b) => raw[b] - raw[a]).slice(0, 30);
  const second = order.length > 1 ? raw[order[1]] : 0;
  const margin = second > 0 ? Math.min(1, raw[order[0]] / second) : 1;

  const out = [];
  for (const i of order) {
    if (raw[i] <= 0) continue;
    // 查不到口碑的小仓库不进候选：低星的不推荐。
    if (!isRecommendable(index.docs[i].name, index.docs[i].packaged)) continue;
    const doc = index.docs[i];
    const set = new Set(doc.tokens);
    let hit = 0;
    const why = [];
    for (const [term, idf] of terms) {
      if (!set.has(term)) continue;
      hit += idf;
      why.push(term);
    }
    const coverage = totalMass > 0 ? Math.min(1, hit / totalMass) : 0;
    const words = doc.name.toLowerCase().replace(/[-_]/g, ' ').split(/\s+/).filter(Boolean);
    const nameHit = flat.includes(doc.name.toLowerCase().replace(/[-_]/g, ' ')) || (words.length > 1 && words.every((w) => flat.includes(w)));
    const keyHit = keyTerm ? set.has(keyTerm) : false;
    // A skill named "…video-translation" is the wrong desk for "翻译这段英文".
    // If the skill's name claims a medium, the user has to mention that medium.
    const medium = MEDIUM_NAME.exec(doc.name)?.[1]?.toLowerCase();
    const mediumOk = !medium || (MEDIUM_WORDS[medium] || MEDIUM_WORDS.other).test(flat);
    // How many of the user's words actually landed. One hit out of a sentence
    // is a coincidence; two or three is a topic. Intent words we inferred from
    // the glossary (鍙ｆ挱 鈫?talking head) count half: they're our guess, not the
    // user's.
    let inferred = 0;
    for (const term of expandedTerms) if (!terms.has(term) && set.has(term)) inferred++;
    const gate = 1 - Math.exp(-(why.length + 0.5 * inferred) / 1.1);
    let confidence =
      (0.5 * coverage + 0.3 * (1 - Math.exp(-raw[i] / SATURATE)) + 0.2 * evidence(hit)) * gate;
    if (nameHit) confidence += 0.15;
    if (keyHit) confidence += 0.12;
    if (margin >= 1.25) confidence += 0.05;
    if (!mediumOk) confidence *= 0.4;
    // A one-word request can't justify a skill on its own — unless the glossary
    // backed it up with real intent words (口播 → talking head, voiceover).
    if (terms.size <= 1 && !nameHit && inferred === 0) confidence = Math.min(confidence, 0.45);
    // Provenance and install breadth break near-ties (ChatCut 官方包 vs 某人的私藏),
    // but never outweigh a description that doesn't fit the ask.
    const rep = reputationOf(doc.name);
    confidence += reputationBonus(rep, doc.installs || 1);
    out.push({
      name: doc.name,
      description: doc.description,
      dir: doc.dir,
      installs: doc.installs || 1,
      reputation: rep.label,
      score: Math.round(raw[i] * 1000) / 1000,
      coverage: Math.round(coverage * 100) / 100,
      confidence: Math.round(Math.min(1, confidence) * 100) / 100,
      nameHit,
      why: why.slice(0, 6),
    });
  }
  out.sort((a, b) => b.confidence - a.confidence || b.score - a.score);
  return out.slice(0, top);
}

/**
 * The whole decision in one call: skill, or prompt, or nothing worth forcing.
 * `promptIndex` is optional so `fanyi skills` and tests can skip the corpus.
 */
export function route(text, { skillIndex, promptIndex, top = 6, self = 'fanyi' } = {}) {
  // The trigger phrase itself ("翻译翻译") must not decide who does the work:
  // stripped here as well as in the skill instructions, otherwise every call
  // looks like "translate this" and money-coach loses to fanyi itself.
  const asked = stripTrigger(text);
  if (!asked) {
    return {
      kind: 'none',
      confidence: 0,
      skill: null,
      alternatives: [],
      prompt: null,
      promptAlternatives: [],
      hint: '用户只说了触发词没说要干什么：看他的上一条消息，或者问一句「翻什么？」。',
    };
  }
  const skills = skillIndex
    ? rankSkills(skillIndex, asked, { top: top + 1 }).filter((s) => s.name !== self).slice(0, top)
    : [];
  const best = skills[0];

  if (best && best.confidence > SKILL_MIN) {
    return {
      kind: 'skill',
      confidence: best.confidence,
      skill: best,
      alternatives: skills.slice(1),
      prompt: null,
      hint: `立刻用 skill 工具加载 ${best.name}，把用户原话原样交给它，别再问一遍需求。`,
    };
  }

  const prompts = promptIndex ? search(promptIndex, [expandQuery(asked).text], { top: Math.min(top, 5) }) : [];
  const prompt = prompts[0] || null;
  if (prompt && prompt.coverage >= PROMPT_MIN_COVERAGE) {
    return {
      kind: 'prompt',
      confidence: prompt.coverage,
      skill: null,
      alternatives: [],
      prompt,
      promptAlternatives: prompts.slice(1),
      hint: '没有现成 skill 对口，从提示词库翻了一条最像的；照着它的结构干活。',
    };
  }

  return {
    kind: 'none',
    confidence: 0,
    skill: null,
    alternatives: skills.slice(0, 3),
    prompt: null,
    promptAlternatives: prompts.slice(0, 3),
    hint: '两边都没翻到合适的。别硬套，直接问用户要什么，或者按常识答。',
  };
}
