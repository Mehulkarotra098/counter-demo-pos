// Browser workflow checks from section 7 of the brief, run against the production build and its server.
// Usage: npm run build && npm run e2e   (needs Playwright's Chromium: npx playwright install chromium)
//   Local: starts `next start` on a fresh, throwaway local Postgres (PGlite). Nothing touches Neon.
//   Live:  E2E_URL=https://… npm run e2e  runs the same checks against a deployment. It RESETS that deployment's
//          data many times (every new browser context starts from a clean demo), so only point it at a demo.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4174;
const LIVE = process.env.E2E_URL ? process.env.E2E_URL.replace(/\/?$/, '/') : null;
const URL_ = LIVE ?? `http://localhost:${PORT}/`;
// The automated checks use their own hidden restaurant, so they never touch the showcase ones.
const APP = `${URL_}r/e2e`;
const API = `${URL_}api/o/e2e/`;
const EV = fileURLToPath(new URL('../docs/evidence/', import.meta.url));
mkdirSync(EV, { recursive: true });

const results = [];
let current = '';
const check = (name, ok, detail = '') => { results.push({ flow: current, name, ok: !!ok, detail: String(detail) }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` (${detail})` : ''}`); };
const visible = (loc, timeout = 5000) => loc.first().waitFor({ timeout }).then(() => true, () => false);
const shot = (page, name) => page.screenshot({ path: `${EV}${name}.png` });

const server = LIVE ? null : spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--port', String(PORT)], {
  stdio: 'ignore',
  // Empty DATABASE_URL: the server uses a throwaway local Postgres instead of Neon.
  env: { ...process.env, DATABASE_URL: '', POSTGRES_URL: '', COUNTER_PGLITE_DIR: join(mkdtempSync(join(tmpdir(), 'counter-e2e-')), 'pg') },
});
for (let i = 0; i < 150; i++) { try { if ((await fetch(`${URL_}api/health`)).ok) break; } catch { /* wait */ } await sleep(200); }
console.log(`Testing ${URL_}${LIVE ? ' (live deployment)' : ' (local production build, throwaway database)'}`);

/** Server-side truth: every table as the server holds it (the browser's copy is not trusted for counting). */
async function snapshot() {
  const r = await fetch(`${API}sync?since=0`, { cache: 'no-store' });
  return (await r.json()).sync.rows;
}
/** Back to a clean demo (sample menu, no shift) on the server: what a brand-new browser profile used to be. */
async function resetServer() {
  const r = await fetch(`${API}rpc/resetDemo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ args: ['clean'] }) });
  if (!(await r.json()).ok) throw new Error('reset failed');
}

