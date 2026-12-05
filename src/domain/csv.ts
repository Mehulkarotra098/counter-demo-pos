import { parseRupees, type Paise } from './money';
import { normalize } from './search';
import type { MenuItem, Modifier, Station, Variant } from './types';

/** RFC 4180-style parser: quoted fields, escaped quotes, commas and newlines inside quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

/**
 * Spreadsheet-safe cell. Text a user typed (item names, notes, reasons) that starts with = + - @ or a
 * control character is prefixed with an apostrophe so Excel/Sheets show it as text, never run it.
 */
export function csvCell(value: string | number | boolean | null | undefined, userText = false): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // Spreadsheet-safe: text that a spreadsheet could run as a formula gets a leading apostrophe. Plain numbers
  // (including negative amounts such as -10.00) stay numbers so the export still adds up.
  if (userText && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | boolean | null | undefined)[][], userTextCols: number[] = []): string {
  const set = new Set(userTextCols);
  return [header.map((h) => csvCell(h)).join(','), ...rows.map((r) => r.map((v, i) => csvCell(v, set.has(i))).join(','))].join('\r\n') + '\r\n';
}

// ---------- Menu import ----------

export const MENU_FIELDS = ['name', 'category', 'price', 'station', 'variants', 'modifiers', 'aliases', 'available', 'favorite'] as const;
export type MenuField = (typeof MENU_FIELDS)[number];
export const REQUIRED_FIELDS: MenuField[] = ['name', 'category', 'price'];

const SYNONYMS: Record<MenuField, string[]> = {
  name: ['name', 'item', 'item name', 'itemname', 'dish', 'product'],
  category: ['category', 'section', 'group', 'menu group', 'type'],
  price: ['price', 'rate', 'mrp', 'amount', 'price inr', 'price rs', 'selling price'],
  station: ['station', 'kitchen', 'kitchen station', 'counter', 'prep station'],
  variants: ['variants', 'sizes', 'size', 'variant'],
  modifiers: ['modifiers', 'add ons', 'addons', 'options', 'add on'],
  aliases: ['aliases', 'alias', 'short code', 'shortcode', 'code', 'search terms'],
  available: ['available', 'in stock', 'active', 'availability'],
  favorite: ['favorite', 'favourite', 'fav', 'quick key', 'pinned'],
};

/** Guesses which column holds which field. Unknown headers stay unmapped; the UI lets staff change it. */
export function guessMapping(header: string[]): Partial<Record<MenuField, number>> {
  const map: Partial<Record<MenuField, number>> = {};
  header.forEach((h, i) => {
    const n = normalize(h);
    for (const f of MENU_FIELDS) {
      if (map[f] === undefined && SYNONYMS[f].includes(n)) { map[f] = i; return; }
    }
  });
  return map;
}

export interface ImportRowError { row: number; field: MenuField | 'row'; message: string }
export interface ImportPreview {
  items: Omit<MenuItem, 'id' | 'sort'>[];
  errors: ImportRowError[];
  warnings: ImportRowError[];
  missingRequired: MenuField[];
  duplicates: number;
}

const yes = (s: string, fallback: boolean) => {
  const n = normalize(s);
  if (!n) return fallback;
  if (['yes', 'y', 'true', '1', 'available', 'in stock'].includes(n)) return true;
  if (['no', 'n', 'false', '0', 'sold out', 'unavailable', 'out of stock'].includes(n)) return false;
  return null;
};

/** "Regular:160|Large:190" → variants. Prices are rupees. */
function parsePairs(raw: string, kind: 'variant' | 'modifier'): { list: { name: string; price: Paise }[]; error?: string } {
  const list: { name: string; price: Paise }[] = [];
  for (const part of raw.split('|').map((p) => p.trim()).filter(Boolean)) {
    const at = part.lastIndexOf(':');
    const name = (at >= 0 ? part.slice(0, at) : part).trim();
    const priceText = at >= 0 ? part.slice(at + 1).trim() : '0';
    const price = parseRupees(priceText);
    if (!name) return { list, error: `a ${kind} has no name ("${part}")` };
    if (price === null) return { list, error: `${kind} "${name}" has an invalid price "${priceText}"` };
    if (list.some((x) => normalize(x.name) === normalize(name))) return { list, error: `${kind} "${name}" is listed twice` };
    list.push({ name, price });
  }
  return { list };
}

