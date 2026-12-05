import { describe, expect, it } from 'vitest';
import { allocate, formatINR, parseRupees, roundDiv, toRupeeString } from '../domain/money';
import { computeTotals, discountAmount } from '../domain/tax';

const line = (key: string, rupees: number, qty = 1, mods = 0, rateBp = 500) => ({ key, unitPrice: rupees * 100, modifiersPrice: mods, qty, rateBp });

describe('canonical takeaway fixture', () => {
  it('2 chai ₹30 + cold coffee ₹160 (Less ice ₹0) + paneer sandwich ₹190 at synthetic 5%', () => {
    const t = computeTotals([line('chai', 30, 2), line('cc', 160, 1, 0), line('ps', 190)], 'exclusive');
    expect(t.subtotal).toBe(41000);
    expect(t.tax).toBe(2050);
    expect(t.total).toBe(43050);
    expect(formatINR(t.total)).toBe('₹430.50');
    expect(50000 - t.total).toBe(6950);
    expect(t.lines.reduce((a, l) => a + l.tax, 0)).toBe(t.tax);
  });
});

describe('money helpers', () => {
  it('rounds half up and allocates by largest remainder, always summing to the total', () => {
    expect(roundDiv(5, 2)).toBe(3);
    expect(roundDiv(4, 2)).toBe(2);
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1, [1, 1])).toEqual([1, 0]);
    expect(allocate(0, [5, 5])).toEqual([0, 0]);
    const parts = allocate(997, [3, 7, 11, 13]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(997);
  });
  it('parses what cashiers type', () => {
    expect(parseRupees('500')).toBe(50000);
    expect(parseRupees('₹1,000.5')).toBe(100050);
    expect(parseRupees('12.345')).toBeNull();
    expect(parseRupees('-5')).toBeNull();
    expect(parseRupees('abc')).toBeNull();
    expect(toRupeeString(-6950)).toBe('-69.50');
    expect(formatINR(12345600)).toBe('₹1,23,456.00');
  });
});

describe('golden fixtures: fractional paise', () => {
  it('exclusive tax rounds half up once per rate', () => {
    // ₹33.33 × 3 = ₹99.99; 5% = 499.95 paise → 500
    const t = computeTotals([line('a', 33.33, 3)], 'exclusive');
    expect(t.subtotal).toBe(9999);
    expect(t.tax).toBe(500);
    expect(t.total).toBe(10499);
  });
  it('inclusive tax backs out the taxable value', () => {
    // ₹100 inclusive of 5%: taxable 10000/1.05 = 9523.81 → 9524, tax 476
    const t = computeTotals([line('a', 100)], 'inclusive');
    expect(t.taxable).toBe(9524);
    expect(t.tax).toBe(476);
    expect(t.total).toBe(10000);
  });
  it('splits a percentage discount across lines and tax stays consistent', () => {
    const t = computeTotals([line('a', 30, 2), line('b', 160), line('c', 190)], 'exclusive', { kind: 'percent', value: 1000 });
    expect(t.discount).toBe(4100);
    expect(t.lines.map((l) => l.discount)).toEqual([600, 1600, 1900]);
    expect(t.taxable).toBe(36900);
    expect(t.tax).toBe(1845);
    expect(t.total).toBe(38745);
  });
  it('fixed discount with residual paise is allocated deterministically', () => {
    const t = computeTotals([line('a', 10), line('b', 10), line('c', 10)], 'exclusive', { kind: 'fixed', value: 1000 });
    expect(t.lines.map((l) => l.discount)).toEqual([334, 333, 333]);
    expect(t.discount).toBe(1000);
    expect(t.total).toBe(roundDiv(2000 * 105, 100));
  });
  it('caps a fixed discount at the subtotal', () => {
    expect(discountAmount(5000, { kind: 'fixed', value: 9000 })).toBe(5000);
  });
  it('mixed rates are taxed per rate group', () => {
    const t = computeTotals([line('a', 100, 1, 0, 500), line('b', 100, 1, 0, 1800)], 'exclusive');
    expect(t.tax).toBe(500 + 1800);
  });
});