const browser = await chromium.launch();
/** A new device. By default it starts the demo from clean; `fresh: false` joins the data as it is (a second device). */
async function newCtx({ fresh = true, ...opts } = {}) {
  if (fresh) await resetServer();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
  return ctx;
}
async function open(ctx, hash = '#/register') {
  const p = await ctx.newPage();
  p.__errors = [];
  p.on('pageerror', (e) => p.__errors.push(e.message));
  await p.goto(APP + hash);
  return p;
}
/** Counts rows of a table on the server (no app code involved). */
const count = async (_page, store, filter) => {
  const rows = (await snapshot())[store] ?? [];
  return filter ? rows.filter((r) => Object.entries(filter).every(([k, v]) => r[k] === v)).length : rows.length;
};
async function until(fn, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await fn()) return true; await sleep(150); }
  throw new Error('timed out waiting for the server');
}
async function openShift(p, float = '2000') {
  await p.getByTestId('float-input').fill(float);
  await p.getByTestId('open-shift').click();
  await p.getByTestId('search').waitFor();
}
const closeDialog = (p) => p.locator('dialog[open]').waitFor({ state: 'detached' });
async function search(p, q) { const s = p.getByTestId('search'); await s.fill(q); await s.press('Enter'); }
/** Waits until the basket shows the item, as a cashier would look before moving on. */
const inBasket = (p, name) => p.getByTestId(`line-${name}`).waitFor();
async function review(p) {
  await p.waitForFunction(() => !document.querySelector('[data-testid="review-payment"]')?.hasAttribute('disabled'));
  await p.keyboard.press('F8');
  await p.locator('dialog[open]').waitFor();
}
async function sendKitchen(p) {
  await p.waitForFunction(() => !document.querySelector('[data-testid="send-kitchen"]')?.hasAttribute('disabled'));
  const before = await count(p, 'tickets');
  await p.keyboard.press('Control+Enter');
  await until(async () => (await count(p, 'tickets')) > before);
}
async function ringFixture(p) {
  await search(p, 'chai'); await inBasket(p, 'Chai'); await search(p, 'chai');
  await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [data-testid="qty"]')?.textContent === '2');
  await search(p, 'cc');
  await p.getByRole('button', { name: /Less ice/ }).click();
  await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await search(p, 'ps'); await inBasket(p, 'Paneer Sandwich');
  await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: /Edit options and note/ }).click();
  await p.getByRole('button', { name: 'Cut in half' }).click();
  await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await p.getByTestId('line-Paneer Sandwich').getByText('“Cut in half”').waitFor();
}
async function payCash(p, amount) {
  await review(p);
  await p.getByTestId('cash-input').fill(amount);
  await p.getByTestId('complete-cash').click();
  await p.getByTestId('sale-saved').waitFor();
}
async function approve(p, reason, asCashier = true) {
  const dlg = p.locator('dialog[open]');
  await dlg.getByPlaceholder(/regular customer/i).fill(reason);
  if (asCashier) await dlg.locator('input[type=password]').fill('2468');
  await dlg.getByRole('button', { name: /Apply discount|Void order|Refund/ }).click();
  await closeDialog(p);
}
const ONLY = (process.env.FLOWS ?? '').split(',').filter(Boolean);
async function flow(name, fn) {
  if (ONLY.length && !ONLY.includes(name.split('.')[0])) return;
  current = name; console.log(`\n${name}`);
  const t0 = Date.now();
  try { await fn(); } catch (e) { check('flow completed without an exception', false, e.message.split('\n').slice(0, 3).join(' ').replace(/\s+/g, ' ')); }
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

// 1 ─ The sample order on a laptop with the keyboard, kitchen on a second device, receipts, close and export.
await flow('1. Laptop 1366×768, keyboard: sample order → kitchen on another device → cash → receipt → close → export', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  const kctx = await newCtx({ fresh: false, viewport: { width: 1024, height: 768 }, hasTouch: true });
  const kitchen = await open(kctx, '#/kitchen');
  await kitchen.getByTestId('kitchen').waitFor();
  await p.bringToFront();
  await ringFixture(p);
  check('basket total is ₹430.50', (await p.getByTestId('basket-total').textContent()) === '₹430.50');
  await shot(p, '01-register-fixture');
  await sendKitchen(p);
  await kitchen.getByText('Cut in half').waitFor({ timeout: 8000 });
  check('kitchen on a second device shows the tickets live, without reload', true);
  check('exactly one KOT per station (2 tickets)', (await count(p, 'tickets')) === 2);
  await shot(kitchen, '02-kitchen-new-tickets');
  await review(p);
  await p.getByTestId('cash-input').fill('500');
  check('change due ₹69.50 before commit', (await p.getByTestId('change-due').textContent()) === '₹69.50');
  await shot(p, '03-payment-cash');
  await p.getByTestId('complete-cash').click();
  await p.getByTestId('sale-saved').waitFor();
  check('sale saved with receipt R1-000001 and change ₹69.50', (await p.getByTestId('sale-saved').textContent()).includes('R1-000001') && (await p.getByTestId('done-change').textContent()) === '₹69.50');
  await p.getByTestId('print-receipt').click();
  await p.getByTestId('print-state').getByText(/^Print requested at/).waitFor();
  const pr = [await p.evaluate(() => window.__prints), await count(p, 'sales'), await count(p, 'prints')];
  check('print requested (browser dialog stubbed as cancelled), sale unaffected', pr.join() === '1,1,1', `prints called ${pr[0]}, sales ${pr[1]}, print records ${pr[2]}`);
  await shot(p, '04-sale-saved-80mm');
  await p.locator('dialog[open]').getByRole('button', { name: '58 mm' }).click();
  const w58 = await p.locator('.receipt.w58').boundingBox();
  check('58 mm receipt preview renders narrower', w58 && w58.width < 230, `${Math.round(w58?.width ?? 0)}px`);
  await p.getByTestId('new-order').click();
  await closeDialog(p);
  // Close as manager
  await p.goto(APP + '#/close');
  await p.getByTestId('role').selectOption('manager');
  check('expected cash ₹2,430.50', (await p.getByTestId('expected-cash').textContent()) === '₹2,430.50');
  await p.getByTestId('counted').fill('2430.50');
  check('variance shows ₹0.00', (await p.getByTestId('variance').textContent()) === '₹0.00');
  await p.getByTestId('close-shift').click();
  await p.getByTestId('closed-banner').waitFor();
  check('shift closed once', (await count(p, 'shifts', { status: 'closed' })) === 1);
  await shot(p, '05-close-shift-closed');
  const [d1] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-shift').click()]);
  const [d2] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-tx').click()]);
  const shiftCsv = (await (await d1.createReadStream()).toArray()).join('');
  const txCsv = (await (await d2.createReadStream()).toArray()).join('');
  writeFileSync(`${EV}export-shift.csv`, shiftCsv); writeFileSync(`${EV}export-transactions.csv`, txCsv);
  check('shift CSV reconciles: net sales 430.50, expected 2430.50, variance 0.00', /Net sales,430\.50/.test(shiftCsv) && /Expected cash,2430\.50/.test(shiftCsv) && /Variance,0\.00/.test(shiftCsv));
  const saleRows = txCsv.split('\r\n').filter((l) => l.includes(',sale,'));
  check('transactions CSV has the one sale for 430.50', saleRows.length === 1 && saleRows[0].includes(',430.50,'));
  check('no page errors', p.__errors.length === 0 && kitchen.__errors.length === 0, [...p.__errors, ...kitchen.__errors].join(' | '));
  await kctx.close();
  await ctx.close();
});