const slug = (s: string) => normalize(s).replace(/ /g, '-');

/**
 * Validates every row before anything is written. The caller commits only when `errors` is empty,
 * in one transaction, so a bad file never leaves a half-imported menu.
 */
export function previewMenuImport(rows: string[][], mapping: Partial<Record<MenuField, number>>, existing: MenuItem[] = [], mode: 'replace' | 'merge' = 'replace'): ImportPreview {
  const missingRequired = REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
  const errors: ImportRowError[] = [];
  const warnings: ImportRowError[] = [];
  const items: ImportPreview['items'] = [];
  let duplicates = 0;
  if (missingRequired.length) return { items, errors, warnings, missingRequired, duplicates };
  const seen = new Map<string, number>();
  const get = (r: string[], f: MenuField) => (mapping[f] === undefined ? '' : (r[mapping[f] as number] ?? '').trim());
  rows.forEach((r, idx) => {
    const rowNo = idx + 2; // 1-based, after the header row
    const name = get(r, 'name');
    const category = get(r, 'category');
    const priceText = get(r, 'price');
    let bad = false;
    const err = (field: ImportRowError['field'], message: string) => { errors.push({ row: rowNo, field, message }); bad = true; };
    if (!name) err('name', 'Name is empty');
    if (!category) err('category', 'Category is empty');
    const variantsRes = parsePairs(get(r, 'variants'), 'variant');
    if (variantsRes.error) err('variants', variantsRes.error);
    const price = parseRupees(priceText);
    if (!priceText && variantsRes.list.length === 0) err('price', 'Price is empty');
    else if (priceText && price === null) err('price', `"${priceText}" is not a price. Use rupees like 160 or 160.50`);
    const modsRes = parsePairs(get(r, 'modifiers'), 'modifier');
    if (modsRes.error) err('modifiers', modsRes.error);
    const stationText = normalize(get(r, 'station'));
    let station: Station = 'food';
    if (stationText === 'drinks' || stationText === 'drink' || stationText === 'bar' || stationText === 'beverages') station = 'drinks';
    else if (stationText === '' || stationText === 'food' || stationText === 'kitchen') station = 'food';
    else err('station', `Station must be "food" or "drinks", not "${get(r, 'station')}"`);
    const available = yes(get(r, 'available'), true);
    if (available === null) err('available', `Available must be yes or no, not "${get(r, 'available')}"`);
    const favorite = yes(get(r, 'favorite'), false);
    if (favorite === null) err('favorite', `Favorite must be yes or no, not "${get(r, 'favorite')}"`);
    const key = `${normalize(category)}|${normalize(name)}`;
    if (name && category) {
      if (seen.has(key)) {
        err('row', `Duplicate of row ${seen.get(key)}: "${name}" in "${category}" appears twice`);
        duplicates++;
      } else seen.set(key, rowNo);
      if (mode === 'merge' && existing.some((e) => `${normalize(e.category)}|${normalize(e.name)}` === key)) {
        warnings.push({ row: rowNo, field: 'row', message: `"${name}" already exists and will be updated` });
      }
    }
    if (bad) return;
    const itemSlug = slug(name);
    const variants: Variant[] = variantsRes.list.map((v) => ({ id: `${itemSlug}-${slug(v.name)}`, name: v.name, price: v.price }));
    const modifiers: Modifier[] = modsRes.list.map((m) => ({ id: `${itemSlug}-${slug(m.name)}`, name: m.name, price: m.price }));
    items.push({
      name,
      category,
      station,
      price: variants[0]?.price ?? (price as number),
      variants,
      modifiers,
      aliases: get(r, 'aliases').split('|').map((a) => a.trim()).filter(Boolean),
      favorite: favorite as boolean,
      available: available as boolean,
    });
  });
  return { items, errors, warnings, missingRequired, duplicates };
}
