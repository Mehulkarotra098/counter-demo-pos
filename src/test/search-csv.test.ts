import { describe, expect, it } from 'vitest';
import { SAMPLE_MENU_CSV as csvText } from '../data/sampleMenu';
import { csvCell, guessMapping, parseCsv, previewMenuImport, toCsv } from '../domain/csv';
import { searchMenu } from '../domain/search';
import type { MenuItem } from '../domain/types';

const rows = parseCsv(csvText);
const header = rows[0]!;
const preview = previewMenuImport(rows.slice(1), guessMapping(header));
const menu: MenuItem[] = preview.items.map((it, i) => ({ ...it, id: `i${i}`, sort: i }));
const top = (q: string) => searchMenu(menu, q)[0]?.item.name;

describe('sample menu', () => {
  it('has 30+ valid items with variants, modifiers, aliases and sold-out items', () => {
    expect(preview.errors).toEqual([]);
    expect(menu.length).toBeGreaterThanOrEqual(30);
    expect(menu.some((m) => m.variants.length > 1)).toBe(true);
    expect(menu.filter((m) => !m.available).length).toBeGreaterThan(0);
    const cc = menu.find((m) => m.name === 'Cold Coffee')!;
    expect(cc.price).toBe(16000);
    expect(cc.modifiers.find((m) => m.name === 'Less ice')?.price).toBe(0);
  });
});

describe('menu search', () => {
  it('finds by alias, initials, partial words and name start', () => {
    expect(top('cc')).toBe('Cold Coffee');
    expect(top('ps')).toBe('Paneer Sandwich');
    expect(top('mc')).toBe('Masala Chai');
    expect(top('pan sand')).toBe('Paneer Sandwich');
    expect(top('sand pan')).toBe('Paneer Sandwich');
    expect(top('cold cof')).toBe('Cold Coffee');
    expect(top('chai')).toBe('Chai');
    expect(top('bmt')).toBe('Bombay Masala Toast');
  });
  it('keeps sold-out items visible and tells missing items apart', () => {
    const wj = searchMenu(menu, 'watermelon')[0]!;
    expect(wj.item.available).toBe(false);
    expect(searchMenu(menu, 'pizza')).toEqual([]);
  });
});

describe('menu import validation', () => {
  const map = guessMapping(['Item Name', 'Section', 'Rate']);
  it('maps common header names', () => {
    expect(map).toEqual({ name: 0, category: 1, price: 2 });
  });
  it('rejects bad headers, prices and duplicates', () => {
    expect(previewMenuImport([['a', 'b']], guessMapping(['foo', 'bar'])).missingRequired).toEqual(['name', 'category', 'price']);
    const p = previewMenuImport([['Chai', 'Tea', '30'], ['Chai', 'Tea', '35'], ['Toast', 'Snacks', '12.345'], ['Soda', 'Drinks', 'free']], map);
    expect(p.errors.map((e) => e.field).sort()).toEqual(['price', 'price', 'row']);
    expect(p.duplicates).toBe(1);
  });
});

describe('exports are spreadsheet-safe', () => {
  it('escapes formula prefixes in user text but keeps numbers', () => {
    expect(csvCell('=HYPERLINK("x")', true)).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('@cmd', true)).toBe("'@cmd");
    expect(csvCell('-69.50', false)).toBe('-69.50');
    expect(toCsv(['a', 'b'], [['+1 note', 2]], [0])).toBe("a,b\r\n'+1 note,2\r\n");
  });
  it('parses quoted fields with commas and newlines', () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n1,"x\ny",3\n')).toEqual([['a', 'b,c', 'd "e"'], ['1', 'x\ny', '3']]);
  });
});