// 2 ─ Tablet with touch.
await flow('2. Tablet 1024×768, touch: basket and checkout stay reachable', async () => {
  const ctx = await newCtx({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  const p = await open(ctx);
  await openShift(p);
  await p.getByTestId('tile-Chai').tap(); await p.getByTestId('tile-Chai').tap();
  await p.getByTestId('tile-Paneer Sandwich').tap();
  const btn = await p.getByTestId('review-payment').boundingBox();
  check('review payment button fully visible without scrolling', btn && btn.y + btn.height <= 768, `bottom ${Math.round((btn?.y ?? 0) + (btn?.height ?? 0))}px`);
  const tile = await p.getByTestId('tile-Chai').boundingBox();
  check('menu tiles are at least 44×44 px', tile && tile.width >= 44 && tile.height >= 44);
  // Each tap is a round trip to the server: wait for all three to land (a lost tap would never reach ₹262.50).
  const reached = await p.waitForFunction(() => document.querySelector('[data-testid="basket-total"]')?.textContent === '₹262.50', null, { timeout: 8000 }).then(() => true, () => false);
  check('basket shows 2 chai + paneer = ₹262.50', reached, await p.getByTestId('basket-total').textContent());
  await shot(p, '06-tablet-register');
  await p.getByTestId('review-payment').tap();
  await p.getByRole('button', { name: 'Exact' }).tap();
  await p.getByTestId('complete-cash').tap();
  await p.getByTestId('sale-saved').waitFor();
  check('touch checkout completes', (await count(p, 'sales')) === 1);
  await shot(p, '07-tablet-sale-saved');
  await ctx.close();
});

// 3 ─ Losing the connection: nothing half-saved, nothing doubled.
await flow('3. Connection loss: saves are refused plainly, a lost reply is not paid twice, the sale lands once', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await search(p, 'vp'); await inBasket(p, 'Vada Pav');
  await ctx.setOffline(true);
  await p.getByTestId('offline-note').waitFor({ timeout: 10000 });
  check('offline: the register says the server is unreachable', true);
  await p.getByTestId('search').fill('chai'); await p.getByTestId('search').press('Enter');
  await p.getByTestId('storage-banner').waitFor();
  check('offline: adding an item says it was NOT saved and pauses payment', /NOT saved/.test(await p.getByTestId('storage-banner').textContent()) && (await p.getByTestId('review-payment').isDisabled()) && !(await p.getByTestId('line-Chai').count()));
  await ctx.setOffline(false);
  await p.getByTestId('storage-retry').click();
  await p.getByTestId('storage-banner').waitFor({ state: 'detached' });
  check('back online: Check connection clears the warning and the cart is intact', (await p.getByTestId('line-Vada Pav').count()) === 1);
  // The reply to "Complete" is lost after the server saved the sale: the retry must not record a second one.
  await review(p);
  await p.getByRole('button', { name: 'Exact' }).click();
  let dropped = 0;
  await p.route('**/rpc/checkoutCash', async (route) => {
    if (dropped++ === 0) { await route.fetch(); await route.abort('connectionreset'); } else await route.continue();
  });
  await p.getByTestId('complete-cash').click();
  await until(async () => (await count(p, 'sales')) === 1);
  await p.locator('dialog[open] .err').first().waitFor();
  check('lost reply: the cashier is told it may not have saved', /NOT saved|reach the server/.test(await p.locator('dialog[open] .err').first().textContent()));
  await p.unroute('**/rpc/checkoutCash');
  await p.keyboard.press('Escape'); await closeDialog(p);
  // Either the cashier chooses Check connection, or the 2-second sync gets there first: it brings in the sale that did
  // save, the register starts a fresh cart, and that successful save clears the warning on its own.
  const retry = p.getByTestId('storage-retry');
  if (await retry.isVisible()) await retry.click({ timeout: 3000 }).catch(() => {});
  await p.getByText(/Last sale R1-000001/).waitFor({ timeout: 8000 });
  await p.getByTestId('storage-banner').waitFor({ state: 'detached', timeout: 8000 });
  check('after the lost reply the register shows the sale that did save ("Last sale R1-000001") and a fresh cart, so nobody charges twice', (await p.getByTestId('line-Vada Pav').count()) === 0);
  await p.reload();
  await p.getByTestId('search').waitFor();
  check('after the retry and a reload: exactly one sale and one tender', (await count(p, 'sales')) === 1 && (await count(p, 'tenders')) === 1, `sales ${await count(p, 'sales')}, tenders ${await count(p, 'tenders')}`);
  await ctx.close();
});

// 4 ─ Double submit, two tabs, and a crash between commit and confirmation.
await flow('4. Double click, two tabs racing, and reload between commit and confirmation', async () => {
  const ctx = await newCtx();
  const a = await open(ctx);
  await openShift(a);
  await search(a, 'chai'); await inBasket(a, 'Chai');
  await review(a);
  await a.getByRole('button', { name: 'Exact' }).click();
  await a.getByTestId('complete-cash').dblclick();
  await a.getByTestId('sale-saved').waitFor();
  await sleep(300);
  check('double click: one sale, one tender', (await count(a, 'sales')) === 1 && (await count(a, 'tenders')) === 1);
  await a.getByTestId('new-order').click(); await closeDialog(a);
  await search(a, 'mc'); await inBasket(a, 'Masala Chai');
  const bctx = await newCtx({ fresh: false });
  const b = await open(bctx);
  await b.getByTestId('line-Masala Chai').waitFor();
  for (const pg of [a, b]) { await pg.bringToFront(); await review(pg); await pg.getByRole('button', { name: 'Exact' }).click(); }
  await Promise.all([a.getByTestId('complete-cash').click(), b.getByTestId('complete-cash').click()]);
  await sleep(800);
  check('two devices completing the same order: still one sale for it', (await count(a, 'sales')) === 2 && (await count(a, 'tenders', { status: 'confirmed' })) === 2);
  await bctx.close();
  await a.goto(APP + '#/register'); await a.reload();
  await a.evaluate(() => { localStorage.setItem('counter.testHooks', '1'); localStorage.setItem('counter.pauseAfterCommit', '1'); });
  await search(a, 'bmt'); await inBasket(a, 'Bombay Masala Toast');
  await review(a);
  await a.getByRole('button', { name: 'Exact' }).click();
  await a.getByTestId('complete-cash').click();
  await sleep(1000);
  check('interrupted: confirmation never showed', !(await a.getByTestId('sale-saved').isVisible()));
  await a.evaluate(() => { localStorage.removeItem('counter.pauseAfterCommit'); });
  await a.reload();
  await a.getByTestId('search').waitFor();
  check('after reload the committed sale exists exactly once', (await count(a, 'sales')) === 3);
  const last = await visible(a.getByText(/Last sale R1-000003/));
  check('register shows "Last sale R1-000003" to recover the receipt', last);
  await a.getByText(/Last sale R1-000003/).click();
  await a.getByTestId('order-detail').waitFor();
  check('reopened order shows Paid with its receipt', (await a.getByTestId('order-detail').textContent()).includes('R1-000003'));
  await shot(a, '08-recovered-after-interrupt');
  await ctx.close();
});

// 5 ─ Kitchen amendments, sold out, void, refund.
await flow('5. Amend a sent KOT, sold-out item, void with audit, refund a cash sale', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await search(p, 'chai'); await inBasket(p, 'Chai'); await search(p, 'ps'); await inBasket(p, 'Paneer Sandwich');
  await sendKitchen(p);
  await p.getByTestId('line-Chai').getByRole('button', { name: 'One more Chai' }).click();
  await search(p, 'fries'); await inBasket(p, 'Masala Fries');
  await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: 'One less Paneer Sandwich' }).click();
  await p.getByTestId('line-Paneer Sandwich').getByText(/Cancel 1 not sent/).waitFor();
  await sendKitchen(p);
  const k = await open(ctx, '#/kitchen');
  await k.getByText(/ADDED TO/).first().waitFor();
  const kinds = await k.locator('.kind').allTextContents();
  check('kitchen shows a linked ADDED TO ticket per station', kinds.filter((x) => x.startsWith('ADDED TO')).length === 2, kinds.join(' / '));
  check('kitchen shows a linked CANCEL FROM ticket for the sandwich', kinds.some((x) => x.startsWith('CANCEL FROM')));
  await shot(k, '09-kitchen-amendments');
  await k.close();
  await payCash(p, '500');
  await p.getByTestId('new-order').click(); await closeDialog(p);
  // Sold out
  await p.goto(APP + '#/menu');
  await p.getByRole('button', { name: /Cold Coffee available, mark sold out/ }).click();
  await p.goto(APP + '#/register');
  await p.getByTestId('search').fill('cc');
  check('search shows Cold Coffee as Sold out (not missing)', await visible(p.getByTestId('tile-Cold Coffee').getByText('Sold out')));
  await p.getByTestId('search').press('Enter');
  await sleep(300);
  check('Enter on a sold-out item adds nothing', !(await p.getByTestId('line-Cold Coffee').count()));
  await search(p, 'pizza');
  check('missing item shows "No item matches"', await visible(p.getByText('No item matches “pizza”.')));
  // Void
  await p.getByTestId('search').fill('');
  await search(p, 'vp'); await inBasket(p, 'Vada Pav');
  await sendKitchen(p);
  await p.getByRole('button', { name: 'Void order' }).click();
  await approve(p, 'Customer left (test)');
  const vt = await count(p, 'tickets', { kind: 'void' });
  check('void creates a VOID kitchen ticket', vt === 1, `void tickets ${vt}, voided orders ${await count(p, 'orders', { status: 'voided' })}`);
  // Refund the paid order
  await p.goto(APP + '#/orders');
  await p.locator('tbody tr', { hasText: 'Paid' }).first().click();
  await p.getByTestId('refund').click();
  await approve(p, 'Wrong item (test)');
  await p.getByTestId('refund-banner').waitFor();
  check('refund recorded as a linked record, original sale kept', (await count(p, 'refunds')) === 1 && (await count(p, 'sales')) === 1);
  await shot(p, '10-orders-refunded');
  await p.locator('tbody tr', { hasText: 'Voided' }).first().click();
  check('voided order shows its audit trail with the reason', await visible(p.getByTestId('order-detail').getByText('Customer left (test)')));
  await p.goto(APP + '#/close');
  check('close screen shows net sales ₹0.00 after the refund', await visible(p.getByTestId('net-sales').getByText('₹0.00', { exact: true })));
  await ctx.close();
});

