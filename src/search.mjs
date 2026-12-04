// Zero-dependency BM25 over the whole corpus, built in memory at load time.
// The corpus is small enough (single-digit thousands of entries) that this is
// simpler and faster than shipping a serialised index alongside the data.

import { tokenize, normalize, hasCJK } from './tokenize.mjs';
import { LEXICON } from './lexicon.mjs';
import { wantsVisual } from './genre.mjs';

const LEX_KEYS = Object.keys(LEXICON).sort((a, b) => b.length - a.length);
const MAX_EXPANSIONS = 24;

/**
 * Chinese queries can't reach English prompts on lexical overlap alone, so we
 * bolt on the intent glossary. Agents are still encouraged to pass their own
 * English keywords — this only guarantees a floor.
 */
export function expandQuery(text) {
  if (!hasCJK(text)) return { text, added: [] };
  const added = [];
  for (const key of LEX_KEYS) {
    if (!text.includes(key)) continue;
    for (const en of LEXICON[key]) {
      if (added.length >= MAX_EXPANSIONS) break;
      if (!added.includes(en)) added.push(en);
    }
  }
  return added.length ? { text: `${text} ${added.join(' ')}`, added } : { text, added };
}

export class BM25 {
  constructor(docs, { k1 = 1.2, b = 0.75 } = {}) {
    this.docs = docs;
    this.k1 = k1;
    this.b = b;
    this.postings = new Map();
    this.dl = new Float32Array(docs.length);
    let total = 0;

    for (let i = 0; i < docs.length; i++) {
      const tokens = docs[i].tokens;
      this.dl[i] = tokens.length;
      total += tokens.length;
      const tf = new Map();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      for (const [term, n] of tf) {
        let list = this.postings.get(term);
        if (!list) { list = []; this.postings.set(term, list); }
        list.push(i, n);
      }
    }
    this.avgdl = total / Math.max(1, docs.length) || 1;
    this.N = docs.length;
  }

  idf(term) {
    const list = this.postings.get(term);
    const df = list ? list.length / 2 : 0;
    return Math.log(1 + (this.N - df + 0.5) / (df + 0.5));
  }

  idfOf(term) {
    return this.idf(term);
  }

  scoreQuery(text) {
    const scores = new Float64Array(this.N);
    const seen = new Set();
    for (const term of tokenize(text)) {
      if (seen.has(term)) continue;
      seen.add(term);
      const list = this.postings.get(term);
      if (!list) continue;
      const idf = this.idf(term);
      for (let j = 0; j < list.length; j += 2) {
        const i = list[j];
        const tf = list[j + 1];
        scores[i] += idf * ((tf * (this.k1 + 1)) / (tf + this.k1 * (1 - this.b + (this.b * this.dl[i]) / this.avgdl)));
      }
    }
    return scores;
  }
}

const RRF_K = 60;
const IDF_CAP = 6;

/**
 * Multi-query search. The agent is expected to hand us several paraphrases
 * (Chinese original + English keywords), so results are fused rather than
 * trusting a single lexical pass.
 */
