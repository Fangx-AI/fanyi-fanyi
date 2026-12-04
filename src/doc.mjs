// One place that decides what text a prompt is searchable by, so the build
// and the query side never drift apart.

import { tokenize } from './tokenize.mjs';

export const BODY_CHARS = 1200;

/** Field weights are expressed by repeating a field instead of a BM25F pass. */
export function searchText(entry) {
  const parts = [];
  const title = entry.title || '';
  if (title) parts.push(title, title, title);
  if (entry.titleAlt) parts.push(entry.titleAlt, entry.titleAlt);
  if (entry.desc) parts.push(entry.desc, entry.desc);
  if (entry.tags?.length) {
    const tags = entry.tags.join(' ');
    parts.push(tags, tags);
  }
  if (entry.prompt) parts.push(entry.prompt.slice(0, BODY_CHARS));
  return parts.join('\n');
}

export function hydrate(entry) {
  return { ...entry, tokens: tokenize(searchText(entry)) };
}
