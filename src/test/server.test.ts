// The HTTP layer, run against Postgres (npm run test:pg): the route handlers the browser calls, end to end.
import { beforeEach, describe, expect, it } from 'vitest';
import { POST as rpcPost } from '../app/api/o/[outlet]/rpc/[op]/route';
import { GET as syncGet } from '../app/api/o/[outlet]/sync/route';
import { setDb } from '../db/db';
import { newId } from '../domain/ids';
import type { MenuItem, Order } from '../domain/types';
import type { SyncPayload } from '../server/sync';
import { freshDb } from './db';

const call = async (op: string, args: unknown[], extra: Record<string, unknown> = {}, outlet = 'e2e') => {
  const res = await rpcPost(new Request(`http://x/api/o/${outlet}/rpc/${op}`, { method: 'POST', body: JSON.stringify({ args, role: 'cashier', ...extra }) }), { params: Promise.resolve({ outlet, op }) });
  return { status: res.status, body: (await res.json()) as { ok: boolean; result: unknown; sync: SyncPayload; message?: string; kind?: string } };
};
const sync = async (since: number, epoch: string | null, outlet = 'e2e') => {
  const res = await syncGet(new Request(`http://x/api/o/${outlet}/sync?since=${since}&epoch=${epoch ?? ''}`), { params: Promise.resolve({ outlet }) });
  return ((await res.json()) as { sync: SyncPayload }).sync;
};
const manager = { role: 'manager' };

let menu: MenuItem[] = [];
let first: SyncPayload;
beforeEach(async () => {
  setDb(await freshDb());
  first = await sync(0, null); // first load sets up the outlet and menu
  menu = first.rows.menu as MenuItem[];
  const open = await call('openShift', [{ openingFloat: 200000, opId: newId('op') }], manager);
  expect(open.body.ok).toBe(true);
});

async function ringFixture() {
  const o = (await call('newOrder', [])).body.result as Order;
  const find = (n: string) => menu.find((m) => m.name === n)!;
  const cc = find('Cold Coffee');
  await call('addItem', [o.id, find('Chai').id, { qty: 2 }]);
  await call('addItem', [o.id, cc.id, { modifierIds: [cc.modifiers.find((m) => m.name === 'Less ice')!.id] }]);
  await call('addItem', [o.id, find('Paneer Sandwich').id, { note: 'Cut in half' }]);
  return o;
}