export function search(index, queries, { top = 8, minScore = 0 } = {}) {
  const prepared = queries.map((q) => {
    const { text, added } = expandQuery(String(q));
    return { original: String(q), text, added };
  });

  const perQuery = [];
  for (const p of prepared) {
    const raw = index.scoreQuery(p.text);
    let max = 0;
    for (let i = 0; i < raw.length; i++) if (raw[i] > max) max = raw[i];
    if (max === 0) continue;
    const order = [...raw.keys()].sort((a, b) => raw[b] - raw[a]).slice(0, 200);
    perQuery.push({ p, raw, max, order });
  }
  if (!perQuery.length) return [];

  const fused = new Map();
  for (const { raw, max, order } of perQuery) {
    for (let rank = 0; rank < order.length; rank++) {
      const i = order[rank];
      const norm = raw[i] / max; // 0..1 within this query
      const rrf = (60 / (RRF_K + rank + 1)) * 0.25;
      const prev = fused.get(i) || { score: 0, hits: 0 };
      fused.set(i, { score: prev.score + 0.75 * norm + rrf, hits: prev.hits + (norm > 0.35 ? 1 : 0) });
    }
  }

  // Query-term mass, used to tell a real match from a coincidental one.
  // CJK single characters are recall noise (every Chinese sentence shares a
  // handful), so when the agent supplied English intent words we score
  // coverage against those only — they are the part that actually names the task.
  const qLatin = new Map();
  const qCJK = new Map();
  const addTerms = (text) => {
    for (const term of tokenize(text)) {
      const bucket = hasCJK(term) ? qCJK : qLatin;
      if (!bucket.has(term)) bucket.set(term, Math.min(index.idfOf(term), IDF_CAP));
    }
  };
  // Coverage measures what the caller asked for, not what the glossary guessed;
  // auto-added synonyms would otherwise water down a correct match.
  for (const p of prepared) addTerms(p.original);
  if (!qLatin.size) for (const p of prepared) addTerms(p.added.join(' '));
  const sum = (m) => { let s = 0; for (const v of m.values()) s += v; return s; };
  const useLatin = qLatin.size > 0;
  const qTerms = useLatin ? qLatin : qCJK;
  const qMass = sum(qTerms);

  const normQueries = queries.map((q) => normalize(q)).filter((q) => q.length >= 2);
  const visual = wantsVisual(queries.map(String));
  const out = [];
  for (const [i, { score, hits }] of fused) {
    const doc = index.docs[i];
    const nt = normalize(doc.title);
    const na = normalize(doc.titleAlt || '');
    let bonus = 0;
    for (const q of normQueries) {
      if (nt && nt === q) bonus = Math.max(bonus, 0.9);
      else if (nt && nt.length >= 4 && (nt.includes(q) || q.includes(nt))) bonus = Math.max(bonus, 0.35);
      if (na && na === q) bonus = Math.max(bonus, 0.6);
    }

    doc._set ||= new Set(doc.tokens);
    let mass = 0;
    for (const [term, idf] of qTerms) if (doc._set.has(term)) mass += idf;
    const coverage = qMass > 0 ? mass / qMass : 0;

    let total = (score * (1 + 0.15 * Math.max(0, hits - 1)) + bonus) * (0.55 + 0.45 * coverage);
    // Image/video prompt packs share a lot of vocabulary with everything else;
    // unless the ask is visual, they crowd out the actual answer.
    if (doc.genre === 'image' || doc.genre === 'video') total *= visual ? 1.1 : 0.3;
    // ai-short's own ordering weight: prompts people actually kept using.
    // log-scaled so a 1000-weight card can't outrank a better subject match.
    total *= 1 + 0.12 * Math.log10(1 + Math.max(0, doc.popularity || 0));
    out.push({ i, doc, score: total, coverage });
  }

  out.sort((a, b) => b.score - a.score);
  const best = out[0]?.score || 0;
  const floor = Math.max(minScore, best * 0.15);

  return out
    .filter((r) => r.score >= floor)
    .slice(0, top)
    .map(({ i, doc, score, coverage }) => ({
      id: doc.id,
      title: doc.title,
      titleAlt: doc.titleAlt || '',
      desc: doc.desc || '',
      source: doc.source,
      tags: doc.tags || [],
      genre: doc.genre || 'text',
      popularity: doc.popularity || 0,
      quality: doc.quality || 0,
      score: Math.round(score * 1000) / 1000,
      coverage: Math.round(coverage * 100) / 100,
      why: whyItMatched(index, prepared, doc),
      expanded: prepared.flatMap((p) => p.added),
    }));
}

/** Which query terms actually carried the match. */
function whyItMatched(index, prepared, doc) {
  const docTokens = new Set(doc.tokens);
  const scored = new Map();
  for (const p of prepared) {
    for (const term of tokenize(p.text)) {
      if (!docTokens.has(term)) continue;
      const idf = index.idfOf(term);
      if (idf > (scored.get(term) || 0)) scored.set(term, idf);
    }
  }
  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t);
}
