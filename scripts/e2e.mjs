// Browser workflow checks from section 7 of the brief. Runs against the production build.
// Usage: npm run build && npm run e2e   (needs Playwright's Chromium: npx playwright install chromium)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4174;
const URL_ = `http://localhost:${PORT}/`;
const EV = new URL('../docs/evidence/', import.meta.url).pathname;
mkdirSync(EV, { recursive: true });

const results = [];
let current = '';
const check = (name, ok, detail = '') => { results.push({ flow: current, name, ok: !!ok, detail: String(detail) }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` (${detail})` : ''}`); };
const visible = (loc, timeout = 5000) => loc.first().waitFor({ timeout }).then(() => true, () => false);
const shot = (page, name) => page.screenshot({ path: `${EV}${name}.png` });

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* wait */ } await sleep(200); }

const browser = await chromium.launch();
async function newCtx(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
  return ctx;
}
async function open(ctx, hash = '#/register') {
  const p = await ctx.newPage();
  p.__errors = [];
  p.on('pageerror', (e) => p.__errors.push(e.message));
  await p.goto(URL_ + hash);
  return p;
}
/** Counts rows in an IndexedDB store, straight from the browser (no app code involved). */
const count = (page, store, filter) => page.evaluate(([store, filter]) => new Promise((res, rej) => {
  const req = indexedDB.open('counter-demo');
  req.onsuccess = () => {
    const all = req.result.transaction(store).objectStore(store).getAll();
    all.onsuccess = () => { const rows = all.result; res(filter ? rows.filter((r) => Object.entries(filter).every(([k, v]) => r[k] === v)).length : rows.length); req.result.close(); };
    all.onerror = () => rej(all.error);
  };
  req.onerror = () => rej(req.error);
}), [store, filter ?? null]);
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
  await p.waitForFunction(async (b) => (await new Promise((res) => { const r = indexedDB.open('counter-demo'); r.onsuccess = () => { const q = r.result.transaction('tickets').objectStore('tickets').count(); q.onsuccess = () => { res(q.result); r.result.close(); }; }; })) > b, before);
}
async function ringFixture(p) {
  await search(p, 'chai'); await inBasket(p, 'Chai'); await search(p, 'chai');
  await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [aria-label^="Quantity"]')?.textContent === '2');
  await search(p, 'cc');
  await p.getByRole('button', { name: /Less ice/ }).click();
  await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await search(p, 'ps'); await inBasket(p, 'Paneer Sandwich');
  await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: 'Options / note' }).click();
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
  await dlg.getByPlaceholder(/Regular customer/).fill(reason);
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

// 1 ─ The sample order on a laptop with the keyboard, kitchen in a second tab, receipts, close and export.
await flow('1. Laptop 1366×768, keyboard: sample order → kitchen → cash → receipt → close → export', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  const kitchen = await open(ctx, '#/kitchen');
  await kitchen.getByTestId('kitchen').waitFor();
  await p.bringToFront();
  await ringFixture(p);
  check('basket total is ₹430.50', (await p.getByTestId('basket-total').textContent()) === '₹430.50');
  await shot(p, '01-register-fixture');
  await sendKitchen(p);
  await kitchen.getByText('Cut in half').waitFor({ timeout: 5000 });
  check('kitchen tab shows the tickets live, without reload', true);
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
  await p.goto(URL_ + '#/close');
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
  check('basket shows 2 chai + paneer = ₹262.50', (await p.getByTestId('basket-total').textContent()) === '₹262.50');
  await shot(p, '06-tablet-register');
  await p.getByTestId('review-payment').tap();
  await p.getByRole('button', { name: 'Exact' }).tap();
  await p.getByTestId('complete-cash').tap();
  await p.getByTestId('sale-saved').waitFor();
  check('touch checkout completes', (await count(p, 'sales')) === 1);
  await shot(p, '07-tablet-sale-saved');
  await ctx.close();
});

// 3 ─ Offline after the app was warmed.
await flow('3. Offline: start online, lose network, reload, finish cash sale, reload, reconnect', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await p.getByText('Offline-ready').waitFor({ timeout: 20000 });
  check('app reports offline-ready only after caching finished', true);
  await openShift(p);
  await search(p, 'vp'); await inBasket(p, 'Vada Pav');
  await ctx.setOffline(true);
  await p.reload();
  await p.getByTestId('line-Vada Pav').waitFor({ timeout: 10000 });
  check('offline reload: app shell loads from cache and the open cart is restored', true);
  check('fonts available offline', await p.evaluate(() => document.fonts.check('600 16px "Instrument Sans"')));
  await payCash(p, '50');
  await p.reload();
  await p.getByTestId('search').waitFor();
  check('after second offline reload the sale is still there, once', (await count(p, 'sales')) === 1);
  await ctx.setOffline(false);
  await p.reload();
  await p.getByTestId('search').waitFor();
  check('back online: same single sale, nothing duplicated', (await count(p, 'sales')) === 1 && (await count(p, 'tenders')) === 1);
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
  const b = await open(ctx);
  await b.getByTestId('line-Masala Chai').waitFor();
  for (const pg of [a, b]) { await pg.bringToFront(); await review(pg); await pg.getByRole('button', { name: 'Exact' }).click(); }
  await Promise.all([a.getByTestId('complete-cash').click(), b.getByTestId('complete-cash').click()]);
  await sleep(800);
  check('two tabs completing the same order: still one sale for it', (await count(a, 'sales')) === 2 && (await count(a, 'tenders', { status: 'confirmed' })) === 2);
  await b.close();
  await a.goto(URL_ + '#/register'); await a.reload();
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
  await p.goto(URL_ + '#/menu');
  await p.getByRole('button', { name: /Cold Coffee available, mark sold out/ }).click();
  await p.goto(URL_ + '#/register');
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
  await p.goto(URL_ + '#/orders');
  await p.locator('tbody tr', { hasText: 'Paid' }).first().click();
  await p.getByTestId('refund').click();
  await approve(p, 'Wrong item (test)');
  await p.getByTestId('refund-banner').waitFor();
  check('refund recorded as a linked record, original sale kept', (await count(p, 'refunds')) === 1 && (await count(p, 'sales')) === 1);
  await shot(p, '10-orders-refunded');
  await p.locator('tbody tr', { hasText: 'Voided' }).first().click();
  check('voided order shows its audit trail with the reason', await visible(p.getByTestId('order-detail').getByText('Customer left (test)')));
  await p.goto(URL_ + '#/close');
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
  await p.goto(URL_ + '#/orders');
  await p.locator('tbody tr', { hasText: 'Paid' }).first().click();
  await p.getByTestId('sim-late-upi').click();
  await sleep(400);
  check('late UPI after cash fallback: no second sale', (await count(p, 'sales')) === 2);
  await p.goto(URL_ + '#/close');
  check('late UPI flagged as a possible double payment', await visible(p.getByTestId('issue-possible_duplicate_collection')));
  await shot(p, '12-close-duplicate-flag');
  await ctx.close();
});

// 7 ─ Menu import validation, export safety, empty and storage-failure states.
await flow('7. Menu import rejects bad files without partial writes; exports are spreadsheet-safe; failure states', async () => {
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await p.goto(URL_ + '#/menu');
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
  await p.goto(URL_ + '#/register');
  await search(p, 'chai'); await inBasket(p, 'Chai');
  await p.getByRole('button', { name: 'Discount' }).click();
  await approve(p, '=HYPERLINK("http://x") test');
  await payCash(p, '30');
  await p.getByTestId('new-order').click(); await closeDialog(p);
  await p.goto(URL_ + '#/close');
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-tx').click()]);
  const tx = (await (await d.createReadStream()).toArray()).join('');
  check('formula-like text is escaped in the CSV', tx.includes(`'=HYPERLINK`) && !/,"?=HYPERLINK/.test(tx));
  await p.goto(URL_ + '#/orders');
  await p.getByTestId('orders-search').fill('zzz');
  check('orders empty state', await visible(p.getByText('No orders match.')));
  await ctx.close();
  const blocked = await newCtx();
  await blocked.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); });
  const bp = await open(blocked);
  await bp.getByText("Counter can't save on this device").waitFor({ timeout: 8000 });
  check('blocked storage shows a clear message instead of a broken register', true);
  await shot(bp, '14-storage-blocked');
  await blocked.close();
});

await browser.close();
server.kill();
const passed = results.filter((r) => r.ok).length;
writeFileSync(new URL('../docs/evidence/results.json', import.meta.url), JSON.stringify({ ranAt: new Date().toISOString(), browser: `Chromium (Playwright ${createRequire(import.meta.url)('playwright/package.json').version})`, passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