// 6 ─ Simulated UPI.
await flow('6. Simulated UPI: pending never counts, confirm once, late payment after cash fallback is flagged', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await ringFixture(p);
  await review(p);
  await p.getByRole('button', { name: 'UPI (simulated)' }).click();
  await p.getByTestId('start-upi').click();
  const c = await open(ctx, '#/close');
  await c.getByTestId('issue-pending').waitFor();
  check('pending UPI listed as an issue and not in totals', await visible(c.getByTestId('net-sales').getByText('₹0.00', { exact: true })));
  await shot(c, '11-close-upi-pending');
  await c.close();
  await p.bringToFront();
  await p.getByTestId('sim-pay').click();
  await p.getByTestId('confirm-upi').click();
  await p.getByTestId('sale-saved').waitFor();
  check('staff confirmation completes one sale', (await count(p, 'sales')) === 1 && (await count(p, 'tenders', { status: 'confirmed', method: 'upi_sim' })) === 1);
  await p.getByTestId('new-order').click(); await closeDialog(p);
  await search(p, 'chai'); await inBasket(p, 'Chai');
  await review(p);
  await p.getByRole('button', { name: 'UPI (simulated)' }).click();
  await p.getByTestId('start-upi').click();
  await p.getByTestId('upi-to-cash').click();
  await p.getByRole('button', { name: 'Exact' }).click();
  await p.getByTestId('complete-cash').click();
  await p.getByTestId('sale-saved').waitFor();
  await p.getByTestId('new-order').click(); await closeDialog(p);
  await p.goto(APP + '#/orders');
  await p.locator('tbody tr', { hasText: 'Paid' }).first().click();
  await p.getByTestId('sim-late-upi').click();
  await sleep(400);
  check('late UPI after cash fallback: no second sale', (await count(p, 'sales')) === 2);
  await p.goto(APP + '#/close');
  check('late UPI flagged as a possible double payment', await visible(p.getByTestId('issue-possible_duplicate_collection')));
  await shot(p, '12-close-duplicate-flag');
  await ctx.close();
});