describe('API on Postgres', () => {
  it('first load returns the outlet, register and 33-item menu as a full snapshot', () => {
    expect(first.full).toBe(true);
    expect(menu).toHaveLength(33);
    expect((first.rows.meta as { key: string }[]).map((m) => m.key)).toContain('register');
    expect(first.rows).not.toHaveProperty('ops');
  });

  it('the canonical cash sale through the API: ₹430.50, change ₹69.50, receipt R1-000001', async () => {
    const o = await ringFixture();
    const r = await call('checkoutCash', [{ orderId: o.id, tendered: 50000, opId: newId('op') }]);
    expect(r.status).toBe(200);
    const res = r.body.result as { sale: { receiptNo: string; totals: { total: number } }; tender: { change: number } };
    expect([res.sale.receiptNo, res.sale.totals.total, res.tender.change]).toEqual(['R1-000001', 43050, 6950]);
  });

  it('five devices pressing "Complete" at once (same and different op IDs) record exactly one sale', async () => {
    const o = await ringFixture();
    const opId = newId('op');
    const results = await Promise.all([
      call('checkoutCash', [{ orderId: o.id, tendered: 50000, opId }]),
      call('checkoutCash', [{ orderId: o.id, tendered: 50000, opId }]),
      call('checkoutCash', [{ orderId: o.id, tendered: 50000, opId: newId('op') }]),
      call('checkoutCash', [{ orderId: o.id, tendered: 50000, opId: newId('op') }]),
      call('checkoutCash', [{ orderId: o.id, tendered: 60000, opId: newId('op') }]),
    ]);
    expect(results.every((r) => r.body.ok)).toBe(true);
    const saleIds = new Set(results.map((r) => (r.body.result as { sale: { id: string } }).sale.id));
    expect(saleIds.size).toBe(1);
    const all = await sync(0, null);
    expect(all.rows.sales).toHaveLength(1);
    expect((all.rows.tenders as { status: string }[]).filter((t) => t.status === 'confirmed')).toHaveLength(1);
  });

  it('a reused op ID with a different payload is refused and saves nothing', async () => {
    const o = await ringFixture();
    const opId = newId('op');
    expect((await call('checkoutCash', [{ orderId: o.id, tendered: 50000, opId }])).body.ok).toBe(true);
    const o2 = await ringFixture();
    const r = await call('checkoutCash', [{ orderId: o2.id, tendered: 50000, opId }]);
    expect([r.status, r.body.kind]).toEqual([409, 'op_reused']);
    expect((await sync(0, null)).rows.sales).toHaveLength(1);
  });

  it('the kitchen (another device) receives only the new tickets through the change feed', async () => {
    const before = await sync(0, null);
    const o = await ringFixture();
    await call('sendToKitchen', [o.id, newId('op')]);
    const delta = await sync(before.rev, before.epoch);
    expect(delta.full).toBe(false);
    expect((delta.rows.tickets as { code: string; station: string }[]).map((t) => `${t.code} ${t.station}`).sort()).toEqual(['R1-K0001 drinks', 'R1-K0002 food']);
    expect(delta.rows.menu).toBeUndefined();
    const again = await sync(delta.rev, delta.epoch);
    expect([again.full, Object.keys(again.rows).length]).toEqual([false, 0]);
  });

  it('the action reply carries the changes, so the device that acted is current immediately', async () => {
    const before = await sync(0, null);
    const o = (await call('newOrder', [], { since: before.rev, epoch: before.epoch })).body;
    expect(o.sync.full).toBe(false);
    expect((o.sync.rows.orders as Order[]).map((x) => x.id)).toContain((o.result as Order).id);
  });

  it('a reset changes the epoch, so every device reloads everything', async () => {
    const before = await sync(0, null);
    expect((await call('resetDemo', ['clean'])).body.ok).toBe(true);
    const after = await sync(before.rev, before.epoch);
    expect(after.full).toBe(true);
    expect(after.epoch).not.toBe(before.epoch);
    expect(after.rows.shifts ?? []).toHaveLength(0);
  });

  it('rejects malformed requests and unknown operations without touching the ledger', async () => {
    expect((await call('checkoutCash', [{ orderId: 'x', tendered: 'lots', opId: 'y' }])).status).toBe(400);
    expect((await call('dropTables', [])).status).toBe(404);
    const r = await call('closeShift', [{ shiftId: 'nope', countedCash: 1, explanation: '', opId: newId('op') }], { role: 'manager' });
    expect([r.status, r.body.kind]).toEqual([422, 'rule']);
  });

  it('roles come from the server: a cashier cannot close the shift, whatever name the client claims', async () => {
    const all = await sync(0, null);
    const shift = (all.rows.shifts as { id: string; status: string }[]).find((s) => s.status === 'open')!;
    const r = await call('closeShift', [{ shiftId: shift.id, countedCash: 200000, explanation: '', opId: newId('op') }], { role: 'cashier', actor: { role: 'manager', name: 'Fake' } });
    expect(r.body.message).toMatch(/Only a manager/);
  });

  it('restaurants are separate: their own menu, receipt numbers and data, and a reset touches only one', async () => {
    const cafe = await sync(0, null, 'udupi-tiffin');
    const dosa = (cafe.rows.menu as MenuItem[]).find((m) => m.name === 'Masala Dosa')!;
    expect(dosa).toBeTruthy();
    expect((cafe.rows.meta as { key: string; value: { outletName?: string } }[]).find((m) => m.key === 'register')?.value.outletName).toBe('Udupi Tiffin Room, Bengaluru');
    expect((await call('openShift', [{ openingFloat: 300000, opId: newId('op') }], manager, 'udupi-tiffin')).body.ok).toBe(true);
    const o = (await call('newOrder', [], {}, 'udupi-tiffin')).body.result as Order;
    await call('addItem', [o.id, dosa.id, {}], {}, 'udupi-tiffin');
    const r = await call('checkoutCash', [{ orderId: o.id, tendered: 10000, opId: newId('op') }], {}, 'udupi-tiffin');
    expect((r.body.result as { sale: { receiptNo: string; totals: { total: number } } }).sale.receiptNo).toBe('R1-000001');
    // The test café's own first sale is also R1-000001: separate registers, separate series.
    const mine = await ringFixture();
    const m = await call('checkoutCash', [{ orderId: mine.id, tendered: 50000, opId: newId('op') }]);
    expect((m.body.result as { sale: { receiptNo: string } }).sale.receiptNo).toBe('R1-000001');
    expect((await sync(0, null)).rows.sales).toHaveLength(1);
    expect((await call('resetDemo', ['clean'])).body.ok).toBe(true);
    expect((await sync(0, null)).rows.sales ?? []).toHaveLength(0);
    expect((await sync(0, null, 'udupi-tiffin')).rows.sales).toHaveLength(1);
  });

  it('the shared showcase restaurants cannot be wiped, restored or downloaded whole', async () => {
    for (const op of ['resetDemo', 'exportAll']) {
      const r = await call(op, op === 'resetDemo' ? ['clean'] : [], {}, 'udupi-tiffin');
      expect(r.status).toBe(422);
      expect(r.body.message).toMatch(/owner panel/);
    }
    // The hidden test restaurant keeps them.
    expect((await call('exportAll', [])).status).toBe(200);
  });

  it('an unknown restaurant is refused', async () => {
    expect((await call('newOrder', [], {}, 'nowhere')).status).toBe(404);
  });

  it('loads the example day in one request', async () => {
    const r = await call('resetDemo', ['example']);
    expect(r.body.ok).toBe(true);
    const all = await sync(0, null);
    const closed = (all.rows.shifts as { status: string; close?: { variance: number } }[]).find((s) => s.status === 'closed');
    expect(closed?.close?.variance).toBe(-2000);
    expect(all.rows.refunds).toHaveLength(1);
  });
});
