import type { MenuItem } from './types';

export interface SearchHit {
  item: MenuItem;
  score: number;
  /** Why it matched, shown as a small hint so staff learn the shortcuts: "alias cc", "initials". */
  reason: 'alias' | 'name' | 'words' | 'initials' | 'contains' | 'category';
  alias?: string;
}

export const normalize = (s: string) =>
  // Latin accents are folded (café → cafe); letters, marks and digits of every script are kept, so Devanagari
  // names and aliases (मसाला चाय) are searchable too.
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const words = (s: string) => normalize(s).split(' ').filter(Boolean);
const initials = (s: string) => words(s).map((w) => w[0]).join('');

/**
 * Menu search tuned for a busy counter:
 *  - aliases ("cc" → Cold Coffee) win outright,
 *  - the start of the name ("pan" → Paneer Sandwich),
 *  - partial words in any order ("sand pan", "cold cof"),
 *  - initials of several words ("ps" → Paneer Sandwich, "mc" → Masala Chai),
 *  - then anywhere in the name, then the category.
 * Sold-out items still appear (marked), so staff can tell "unavailable" from "not on the menu".
 */
export function searchMenu(items: MenuItem[], query: string, limit = 24): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  const qWords = q.split(' ');
  const compact = q.replace(/ /g, '');
  const hits: SearchHit[] = [];
  for (const item of items) {
    const name = normalize(item.name);
    const nameWords = words(item.name);
    let best: SearchHit | null = null;
    const consider = (score: number, reason: SearchHit['reason'], alias?: string) => {
      if (!best || score > best.score) best = { item, score, reason, ...(alias ? { alias } : {}) };
    };
    for (const a of item.aliases) {
      const na = normalize(a);
      if (!na) continue;
      if (na === q) consider(100, 'alias', a);
      else if (na.startsWith(q)) consider(80, 'alias', a);
    }
    if (name === q) consider(98, 'name');
    else if (name.startsWith(q)) consider(90, 'name');
    if (qWords.length && qWords.every((qw) => nameWords.some((nw) => nw.startsWith(qw)))) {
      consider(qWords.length > 1 ? 85 : 75, 'words');
    }
    if (compact.length >= 2 && !q.includes(' ')) {
      const ini = initials(item.name);
      if (ini === compact) consider(88, 'initials');
      else if (ini.startsWith(compact) && compact.length >= 2) consider(70, 'initials');
    }
    if (name.includes(q)) consider(50, 'contains');
    if (normalize(item.category).startsWith(q)) consider(30, 'category');
    if (best) {
      const b = best as SearchHit;
      b.score += (item.favorite ? 3 : 0) + (item.available ? 2 : 0);
      hits.push(b);
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.item.sort - b.item.sort).slice(0, limit);
}