// 7 ─ Menu import validation, export safety, empty and storage-failure states.
await flow('7. Menu import rejects bad files without partial writes; exports are spreadsheet-safe; failure states', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await p.goto(APP + '#/menu');
  await p.getByTestId('tab-import').click();
  const up = (name, text) => p.getByTestId('csv-file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await up('bad-header.csv', 'dish_name,cost\nTea,10\n');
  await p.locator('.field', { hasText: 'name *' }).locator('select').selectOption('');
  check('missing required columns are reported', await visible(p.getByTestId('import-missing')));
  await up('bad-rows.csv', 'name,category,price\nTea,Drinks,10\nTea,Drinks,12\nToast,Snacks,12.345\nSoda,Drinks,free\n');
  check('bad prices and duplicates are reported and commit is disabled', (await visible(p.getByTestId('import-errors'))) && (await p.getByTestId('import-commit').isDisabled()));
  check('nothing was written (menu still 33 items)', (await count(p, 'menu')) === 33);
  await shot(p, '13-menu-import-errors');
  await up('good.csv', 'Item Name,Section,Rate,Station\nKokum Sharbat,Cold Drinks,80,drinks\n');
  await p.getByRole('button', { name: 'Add and update items' }).click();
  await p.getByTestId('import-ok').waitFor();
  await p.getByTestId('import-commit').click();
  await sleep(300);
  check('valid file imports atomically (34 items)', (await count(p, 'menu')) === 34);
  // Formula-looking discount reason must be escaped in exports
  await p.goto(APP + '#/register');
  await search(p, 'chai'); await inBasket(p, 'Chai');
  await p.getByRole('button', { name: 'Discount' }).click();
  await approve(p, '=HYPERLINK("http://x") test');
  await payCash(p, '30');
  await p.getByTestId('new-order').click(); await closeDialog(p);
  await p.goto(APP + '#/close');
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-tx').click()]);
  const tx = (await (await d.createReadStream()).toArray()).join('');
  check('formula-like text is escaped in the CSV', tx.includes(`'=HYPERLINK`) && !/,"?=HYPERLINK/.test(tx));
  await p.goto(APP + '#/orders');
  await p.getByTestId('orders-search').fill('zzz');
  check('orders empty state', await visible(p.getByText('No orders match.')));
  await ctx.close();
  const blocked = await newCtx({ fresh: false });
  await blocked.route('**/api/o/*/sync**', (r) => r.abort());
  const bp = await open(blocked);
  await bp.getByText("Can't reach the Counter server").waitFor({ timeout: 15000 });
  check('no server connection shows a clear message instead of a broken register', true);
  await shot(bp, '14-server-unreachable');
  await blocked.close();
});

// 8 ─ The redesigned register: layout at three sizes, touch targets, focus, held orders, print trouble, accessibility.
const AXE = createRequire(import.meta.url)('axe-core').source;
/** Runs axe-core (WCAG 2.0/2.1/2.2 A and AA rules) on the current page state and returns the violations. */
async function axe(page, label) {
  await settle(page);
  await page.mouse.move(1, 1);
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations
    .map((x) => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`));
  axeLog.push({ state: label, violations: v });
  return v;
}
const axeLog = [];
/** Lets open/close animations finish so measurements and contrast checks see the settled state. */
// Waits for transitions to end; endless ones (the pulsing "live" dot) never finish, so they are left out.
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
const inView = async (p, testid) => { const b = await p.getByTestId(testid).boundingBox(); const vp = p.viewportSize(); return !!b && b.y >= 0 && b.y + b.height <= vp.height && b.x >= 0 && b.x + b.width <= vp.width; };
const pageScrolls = (p) => p.evaluate(() => document.scrollingElement.scrollHeight > innerHeight + 1 || document.querySelector('main').scrollHeight > document.querySelector('main').clientHeight + 1);
const columns = (p) => p.evaluate(() => { const ts = [...document.querySelectorAll('#menu-grid .tile')]; const top = ts[0]?.getBoundingClientRect().top; return ts.filter((t) => Math.abs(t.getBoundingClientRect().top - top) < 2).length; });
await flow('8. Redesigned register: layout, targets, focus, held order, print trouble, accessibility', async () => {
  // Laptop
  const ctx = await newCtx();
  const p = await open(ctx);
  check('empty register has no accessibility violations (axe, WCAG 2.2 AA rules)', (await axe(p, 'open shift')).length === 0, axeLog.at(-1).violations.join(' ; '));
  await openShift(p);
  const ev = await axe(p, 'register, empty order');
  check('empty order: axe finds no violations', ev.length === 0, ev.join(' ; '));
  await ringFixture(p);
  check('laptop 1366×768: four product columns', (await columns(p)) === 4, `${await columns(p)} columns`);
  const bill = await p.locator('.bill').boundingBox();
  check('laptop: bill panel is 360–400 px wide', bill && bill.width >= 360 && bill.width <= 400, `${Math.round(bill?.width ?? 0)} px`);
  const tile = await p.getByTestId('tile-Chai').boundingBox();
  check('laptop: product tiles are 84–96 px tall', tile && tile.height >= 84 && tile.height <= 96, `${Math.round(tile?.height ?? 0)} px`);
  check('laptop: search, total and Review payment visible with no page scroll', !(await pageScrolls(p)) && (await inView(p, 'search')) && (await inView(p, 'basket-total')) && (await inView(p, 'review-payment')));
  const qb = await p.getByRole('button', { name: 'One more Chai' }).boundingBox();
  check('quantity buttons are at least 44×44 px', qb && qb.width >= 44 && qb.height >= 44, `${Math.round(qb?.width ?? 0)}×${Math.round(qb?.height ?? 0)}`);
  await p.mouse.move(1, 1); await sleep(250);
  // Cobalt #254AE4 or its pressed/hover shade #1B39BE counts as a filled cobalt button.
  const filled = await p.evaluate(() => [...document.querySelectorAll('.bill button, .bill a')].filter((el) => ['rgb(37, 74, 228)', 'rgb(27, 57, 190)'].includes(getComputedStyle(el).backgroundColor)).map((el) => el.dataset.testid || el.textContent.trim()));
  check('Review payment is the only filled cobalt button in the bill', filled.length === 1 && filled[0] === 'review-payment', filled.join(', '));
  check('laptop: every category fits, so there is no More control', (await p.getByTestId('cat-more').count()) === 0);
  check('adding an item is announced politely to assistive technology', /Added/.test(await p.getByTestId('announcer').textContent()));
  const pv = await axe(p, 'register, sample order');
  check('sample order on the register: axe finds no violations', pv.length === 0, pv.join(' ; '));
  // Drawer: right side on wide screens, Escape closes it and focus returns to the search box
  await p.getByTestId('search').fill('cc'); await p.getByTestId('search').press('Enter');
  await p.locator('dialog[open]').waitFor();
  await settle(p);
  const dr = await p.locator('dialog[open]').boundingBox();
  check('options drawer opens on the right edge with the size choice focused', dr && Math.abs(dr.x + dr.width - 1366) < 2 && dr.height > 700 && (await p.evaluate(() => document.activeElement?.getAttribute('role'))) === 'radio', `x ${Math.round(dr?.x ?? 0)}, w ${Math.round(dr?.width ?? 0)}`);
  const dv = await axe(p, 'options drawer');
  check('options drawer: axe finds no violations', dv.length === 0, dv.join(' ; '));
  await p.keyboard.press('Escape'); await closeDialog(p);
  await sleep(100);
  check('Escape closes the drawer, nothing is added, and focus returns to search', (await p.evaluate(() => document.activeElement?.id)) === 'menu-search' && (await p.getByTestId('basket-total').textContent()) === '₹430.50');
  await p.getByTestId('search').fill('');
  // Hold, then resume: the lines come back
  await p.getByRole('button', { name: 'Hold' }).click();
  await p.getByText('Add an item to start the order').waitFor();
  await p.getByTestId('held-orders').click();
  await p.locator('dialog[open]').getByRole('button', { name: 'Resume' }).click();
  await closeDialog(p);
  await p.getByTestId('line-Paneer Sandwich').getByText('“Cut in half”').waitFor();
  check('a held order resumes with its lines, options and note intact', (await p.getByTestId('basket-total').textContent()) === '₹430.50' && (await p.locator('[data-testid="line-Chai"] [data-testid="qty"]').textContent()) === '2');
  // Payment, receipt and print trouble
  await review(p);
  await p.getByTestId('cash-input').waitFor();
  check('payment opens with the cash field focused', (await p.evaluate(() => document.activeElement?.dataset.testid)) === 'cash-input');
  await p.getByTestId('cash-input').fill('500');
  const payv = await axe(p, 'payment, cash');
  check('payment dialog: axe finds no violations', payv.length === 0, payv.join(' ; '));
  await p.evaluate(() => { window.print = () => { throw new Error('No printer is connected.'); }; });
  await p.getByTestId('complete-cash').click();
  await p.getByTestId('sale-saved').waitFor();
  await p.getByTestId('print-receipt').click();
  await p.getByTestId('print-error').waitFor();
  check('a print failure says the sale is saved and printing needs attention', /Sale saved, but printing needs attention/.test(await p.getByTestId('print-error').textContent()) && (await count(p, 'sales')) === 1);
  const sv = await axe(p, 'sale saved');
  check('sale saved dialog: axe finds no violations', sv.length === 0, sv.join(' ; '));
  await p.getByTestId('new-order').click(); await closeDialog(p);
  // Long bill: lines scroll inside the bill, the total and Review payment stay put
  for (const q of ['chai', 'mc', 'fc', 'amer', 'ps', 'vgs', 'bmt', 'club', 'vp', 'samosa', 'fries', 'pb', 'poha', 'brownie']) { await search(p, q); await sleep(60); }
  await p.waitForFunction(() => document.querySelectorAll('.bill .bl').length === 14);
  const own = await p.evaluate(() => { const el = document.querySelector('.bill-lines'); return el.scrollHeight > el.clientHeight; });
  check('long bill (14 lines): lines scroll inside the bill, total and Review payment stay visible', own && !(await pageScrolls(p)) && (await inView(p, 'review-payment')) && (await inView(p, 'basket-total')));
  // Other screens
  const k = await open(ctx, '#/kitchen'); await k.getByTestId('kitchen').waitFor();
  const kv = await axe(k, 'kitchen'); check('kitchen screen: axe finds no violations', kv.length === 0, kv.join(' ; '));
  await k.goto(APP + '#/orders'); await k.locator('tbody tr').first().click(); await k.getByTestId('order-detail').waitFor();
  const ov = await axe(k, 'orders'); check('orders screen: axe finds no violations', ov.length === 0, ov.join(' ; '));
  await k.goto(APP + '#/close'); await k.getByTestId('counted').fill('2430.50');
  const cv = await axe(k, 'close shift'); check('close shift screen: axe finds no violations', cv.length === 0, cv.join(' ; '));
  await ctx.close();

  // Tablet landscape
  const tctx = await newCtx({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  const t = await open(tctx);
  await openShift(t);
  await ringFixture(t);
  const tb = await t.locator('.bill').boundingBox();
  check('tablet 1024×768: three product columns and a bill about 320 px wide', (await columns(t)) === 3 && tb && tb.width >= 300 && tb.width <= 340, `${await columns(t)} columns, bill ${Math.round(tb?.width ?? 0)} px`);
  check('tablet: search, quantity controls, total and Review payment reachable without page scroll', !(await pageScrolls(t)) && (await inView(t, 'search')) && (await inView(t, 'review-payment')) && (await t.getByRole('button', { name: 'One more Chai' }).isVisible()));
  await t.getByTestId('cat-more').focus();
  await t.keyboard.press('Enter');
  await t.waitForFunction(() => document.activeElement?.closest('#cat-more-list'));
  await t.keyboard.press('ArrowDown'); await t.keyboard.press('Enter');
  await sleep(150);
  const picked = await t.evaluate(() => document.activeElement?.textContent);
  check('tablet: hidden categories open from a labelled More control by keyboard and stay selected on screen', !!picked && (await t.locator(`.cats > .cat[aria-pressed="true"]`).textContent()) === picked, `picked ${picked}`);
  const tv = await axe(t, 'tablet register'); check('tablet register: axe finds no violations', tv.length === 0, tv.join(' ; '));
  await tctx.close();

  // Narrow portrait phone
  const nctx = await newCtx({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const n = await open(nctx);
  await openShift(n);
  await search(n, 'chai'); await n.getByTestId('view-order').getByText('1 item').waitFor();
  await search(n, 'ps'); await n.getByTestId('view-order').getByText('2 items').waitFor();
  check('narrow 390 px: no sideways scrolling', await n.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
  check('narrow: a persistent "View order · ₹…" button shows the total', /^View order · ₹231\.00/.test(await n.getByTestId('view-order').textContent()) && (await inView(n, 'view-order')));
  await n.getByTestId('view-order').click();
  await n.locator('dialog[open]').getByTestId('line-Paneer Sandwich').waitFor();
  const nsv = await axe(n, 'narrow order sheet'); check('narrow order sheet: axe finds no violations', nsv.length === 0, nsv.join(' ; '));
  await n.locator('dialog[open]').getByRole('button', { name: 'Close order view' }).click(); await closeDialog(n);
  await n.getByTestId('view-order').click();
  check('closing and reopening the order sheet keeps the draft', (await n.locator('dialog[open] .bl').count()) === 2);
  await n.keyboard.press('Escape'); await closeDialog(n);
  await search(n, 'cc'); await n.locator('dialog[open]').waitFor();
  await settle(n);
  const sheet = await n.locator('dialog[open]').boundingBox();
  check('narrow: item options open as a bottom sheet', sheet && Math.round(sheet.y + sheet.height) === 844 && Math.round(sheet.width) === 390, `y ${Math.round(sheet?.y ?? 0)}, h ${Math.round(sheet?.height ?? 0)}`);
  await nctx.close();

  // Browser zoom on a 1366×768 laptop: 150% ≈ 911×512, 200% ≈ 683×384 CSS pixels
  const z1 = await newCtx({ viewport: { width: 911, height: 512 } });
  const zp = await open(z1);
  await openShift(zp); await ringFixture(zp);
  check('150% zoom: total and Review payment still visible without scrolling', (await inView(zp, 'basket-total')) && (await inView(zp, 'review-payment')));
  await z1.close();
  const z2 = await newCtx({ viewport: { width: 683, height: 384 } });
  const zq = await open(z2);
  await openShift(zq);
  await search(zq, 'chai'); await zq.getByTestId('view-order').getByText('1 item').waitFor();
  const last = zq.locator('#menu-grid .tile').last();
  await last.scrollIntoViewIfNeeded();
  check('200% zoom: the page scrolls normally, nothing is cut off sideways, and View order stays reachable', (await zq.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)) && (await last.isVisible()) && (await inView(zq, 'view-order')));
  await z2.close();
  writeFileSync(`${EV}axe.json`, JSON.stringify(axeLog, null, 2));
});

await flow('9. Restaurant directory and owner panel: every restaurant listed, sections, filters in the URL, phones, accessibility', async () => {
  const ctx = await newCtx({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(URL_);
  await p.getByRole('heading', { level: 1 }).waitFor();
  const cards = p.locator('.outlet-card');
  check('home lists the five demo restaurants', (await cards.count()) === 5, `${await cards.count()} cards`);
  const hrefs = await p.locator('.outlet-card .oc-actions a.btn.primary').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check('each restaurant links to its own register', hrefs.length === 5 && hrefs.every((h) => /^\/r\/[a-z-]+#\/register$/.test(h ?? '')), hrefs.join(', '));
  const hv = await axe(p, 'home'); check('home: axe finds no violations', hv.length === 0, hv.join(' ; '));
  const missing = await p.goto(`${URL_}r/no-such-restaurant`);
  check('an unknown restaurant address answers 404', missing?.status() === 404, String(missing?.status()));

  await p.goto(`${URL_}admin`);
  await p.getByRole('heading', { level: 1, name: 'Overview' }).waitFor();
  const ov = await axe(p, 'admin overview'); check('owner panel overview: axe finds no violations', ov.length === 0, ov.join(' ; '));
  await p.getByRole('link', { name: 'Daily report' }).click();
  await p.getByRole('heading', { level: 1, name: 'Daily report' }).waitFor();
  await p.getByRole('button', { name: '7 days' }).click();
  await until(async () => new URL(p.url()).searchParams.get('range') === '7d');
  check('choosing a period puts it in the address, so the view can be shared', new URL(p.url()).searchParams.get('range') === '7d');
  await p.getByRole('combobox', { name: 'Restaurant' }).selectOption('udupi-tiffin');
  await until(async () => new URL(p.url()).searchParams.get('outlet') === 'udupi-tiffin');
  await p.getByText('Udupi Tiffin Room · Last 7 days').waitFor();
  check('choosing a restaurant narrows the panel to it', true);
  for (const section of ['restaurants', 'daily', 'live', 'items', 'cash']) {
    await p.goto(`${URL_}admin?range=7d#${section}`);
    await p.locator('.adm-main .acard').first().waitFor();
    const v = await axe(p, `admin ${section}`); check(`owner panel ${section}: axe finds no violations`, v.length === 0, v.join(' ; '));
  }
  await ctx.close();

  const phone = await newCtx({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const q = await phone.newPage();
  for (const path of ['', 'admin', 'admin?range=7d#daily', 'admin?range=7d#cash']) {
    await q.goto(URL_ + path);
    await q.locator('h1').first().waitFor();
    const wide = await q.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
    check(`phone 360 px: /${path} never scrolls sideways`, wide <= 0, `${wide}px too wide`);
  }
  await q.goto(`${URL_}admin`);
  await q.getByRole('combobox', { name: 'Section' }).selectOption('cash');
  await q.getByRole('heading', { level: 1, name: 'Cash & exceptions' }).waitFor();
  check('phone: sections are chosen from a list, not a sideways menu', true);
  await phone.close();
});

await browser.close();
server?.kill();
const passed = results.filter((r) => r.ok).length;
writeFileSync(new URL('../docs/evidence/results.json', import.meta.url), JSON.stringify({ ranAt: new Date().toISOString(), browser: `Chromium (Playwright ${createRequire(import.meta.url)('playwright/package.json').version})`, passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
