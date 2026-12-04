// Tokenizer shared by the indexer and the query side.
// Latin words are lowercased and lightly stemmed; CJK runs are cut into bigrams.
// Keeping both sides identical is what makes Chinese queries hit English prompts
// once the agent has expanded them into English keywords.

const CJK_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/;
const LATIN = /[A-Za-z][A-Za-z0-9'’+#._-]*|\d+[A-Za-z0-9]*/;

// Function characters that carry no intent in a Chinese query. Any bigram that
// contains one of them is dropped: "我想", "写个", "怎么" are all filler, while
// real content words ("周报", "合同", "报错") never contain them.
const CN_STOP_CHARS = new Set(
  ('的了是我你他她它们这那请帮给让把被在和有就都也还很吗呢吧啊嗯么什怎想要会能说来去上下里个们一不没看做跟与或但却再又才只太更最因为所以如果那么可以些'
    .split(''))
);

const EN_STOP = new Set(
  ('a an the and or but if then than that this these those of to in on at by for from with without into over under ' +
    'is are was were be been being do does did doing have has had having i me my we our you your he she it they them ' +
    'as at so such can could should would will shall may might must not no nor only own same too very just about ' +
    'your please help want need give make get use using act act as role').split(/\s+/)
);

export function hasCJK(text) {
  return typeof text === 'string' && CJK_CHAR.test(text);
}

/** Fraction of CJK characters — used to tag an entry as zh vs en. */
export function cjkRatio(text) {
  if (!text) return 0;
  let cjk = 0;
  for (const ch of text) if (CJK_CHAR.test(ch)) cjk++;
  return cjk / Math.max(1, [...text].length);
}

export function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 3 && word.endsWith('es') && !word.endsWith('ses')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) return word.slice(0, -1);
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  return null;
}

export function tokenize(text) {
  const tokens = [];
  if (!text) return tokens;
  const re = new RegExp(`${LATIN.source}|${CJK_RUN.source}`, 'g');
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    if (CJK_CHAR.test(raw[0])) {
      if (raw.length === 1) {
        if (!CN_STOP_CHARS.has(raw)) tokens.push(raw);
        continue;
      }
      for (let i = 0; i < raw.length - 1; i++) {
        if (CN_STOP_CHARS.has(raw[i]) || CN_STOP_CHARS.has(raw[i + 1])) continue;
        tokens.push(raw.slice(i, i + 2));
      }
    } else {
      const word = raw.toLowerCase().replace(/[.'’]+$/, '');
      if (word.length < 2 || EN_STOP.has(word)) continue;
      if (/^[a-z]+$/.test(word)) {
        tokens.push(word);
        const s = stem(word);
        if (s) tokens.push(s);
      } else {
        tokens.push(word);
      }
    }
  }
  return tokens;
}

/** Loose normalisation for dedupe / exact-title matching. */
export function normalize(text) {
  return (text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, ' ')
    .replace(/[\p{P}\p{S}]+/gu, '')
    .trim();
}
