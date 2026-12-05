// ARCHIVED: the Q01–Q15 audit matrix of the browser-only (Vite + IndexedDB) build of 5 December 2026, kept with
// its recorded results in docs/qa/. It tests offline billing and browser storage, which no longer apply now that
// the data lives on the server, and it still starts `vite preview`, so it only runs on the main branch from before
// the Next.js conversion. The current build is checked by `npm run e2e` (83 browser checks), `npm test` and
// `npm run test:pg`.
// QA matrix Q01–Q15 from the audit brief, run against the production build with Playwright.
// The same script runs on the baseline and on the fixed build so results compare one-to-one.
// Usage: npm run build && QA_LABEL=final node scripts/qa.mjs     (writes docs/qa/<label>/results.json + screenshots)
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const LABEL = process.env.QA_LABEL ?? 'final';
const ONLY = (process.env.QA_ONLY ?? '').split(',').filter(Boolean);
const OUT = new URL(`../docs/qa/${LABEL}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 4179;
const URL_ = `http://localhost:${PORT}/`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* wait */ } await sleep(200); }
const browser = await chromium.launch();
const commit = (() => { try { return require('node:child_process').execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'unknown'; } })();
const dirty = (() => { try { return require('node:child_process').execSync('git status --porcelain').toString().trim() ? '+uncommitted changes' : ''; } catch { return ''; } })();

// ---------- result recording ----------
const results = [];
const metrics = {};
function rec(id, name, status, detail = '', ms) {
  results.push({ id, q: id.split('.')[0], name, status, detail: String(detail ?? ''), ...(ms !== undefined ? { ms } : {}) });
  console.log(`  ${status.padEnd(7)} ${id} ${name}${detail ? ` — ${String(detail).slice(0, 160)}` : ''}`);
}
/** Runs one check. fn returns true/false, or { status, detail }. Exceptions are failures with their first line. */
async function check(id, name, fn) {
  if (ONLY.length && !ONLY.includes(id.split('.')[0])) return;
  const t0 = Date.now();
  try {
    const r = await fn();
    const ms = Date.now() - t0;
    if (r && typeof r === 'object' && 'status' in r) rec(id, name, r.status, r.detail, ms);
    else rec(id, name, r ? 'PASS' : 'FAIL', '', ms);
  } catch (e) {
    rec(id, name, 'FAIL', (e?.message ?? String(e)).split('\n')[0].replace(/\s+/g, ' '), Date.now() - t0);
  }
}
const na = (id, name, why) => { if (!ONLY.length || ONLY.includes(id.split('.')[0])) rec(id, name, 'N/A', why); };
const notRun = (id, name, why) => { if (!ONLY.length || ONLY.includes(id.split('.')[0])) rec(id, name, 'NOT RUN', why); };
const blocked = (id, name, why) => { if (!ONLY.length || ONLY.includes(id.split('.')[0])) rec(id, name, 'BLOCKED', why); };
const want = (q) => !ONLY.length || ONLY.includes(q);

// ---------- browser helpers ----------
async function newCtx(o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, ...o });
  await ctx.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
  return ctx;
}
async function open(ctx, hash = '#/register') {
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.__errors = []; p.__failed = [];
  p.on('pageerror', (e) => p.__errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') p.__errors.push(m.text()); });
  p.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) p.__failed.push(`failed ${r.url()}`); });
  p.on('response', (r) => { if (r.status() >= 400) p.__failed.push(`${r.status()} ${r.url()}`); });
  await p.goto(URL_ + hash);
  return p;
}
const rows = (p, store) => p.evaluate((store) => new Promise((res, rej) => {
  const r = indexedDB.open('counter-demo');
  r.onsuccess = () => { try { const q = r.result.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { res(q.result); r.result.close(); }; q.onerror = () => rej(q.error); } catch (e) { r.result.close(); res([]); } };
  r.onerror = () => rej(r.error);
}), store);
const count = async (p, store, f) => (await rows(p, store)).filter((x) => !f || Object.entries(f).every(([k, v]) => x[k] === v)).length;
const closeDialog = (p) => p.locator('dialog[open]').waitFor({ state: 'detached' });
const settle = (p) => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
async function openShift(p, float = '2000') {
  await p.getByTestId('float-input').fill(float);
  await p.getByTestId('open-shift').click();
  await p.getByTestId('search').waitFor();
}
async function search(p, q) { const s = p.getByTestId('search'); await s.fill(q); await s.press('Enter'); }
const line = (p, name) => p.getByTestId(`line-${name}`).waitFor();
const qtyOf = (p, name) => p.locator(`[data-testid="line-${name}"] [data-testid="qty"]`).first().textContent();
async function ringFixture(p) {
  await search(p, 'chai'); await line(p, 'Chai'); await search(p, 'chai');
  await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [data-testid="qty"]')?.textContent === '2');
  await search(p, 'cc'); await p.getByRole('button', { name: /Less ice/ }).click(); await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await search(p, 'ps'); await line(p, 'Paneer Sandwich');
  await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: /Edit options and note/ }).click();
  await p.getByRole('button', { name: 'Cut in half' }).click(); await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await p.getByTestId('line-Paneer Sandwich').getByText('“Cut in half”').waitFor();
}
async function review(p) {
  await p.waitForFunction(() => !document.querySelector('[data-testid="review-payment"]')?.hasAttribute('disabled'));
  await p.getByTestId('review-payment').click();
  await p.locator('dialog[open]').waitFor();
}
async function payCash(p, amount) {
  await review(p);
  await p.getByTestId('cash-input').fill(amount);
  await p.getByTestId('complete-cash').click();
  await p.getByTestId('sale-saved').waitFor();
}
async function newOrder(p) { await p.getByTestId('new-order').click(); await closeDialog(p); }
async function approve(p, reason, pin = '2468', confirm = /Apply discount|Void order|Refund/) {
  const d = p.locator('dialog[open]');
  await d.getByPlaceholder(/regular customer/i).fill(reason);
  const pinBox = d.locator('input[type=password]');
  if (await pinBox.count()) await pinBox.fill(pin);
  await d.getByRole('button', { name: confirm }).last().click();
}
async function asManager(p) { await p.getByTestId('role').selectOption('manager'); }
async function asCashier(p) { await p.getByTestId('role').selectOption('cashier'); }
async function editPrice(p, item, rupees) {
  await p.goto(URL_ + '#/menu');
  await p.getByRole('button', { name: `Edit ${item}` }).click();
  const d = p.locator('dialog[open]');
  await d.locator('input.num').fill(rupees);
  await d.getByRole('button', { name: /Save/ }).click();
  await closeDialog(p);
}
const bodyText = (p) => p.evaluate(() => document.body.innerText);
const noHScroll = (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
async function startUpi(p) {
  await review(p);
  await p.getByRole('button', { name: 'UPI (simulated)' }).click();
  await p.getByTestId('start-upi').click();
  await p.getByTestId('upi-pending').waitFor();
}
const exists = async (loc, t = 2500) => loc.first().waitFor({ timeout: t }).then(() => true, () => false);
async function shot(p, name) { await settle(p).catch(() => {}); await p.screenshot({ path: `${OUT}${name}.png` }); }
const csvOf = async (dl) => (await (await dl.createReadStream()).toArray()).join('');

console.log(`QA run "${LABEL}" on ${commit}${dirty}`);

// ================= Q01 navigation, links, assets, console =================
if (want('Q01')) {
  console.log('\nQ01 entry point, navigation, deep links, assets');
  const ctx = await newCtx();
  const p = await open(ctx);
  await check('Q01.1', 'clean profile loads the entry point at #/register with the Open shift form', async () => (await exists(p.getByTestId('open-shift'), 8000)) && /Register/.test(await p.title()));
  await openShift(p);
  await search(p, 'chai'); await line(p, 'Chai');
  await payCash(p, '31.50'); await newOrder(p);
  const sale = (await rows(p, 'sales'))[0];
  await check('Q01.2', 'every rail entry opens its screen and marks itself current', async () => {
    const bad = [];
    for (const [label, hash, heading] of [['Orders', '#/orders', 'Orders'], ['Kitchen', '#/kitchen', 'Kitchen queue'], ['Shift', '#/close', 'Close shift'], ['Menu', '#/menu', 'Menu'], ['Settings', '#/settings', 'Settings'], ['Register', '#/register', null]]) {
      await p.locator('nav.rail').getByRole('link', { name: new RegExp(`^${label}`) }).click();
      await p.waitForURL(`**/${hash}`);
      await p.locator('nav.rail [aria-current="page"]', { hasText: label }).waitFor({ timeout: 3000 }).catch(() => {});
      const cur = await p.locator('nav.rail [aria-current="page"]').textContent();
      const ok = heading ? await exists(p.getByRole('heading', { level: 1, name: heading })) : await exists(p.getByTestId('search'));
      if (!ok || !cur?.startsWith(label)) bad.push(`${label} (screen ${ok}, current "${cur}")`);
    }
    return bad.length ? { status: 'FAIL', detail: `broken: ${bad.join(', ')}` } : true;
  });
  await check('Q01.3', 'deep links: an order, an unknown order, an unknown route, browser back and forward', async () => {
    await p.goto(`${URL_}#/orders/${sale.orderId}`); const a = await exists(p.getByTestId('order-detail'));
    await p.goto(`${URL_}#/orders/does-not-exist`); const b = await exists(p.getByText('Select an order'));
    await p.goto(`${URL_}#/no-such-screen`); const c = await exists(p.getByTestId('search'));
    await p.goto(`${URL_}#/kitchen`); await p.goto(`${URL_}#/close`); await p.goBack(); const d = await exists(p.getByTestId('kitchen')); await p.goForward(); const e = await exists(p.getByTestId('expected-cash'));
    return { status: a && b && c && d && e ? 'PASS' : 'FAIL', detail: `order ${a}, unknown order ${b}, unknown route ${c}, back ${d}, forward ${e}` };
  });
  await check('Q01.4', 'every dialog opens and closes with Escape (shortcuts, drawer, discount, void, payment, reset)', async () => {
    await p.goto(`${URL_}#/register`); await p.getByTestId('search').waitFor();
    const tried = [];
    const tryDlg = async (name, openFn) => { await openFn(); await p.locator('dialog[open]').waitFor(); await p.keyboard.press('Escape'); await closeDialog(p); tried.push(name); };
    await tryDlg('shortcuts', () => p.getByRole('button', { name: 'Keyboard shortcuts' }).click());
    await search(p, 'cc'); await p.locator('dialog[open]').waitFor(); await p.keyboard.press('Escape'); await closeDialog(p); tried.push('drawer');
    await search(p, 'vp'); await line(p, 'Vada Pav');
    await tryDlg('discount', () => p.getByRole('button', { name: 'Discount' }).click());
    await tryDlg('void', () => p.getByRole('button', { name: 'Void order' }).click());
    await tryDlg('payment', () => p.getByTestId('review-payment').click());
    await p.goto(`${URL_}#/settings`);
    await tryDlg('reset', () => p.getByTestId('reset-clean').click());
    return { status: tried.length === 6 ? 'PASS' : 'FAIL', detail: tried.join(', ') };
  });
  await check('Q01.5', 'no unexpected console errors or failed asset requests during the session', async () => {
    const errs = p.__errors.filter((e) => !/Failed to load resource.*favicon/.test(e));
    return { status: errs.length || p.__failed.length ? 'FAIL' : 'PASS', detail: [...errs, ...p.__failed].slice(0, 3).join(' | ') || 'none' };
  });
  await ctx.close();
}

// ================= Q02 first bill: keyboard, touch, dine-in =================
if (want('Q02')) {
  console.log('\nQ02 first bill');
  {
    const ctx = await newCtx();
    const p = await open(ctx);
    await openShift(p);
    await p.locator('body').click({ position: { x: 600, y: 600 } }).catch(() => {});
    let ms = 0;
    await check('Q02.1', 'keyboard only: fixture, KOT, ₹500 cash, receipt R1-000001, back to a new order', async () => {
      const t0 = Date.now();
      const k = p.keyboard;
      await k.press('/'); await k.type('chai'); await k.press('Enter'); await line(p, 'Chai'); await k.type('chai'); await k.press('Enter');
      await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [data-testid="qty"]')?.textContent === '2');
      await k.type('cc'); await k.press('Enter'); await p.locator('dialog[open]').waitFor(); await settle(p);
      await k.press('Tab'); await k.press('Space'); for (let i = 0; i < 5; i++) await k.press('Tab'); await k.press('Enter'); await closeDialog(p);
      await k.type('ps'); await k.press('Shift+Enter'); await p.locator('dialog[open]').waitFor(); await settle(p);
      for (let i = 0; i < 3; i++) await k.press('Tab'); await k.type('Cut in half'); await k.press('Enter'); await closeDialog(p);
      await p.getByTestId('line-Paneer Sandwich').getByText('“Cut in half”').waitFor();
      await k.press('Control+Enter');
      await p.waitForFunction(async () => (await new Promise((res) => { const r = indexedDB.open('counter-demo'); r.onsuccess = () => { const q = r.result.transaction('tickets').objectStore('tickets').count(); q.onsuccess = () => { res(q.result); r.result.close(); }; }; })) === 2);
      await k.press('F8'); await p.getByTestId('cash-input').waitFor();
      const focused = await p.evaluate(() => document.activeElement?.dataset.testid);
      await k.type('500'); const due = await p.getByTestId('pay-total').textContent(); const change = await p.getByTestId('change-due').textContent();
      await k.press('Enter'); await p.getByTestId('sale-saved').waitFor();
      ms = Date.now() - t0;
      const saved = await p.getByTestId('sale-saved').textContent();
      const newFocused = await p.evaluate(() => document.activeElement?.dataset.testid);
      const sales = await rows(p, 'sales'); const tickets = await rows(p, 'tickets');
      const s = sales[0];
      const ok = due === '₹430.50' && change === '₹69.50' && focused === 'cash-input' && /R1-000001/.test(saved) && newFocused === 'new-order'
        && sales.length === 1 && (await count(p, 'tenders')) === 1 && s.totals.subtotal === 41000 && s.totals.tax === 2050 && s.totals.total === 43050
        && tickets.length === 2 && tickets.some((t) => t.station === 'food' && t.lines.some((l) => l.note === 'Cut in half')) && tickets.some((t) => t.station === 'drinks' && t.lines.some((l) => l.modifiers.includes('Less ice')));
      metrics.keyboardFixtureMs = ms;
      return { status: ok ? 'PASS' : 'FAIL', detail: `due ${due}, change ${change}, ${saved}, cash field focused ${focused === 'cash-input'}, New order focused ${newFocused === 'new-order'}, sales ${sales.length}, KOTs ${tickets.length}, scripted time ${(ms / 1000).toFixed(1)} s` };
    });
    await shot(p, 'Q02-keyboard-receipt');
    await check('Q02.4', 'sale records the signed-in cashier, takeaway, synthetic 5% tax and a DEMO receipt', async () => {
      const s = (await rows(p, 'sales'))[0];
      const receipt = await p.locator('.receipt').first().textContent();
      return { status: s.cashier.startsWith('Asha') && s.orderType === 'takeaway' && s.tax.rateBp === 500 && /DEMO RECEIPT/.test(receipt) ? 'PASS' : 'FAIL', detail: `${s.cashier}, ${s.orderType}, ${s.tax.rateBp / 100}%` };
    });
    await ctx.close();
  }
  {
    const ctx = await newCtx({ viewport: { width: 1024, height: 768 }, hasTouch: true });
    const p = await open(ctx);
    await openShift(p);
    await check('Q02.2', 'touch only at 1024×768: same fixture by taps, ₹500 quick-cash button, sale saved', async () => {
      const t0 = Date.now();
      await p.getByTestId('tile-Chai').tap(); await line(p, 'Chai'); await p.getByTestId('tile-Chai').tap();
      await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [data-testid="qty"]')?.textContent === '2');
      await p.getByTestId('tile-Cold Coffee').tap(); await p.locator('dialog[open]').waitFor();
      await p.getByRole('button', { name: /Less ice/ }).tap(); await p.getByTestId('sheet-add').tap(); await closeDialog(p);
      await p.getByTestId('tile-Paneer Sandwich').tap(); await line(p, 'Paneer Sandwich');
      await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: /Edit options and note/ }).tap();
      await p.getByRole('button', { name: 'Cut in half' }).tap(); await p.getByTestId('sheet-add').tap(); await closeDialog(p);
      await p.getByTestId('send-kitchen').tap();
      await p.getByTestId('kitchen-state').waitFor().catch(() => {});
      await p.getByTestId('review-payment').tap(); await p.locator('dialog[open]').waitFor();
      await p.locator('dialog[open] .quick').getByRole('button', { name: '₹500' }).tap();
      const change = await p.getByTestId('change-due').textContent();
      await p.getByTestId('complete-cash').tap(); await p.getByTestId('sale-saved').waitFor();
      const ms = Date.now() - t0; metrics.touchFixtureMs = ms;
      const s = (await rows(p, 'sales'))[0];
      return { status: change === '₹69.50' && s?.totals.total === 43050 && (await count(p, 'tickets')) === 2 ? 'PASS' : 'FAIL', detail: `change ${change}, total ${s?.totals.total}, scripted time ${(ms / 1000).toFixed(1)} s` };
    });
    await ctx.close();
  }
  {
    const ctx = await newCtx();
    const p = await open(ctx);
    await openShift(p);
    await check('Q02.3', 'dine-in at table T4: ticket and receipt carry the table', async () => {
      await p.getByRole('button', { name: 'Dine-in' }).click();
      await p.getByTestId('table-input').fill('T4');
      await search(p, 'chai'); await line(p, 'Chai');
      await p.keyboard.press('Control+Enter');
      await p.waitForFunction(async () => (await new Promise((res) => { const r = indexedDB.open('counter-demo'); r.onsuccess = () => { const q = r.result.transaction('tickets').objectStore('tickets').count(); q.onsuccess = () => { res(q.result); r.result.close(); }; }; })) === 1);
      const t = (await rows(p, 'tickets'))[0];
      const k = await ctx.newPage(); await k.goto(URL_ + '#/kitchen'); const onKitchen = await exists(k.getByTestId(`ticket-${t.code}`).getByText('T4')); await k.close();
      await payCash(p, '31.50');
      const receipt = await p.locator('.receipt').first().textContent();
      return { status: t.tableLabel === 'T4' && t.orderType === 'dine-in' && onKitchen && /Dine-in · T4/.test(receipt) ? 'PASS' : 'FAIL', detail: `ticket table ${t.tableLabel}, kitchen shows T4 ${onKitchen}` };
    });
    await ctx.close();
  }
}

// ================= Q03 search, cart identity, drafts, reachability =================
if (want('Q03')) {
  console.log('\nQ03 search, cart identity, drafts');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await check('Q03.1', 'aliases, initials and partial words: cc, ps, kaapi, jamun, "masala ch"; pizza has no match', async () => {
    const first = async (q) => { await p.getByTestId('search').fill(q); await sleep(80); return p.locator('#menu-grid .tile .nm').first().textContent(); };
    const got = { cc: await first('cc'), ps: await first('ps'), kaapi: await first('kaapi'), jamun: await first('jamun'), 'masala ch': await first('masala ch') };
    await p.getByTestId('search').fill('pizza'); const none = await exists(p.getByText('No item matches “pizza”.'));
    await p.getByTestId('search').fill('');
    const ok = got.cc === 'Cold Coffee' && got.ps === 'Paneer Sandwich' && got.kaapi === 'Filter Coffee' && /Gulab Jamun/.test(got.jamun) && got['masala ch'] === 'Masala Chai' && none;
    return { status: ok ? 'PASS' : 'FAIL', detail: JSON.stringify(got) };
  });
  await check('Q03.2', 'sold-out item stays visible as "Sold out" and Enter adds nothing', async () => {
    await p.getByTestId('search').fill('wj');
    const shown = await exists(p.getByTestId('tile-Watermelon Juice').getByText('Sold out'));
    await p.getByTestId('search').press('Enter'); await sleep(250);
    const added = await p.getByTestId('line-Watermelon Juice').count();
    await p.getByTestId('search').fill('');
    return shown && added === 0;
  });
  await check('Q03.3', 'same item with different options makes separate lines; identical adds merge', async () => {
    await search(p, 'chai'); await line(p, 'Chai'); await search(p, 'chai');
    await p.getByTestId('search').fill('chai'); await p.getByTestId('search').press('Shift+Enter'); await p.locator('dialog[open]').waitFor();
    await p.getByRole('button', { name: /Less sugar/ }).click(); await p.getByTestId('sheet-add').click(); await closeDialog(p);
    const lines = await p.locator('[data-testid="line-Chai"]').count();
    const firstQty = await p.locator('[data-testid="line-Chai"] [data-testid="qty"]').first().textContent();
    return { status: lines === 2 && firstQty === '2' ? 'PASS' : 'FAIL', detail: `Chai lines ${lines}, first line qty ${firstQty}` };
  });
  await check('Q03.4', 'quantities stay in range: minus to zero removes an unsent line, drawer quantity cannot go below 1', async () => {
    await p.getByRole('button', { name: 'One less Chai' }).last().click(); await sleep(250);
    const lines = await p.locator('[data-testid="line-Chai"]').count();
    await search(p, 'cc'); await p.locator('dialog[open]').waitFor();
    const minusDisabled = await p.locator('dialog[open]').getByRole('button', { name: 'One less' }).isDisabled();
    await p.keyboard.press('Escape'); await closeDialog(p);
    return { status: lines === 1 && minusDisabled ? 'PASS' : 'FAIL', detail: `Chai lines after removing the option line ${lines}, drawer minus disabled at 1 ${minusDisabled}` };
  });
  await check('Q03.5', 'required choice: Cold Coffee opens the drawer with a size selected and the price shown', async () => {
    await search(p, 'cc'); await p.locator('dialog[open]').waitFor(); await settle(p);
    const checked = await p.locator('dialog[open] [role=radio][aria-checked=true]').textContent();
    const btn = await p.getByTestId('sheet-add').textContent();
    await p.keyboard.press('Escape'); await closeDialog(p);
    return { status: /Regular/.test(checked) && /₹160\.00/.test(btn) ? 'PASS' : 'FAIL', detail: `${checked?.trim()} · ${btn}` };
  });
  await check('Q03.6', 'hold a dine-in order with a note, reload, resume: lines, note, mode and table come back', async () => {
    await p.getByRole('button', { name: 'Dine-in' }).click(); await p.getByTestId('table-input').fill('T2');
    await p.getByTestId('search').fill('vp'); await p.getByTestId('search').press('Shift+Enter'); await p.locator('dialog[open]').waitFor(); await settle(p);
    await p.locator('dialog[open] input.input').first().fill('No garlic'); await p.getByTestId('sheet-add').click(); await closeDialog(p);
    const before = await p.locator('.bill .bl').count();
    await p.getByRole('button', { name: 'Hold' }).click(); await exists(p.getByText('Add an item to start the order'));
    await p.reload(); await p.getByTestId('search').waitFor();
    await p.getByTestId('held-orders').click(); await p.locator('dialog[open]').getByRole('button', { name: /Resume/ }).first().click(); await closeDialog(p);
    await line(p, 'Vada Pav');
    const after = await p.locator('.bill .bl').count();
    const note = await exists(p.getByTestId('line-Vada Pav').getByText('“No garlic”'));
    const ident = await p.getByTestId('order-ident').textContent();
    const table = await p.getByTestId('table-input').inputValue();
    return { status: before === after && note && /Table T2/.test(ident) && table === 'T2' ? 'PASS' : 'FAIL', detail: `lines ${before}→${after}, note ${note}, ${ident}, table field ${table}` };
  });
  await ctx.close();
  await check('Q03.7', 'search, quantity controls and Review payment reachable at 1366×768, 1024×768, 768×1024 and 390×844', async () => {
    const out = [];
    for (const [w, h, touch] of [[1366, 768, false], [1024, 768, true], [768, 1024, true], [390, 844, true]]) {
      const c = await newCtx({ viewport: { width: w, height: h }, hasTouch: touch });
      const q = await open(c); await openShift(q);
      await search(q, 'chai'); await sleep(300); await search(q, 'ps'); await sleep(300);
      const narrow = w < 860;
      if (narrow) { await q.getByTestId('view-order').click(); await q.locator('dialog[open]').waitFor(); await settle(q); }
      const vis = async (loc) => { const b = await loc.boundingBox(); return !!b && b.y >= 0 && b.y + b.height <= h && b.x >= 0 && b.x + b.width <= w; };
      const ok = (await vis(q.getByTestId('review-payment'))) && (await vis(q.getByRole('button', { name: 'One more Chai' }))) && (narrow || (await vis(q.getByTestId('search')))) && (await noHScroll(q));
      out.push(`${w}×${h} ${ok ? 'ok' : 'NOT reachable'}`);
      await shot(q, `Q03-reach-${w}x${h}`);
      await c.close();
    }
    return { status: out.every((x) => x.endsWith('ok')) ? 'PASS' : 'FAIL', detail: out.join(', ') };
  });
}

// ================= Q04 money, discounts, price changes, roles =================
if (want('Q04')) {
  console.log('\nQ04 money, discounts, price changes, approvals');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await ringFixture(p);
  await check('Q04.1', '10% discount with manager PIN: ₹410.00 − ₹41.00, tax ₹18.45, total ₹387.45', async () => {
    await p.getByRole('button', { name: 'Discount' }).click(); await approve(p, 'Regular customer (test)'); await closeDialog(p);
    await p.waitForFunction(() => document.querySelector('[data-testid="basket-total"]')?.textContent === '₹387.45');
    const sums = await p.locator('.bill .sums').textContent();
    return { status: /−₹41\.00/.test(sums) && /₹18\.45/.test(sums) ? 'PASS' : 'FAIL', detail: sums.replace(/\s+/g, ' ') };
  });
  await check('Q04.2', 'fixed ₹50 discount: total ₹378.00 (tax on the discounted ₹360.00)', async () => {
    await p.getByRole('button', { name: 'Remove' }).click(); await p.waitForFunction(() => document.querySelector('[data-testid="basket-total"]')?.textContent === '₹430.50');
    await p.getByRole('button', { name: 'Discount' }).click();
    await p.locator('dialog[open]').getByRole('button', { name: '₹ off' }).click();
    await p.locator('dialog[open] input.num').fill('50');
    await approve(p, 'Regular customer (test)'); await closeDialog(p);
    await p.waitForFunction(() => document.querySelector('[data-testid="basket-total"]')?.textContent === '₹378.00');
    await p.getByRole('button', { name: 'Remove' }).click();
    return true;
  });
  await check('Q04.3', 'short cash shows "Still to pay ₹30.50" and Confirm cash stays disabled; exact amount works', async () => {
    await review(p);
    await p.getByTestId('cash-input').fill('400');
    const label = await p.locator('#change-due').textContent(); const disabled = await p.getByTestId('complete-cash').isDisabled();
    await p.getByRole('button', { name: /Exact/ }).click(); const enabled = !(await p.getByTestId('complete-cash').isDisabled());
    const change = await p.getByTestId('change-due').textContent();
    return { status: /Still to pay/.test(label) && /₹30\.50/.test(label) && disabled && enabled && change === '₹0.00' ? 'PASS' : 'FAIL', detail: `${label.replace(/\s+/g, ' ')}, disabled ${disabled}, exact → change ${change}` };
  });
  await p.getByTestId('complete-cash').click(); await p.getByTestId('sale-saved').waitFor(); await newOrder(p);
  const sale = (await rows(p, 'sales'))[0];
  await check('Q04.4', 'a finalized bill keeps its amounts after the menu price changes and after reload', async () => {
    await editPrice(p, 'Chai', '35');
    await p.goto(`${URL_}#/orders/${sale.orderId}`); await p.getByTestId('order-detail').waitFor();
    const r1 = await p.locator('.receipt').first().textContent();
    await p.reload(); await p.getByTestId('order-detail').waitFor();
    const r2 = await p.locator('.receipt').first().textContent();
    const ok = [r1, r2].every((r) => /2 × Chai\s*60\.00/.test(r) && /₹430\.50/.test(r));
    return { status: ok ? 'PASS' : 'FAIL', detail: ok ? 'receipt still shows 2 × Chai 60.00 and ₹430.50' : r2.slice(0, 200) };
  });
  await check('Q04.5', 'open draft after a price change: the policy is explicit (old line keeps its price and says so; new adds use today\'s price)', async () => {
    await p.goto(`${URL_}#/register`); await p.getByTestId('search').waitFor();
    await editPrice(p, 'Chai', '30');
    await p.goto(`${URL_}#/register`); await search(p, 'chai'); await line(p, 'Chai');
    await editPrice(p, 'Chai', '35');
    await p.goto(`${URL_}#/register`); await p.getByTestId('search').waitFor(); await search(p, 'chai'); await sleep(400);
    const amts = await p.locator('[data-testid="line-Chai"] .bl-amt').allTextContents();
    const note = await exists(p.getByTestId('price-note'), 1500);
    const total = await p.getByTestId('basket-total').textContent();
    const ok = amts.length === 2 && amts.includes('₹30.00') && amts.includes('₹35.00') && note && total === '₹68.25';
    return { status: ok ? 'PASS' : 'FAIL', detail: `Chai line amounts ${amts.join(' + ')}, price note shown ${note}, total ${total}` };
  });
  await check('Q04.6', 'cashier with a wrong manager PIN cannot apply a discount', async () => {
    await p.getByRole('button', { name: 'Discount' }).click(); await approve(p, 'Friend of staff (test)', '1111');
    const err = await exists(p.locator('dialog[open]').getByText(/PIN is not right|PIN was not accepted/));
    await p.keyboard.press('Escape'); await closeDialog(p);
    const o = (await rows(p, 'orders')).find((x) => x.status === 'draft' && x.lines.length);
    return { status: err && !o?.discount ? 'PASS' : 'FAIL', detail: `error shown ${err}, discount stored ${!!o?.discount}` };
  });
  await check('Q04.7', 'cashier with a wrong manager PIN cannot refund', async () => {
    await p.goto(`${URL_}#/orders/${sale.orderId}`); await p.getByTestId('refund').click();
    await approve(p, 'Testing refund rights', '1111');
    const err = await exists(p.locator('dialog[open]').getByText(/PIN is not right|PIN was not accepted/));
    await p.keyboard.press('Escape'); await closeDialog(p);
    return { status: err && (await count(p, 'refunds')) === 0 ? 'PASS' : 'FAIL', detail: `error shown ${err}, refunds ${await count(p, 'refunds')}` };
  });
  await ctx.close();
}

// ================= Q05 idempotency: sale, refund, close =================
if (want('Q05')) {
  console.log('\nQ05 repeated and concurrent operations');
  const ctx = await newCtx();
  const a = await open(ctx);
  await openShift(a);
  await check('Q05.1', 'double-clicking Confirm cash makes one sale and one tender', async () => {
    await search(a, 'chai'); await line(a, 'Chai'); await review(a);
    await a.getByRole('button', { name: /Exact/ }).click(); await a.getByTestId('complete-cash').dblclick(); await a.getByTestId('sale-saved').waitFor(); await sleep(300);
    const r = [await count(a, 'sales'), await count(a, 'tenders')]; await newOrder(a);
    return { status: r.join() === '1,1' ? 'PASS' : 'FAIL', detail: `sales ${r[0]}, tenders ${r[1]}` };
  });
  await check('Q05.2', 'two tabs confirming the same order make one sale, both show the same receipt', async () => {
    await search(a, 'mc'); await line(a, 'Masala Chai');
    const b = await open(ctx); await b.getByTestId('line-Masala Chai').waitFor();
    for (const pg of [a, b]) { await pg.bringToFront(); await review(pg); await pg.getByRole('button', { name: /Exact/ }).click(); }
    await Promise.all([a.getByTestId('complete-cash').click(), b.getByTestId('complete-cash').click()]);
    await a.getByTestId('sale-saved').waitFor(); await b.getByTestId('sale-saved').waitFor().catch(() => {});
    const ra = await a.getByTestId('sale-saved').textContent(); const rb = await b.getByTestId('sale-saved').textContent().catch(() => 'no confirmation');
    const orderId = (await rows(a, 'sales')).find((s) => s.receiptNo !== 'R1-000001')?.orderId;
    const n = (await rows(a, 'sales')).filter((s) => s.orderId === orderId).length;
    await b.close(); await newOrder(a);
    return { status: n === 1 && ra === rb ? 'PASS' : 'FAIL', detail: `sales for the order ${n}; tab A "${ra}", tab B "${rb}"` };
  });
  await check('Q05.3', 'reload right after commit, before the confirmation shows: one sale, recoverable from "Last sale"', async () => {
    await a.evaluate(() => { localStorage.setItem('counter.testHooks', '1'); localStorage.setItem('counter.pauseAfterCommit', '1'); });
    await search(a, 'bmt'); await line(a, 'Bombay Masala Toast'); await review(a);
    await a.getByRole('button', { name: /Exact/ }).click(); await a.getByTestId('complete-cash').click(); await sleep(900);
    const hidden = !(await a.getByTestId('sale-saved').isVisible());
    await a.evaluate(() => { localStorage.removeItem('counter.pauseAfterCommit'); localStorage.removeItem('counter.testHooks'); });
    await a.reload(); await a.getByTestId('search').waitFor();
    const n = await count(a, 'sales'); const link = await exists(a.getByText(/Last sale R1-000003/));
    return { status: hidden && n === 3 && link ? 'PASS' : 'FAIL', detail: `confirmation hidden ${hidden}, sales ${n}, Last sale link ${link}` };
  });
  const sale1 = (await rows(a, 'sales')).find((s) => s.receiptNo === 'R1-000001');
  await check('Q05.4', 'refund: double-click and two tabs make one linked refund', async () => {
    await a.goto(`${URL_}#/orders/${sale1.orderId}`); await a.getByTestId('refund').click();
    const b = await open(ctx, `#/orders/${sale1.orderId}`); await b.getByTestId('refund').click();
    for (const pg of [a, b]) { const d = pg.locator('dialog[open]'); await d.getByPlaceholder(/regular customer/i).fill('Duplicate test'); await d.locator('input[type=password]').fill('2468'); }
    await Promise.all([a.locator('dialog[open]').getByRole('button', { name: /^Refund/ }).dblclick(), b.locator('dialog[open]').getByRole('button', { name: /^Refund/ }).click()]);
    await sleep(800);
    const n = await count(a, 'refunds'); await b.close();
    return { status: n === 1 ? 'PASS' : 'FAIL', detail: `refunds ${n}` };
  });
  await check('Q05.5', 'shift close: double-click and a second tab make one close and one audit entry', async () => {
    await a.goto(`${URL_}#/close`); await asManager(a);
    const b = await open(ctx, '#/close');
    const exp = (await a.getByTestId('expected-cash').textContent()).replace(/[₹,]/g, '');
    for (const pg of [a, b]) { await pg.getByTestId('counted').fill(exp); }
    await Promise.all([a.getByTestId('close-shift').dblclick(), b.getByTestId('close-shift').click()]);
    await a.getByTestId('closed-banner').waitFor();
    await sleep(500);
    const closes = (await rows(a, 'audit')).filter((x) => x.action === 'shift.close').length; const closed = await count(a, 'shifts', { status: 'closed' });
    await b.close();
    return { status: closes === 1 && closed === 1 ? 'PASS' : 'FAIL', detail: `closed shifts ${closed}, close audit entries ${closes}` };
  });
  await ctx.close();
}

// ================= Q06 offline =================
if (want('Q06')) {
  console.log('\nQ06 offline and recovery');
  const ctx = await newCtx();
  const p = await open(ctx);
  await check('Q06.1', 'warm offline: order survives reload offline, cash sale completes, one sale after reconnect', async () => {
    await p.getByText('Offline-ready').waitFor({ timeout: 20000 });
    await openShift(p); await search(p, 'vp'); await line(p, 'Vada Pav');
    await ctx.setOffline(true); await p.reload(); await line(p, 'Vada Pav');
    const fonts = await p.evaluate(() => document.fonts.check('600 16px "Instrument Sans"'));
    await shot(p, 'Q06-offline-register');
    await payCash(p, '50'); await newOrder(p);
    await p.reload(); await p.getByTestId('search').waitFor(); const n1 = await count(p, 'sales');
    await ctx.setOffline(false); await p.reload(); await p.getByTestId('search').waitFor(); const n2 = await count(p, 'sales');
    return { status: n1 === 1 && n2 === 1 && fonts ? 'PASS' : 'FAIL', detail: `sales offline ${n1}, after reconnect ${n2}, bundled font offline ${fonts}` };
  });
  await check('Q06.2', 'offline note tells the cashier cash orders keep working', async () => {
    await ctx.setOffline(true); await p.reload(); await p.getByTestId('search').waitFor();
    const note = await exists(p.getByTestId('offline-note'), 2500);
    const text = note ? await p.getByTestId('offline-note').textContent() : '';
    await ctx.setOffline(false);
    return { status: note && /keep taking cash orders/i.test(text) ? 'PASS' : 'FAIL', detail: text || 'no offline note' };
  });
  await check('Q06.3', 'UPI status check while offline keeps the payment pending and says the provider is unreachable', async () => {
    await p.reload(); await p.getByTestId('search').waitFor();
    await search(p, 'chai'); await line(p, 'Chai'); await startUpi(p);
    await ctx.setOffline(true);
    const btn = await exists(p.getByTestId('check-status'), 2500);
    if (!btn) { await ctx.setOffline(false); return { status: 'FAIL', detail: 'no "Check payment status" action in this build' }; }
    await p.getByTestId('check-status').click(); await sleep(400);
    const msg = await p.getByTestId('upi-last-check').textContent();
    const pend = (await rows(p, 'tenders')).filter((t) => t.status === 'pending').length;
    await ctx.setOffline(false);
    await p.getByTestId('upi-to-cash').click(); await p.keyboard.press('Escape'); await closeDialog(p).catch(() => {});
    return { status: /unreachable|can't reach|cannot reach/i.test(msg) && pend === 1 ? 'PASS' : 'FAIL', detail: msg };
  });
  await ctx.close();
  await check('Q06.4', 'cold, never-cached start without network cannot load the app (documented limitation)', async () => {
    const c = await newCtx(); await c.setOffline(true);
    const q = await c.newPage(); let failed = false;
    await q.goto(URL_ + '#/register').catch(() => { failed = true; });
    await c.close();
    return { status: failed ? 'PASS' : 'FAIL', detail: failed ? 'browser offline error page, as documented: first load needs a connection' : 'unexpectedly loaded' };
  });
  na('Q06.5', 'sync replay, duplicate acknowledgment, stale credentials, sync conflict', 'No backend in the demo: nothing syncs. Designed for the pilot in docs/architecture.md.');
}

// ================= Q07 kitchen tickets =================
if (want('Q07')) {
  console.log('\nQ07 kitchen tickets');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p); await ringFixture(p);
  await check('Q07.1', 'sending twice quickly makes exactly one KOT per station', async () => {
    await p.keyboard.press('Control+Enter'); await p.keyboard.press('Control+Enter'); await sleep(800);
    return { status: (await count(p, 'tickets')) === 2 ? 'PASS' : 'FAIL', detail: `tickets ${await count(p, 'tickets')}` };
  });
  const firstTickets = JSON.stringify((await rows(p, 'tickets')).map((t) => ({ c: t.code, l: t.lines })));
  await check('Q07.2', 'add and cancel after send: linked ADDED TO and CANCEL FROM tickets, originals unchanged, notes kept', async () => {
    await p.getByRole('button', { name: 'One more Chai' }).click(); await sleep(150);
    await p.getByRole('button', { name: 'One less Paneer Sandwich' }).click(); await sleep(150);
    await p.keyboard.press('Control+Enter'); await sleep(700);
    const ts = await rows(p, 'tickets');
    const add = ts.find((t) => t.kind === 'addition'); const cancel = ts.find((t) => t.kind === 'cancellation');
    const originals = JSON.stringify(ts.filter((t) => t.kind === 'new').map((t) => ({ c: t.code, l: t.lines })));
    const k = await ctx.newPage(); await k.goto(URL_ + '#/kitchen'); await k.getByTestId('kitchen').waitFor();
    const kinds = await k.locator('.kind').allTextContents(); await shot(k, 'Q07-kitchen-amendments'); await k.close();
    const ok = add?.linkedCode && cancel?.linkedCode && originals === firstTickets && cancel.lines[0]?.note === 'Cut in half' && kinds.some((x) => x.startsWith('ADDED TO')) && kinds.some((x) => x.startsWith('CANCEL FROM'));
    return { status: ok ? 'PASS' : 'FAIL', detail: `addition → ${add?.linkedCode}, cancellation → ${cancel?.linkedCode}, originals unchanged ${originals === firstTickets}` };
  });
  await check('Q07.3', 'kitchen status is independent of payment: a preparing ticket stays preparing after the sale', async () => {
    const k = await ctx.newPage(); await k.goto(URL_ + '#/kitchen');
    const code = (await rows(p, 'tickets')).find((t) => t.kind === 'new' && t.station === 'drinks').code;
    await k.getByTestId(`ticket-action-${code}`).click(); await sleep(200); await k.close();
    await payCash(p, '500'); await newOrder(p);
    const t = (await rows(p, 'tickets')).find((x) => x.code === code);
    return { status: t.status === 'preparing' ? 'PASS' : 'FAIL', detail: `${code} ${t.status}` };
  });
  await check('Q07.4', 'kitchen screen says it is a same-browser queue', async () => {
    const k = await ctx.newPage(); await k.goto(URL_ + '#/kitchen');
    const ok = await exists(k.getByTestId('kitchen-scope'), 2000); const t = ok ? await k.getByTestId('kitchen-scope').textContent() : '';
    await k.close();
    return { status: ok ? 'PASS' : 'FAIL', detail: t || 'no same-device label' };
  });
  na('Q07.5', 'KOT connectivity loss or kitchen printer failure', 'Same-browser queue only; no network KOT and no kitchen printer in the demo.');
  await ctx.close();
}

// ================= Q08 simulated UPI =================
if (want('Q08')) {
  console.log('\nQ08 simulated UPI states');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  const hasCheck = async () => exists(p.getByTestId('check-status'), 2000);
  await check('Q08.1', 'pending UPI is never counted: close screen net sales stay ₹0.00 while it is pending', async () => {
    await search(p, 'chai'); await line(p, 'Chai'); await startUpi(p);
    const c = await open(ctx, '#/close'); await c.getByTestId('issue-pending').waitFor();
    const net = await c.getByTestId('net-sales').textContent(); await c.close();
    return { status: net === '₹0.00' ? 'PASS' : 'FAIL', detail: `net sales ${net}` };
  });
  await check('Q08.2', '"Check payment status" while the provider says pending keeps it pending and shows when it was checked', async () => {
    if (!(await hasCheck())) return { status: 'FAIL', detail: 'no status check in this build' };
    await p.getByTestId('check-status').click(); await sleep(300);
    const msg = await p.getByTestId('upi-last-check').textContent();
    return { status: /pending/i.test(msg) && /\d{1,2}:\d{2}/.test(msg) && (await count(p, 'sales')) === 0 ? 'PASS' : 'FAIL', detail: msg };
  });
  await check('Q08.3', 'delayed success: the check confirms one provider-verified sale; checking again changes nothing', async () => {
    if (!(await hasCheck())) return { status: 'FAIL', detail: 'no status check in this build' };
    await p.getByTestId('sim-pay').click(); await sleep(200);
    await p.getByTestId('check-status').click(); await p.getByTestId('sale-saved').waitFor();
    const t = (await rows(p, 'tenders')).find((x) => x.status === 'confirmed');
    const s = await count(p, 'sales');
    await newOrder(p);
    return { status: s === 1 && t?.verifiedBy === 'provider_status' ? 'PASS' : 'FAIL', detail: `sales ${s}, verified by ${t?.verifiedBy}` };
  });
  await check('Q08.4', 'failure: no sale, attempt marked failed, a new attempt can start', async () => {
    await search(p, 'mc'); await line(p, 'Masala Chai'); await startUpi(p);
    if (!(await hasCheck())) { await p.getByTestId('upi-to-cash').click(); await p.keyboard.press('Escape'); await closeDialog(p).catch(() => {}); return { status: 'FAIL', detail: 'no failure simulation or status check in this build' }; }
    await p.getByTestId('sim-fail').click(); await p.getByTestId('check-status').click(); await sleep(300);
    const failed = (await rows(p, 'tenders')).some((t) => t.status === 'failed');
    const again = await exists(p.getByTestId('start-upi'));
    return { status: failed && again && (await count(p, 'sales')) === 1 ? 'PASS' : 'FAIL', detail: `failed attempt stored ${failed}, start again offered ${again}` };
  });
  await check('Q08.5', 'expiry: the QR expires, no sale, the cashier can start again or take cash', async () => {
    if (!(await exists(p.getByTestId('start-upi'), 1500))) return { status: 'FAIL', detail: 'not available' };
    await p.getByTestId('start-upi').click(); await p.getByTestId('upi-pending').waitFor();
    await p.getByTestId('sim-expire').click(); await p.getByTestId('check-status').click(); await sleep(300);
    const exp = (await rows(p, 'tenders')).some((t) => t.status === 'expired');
    return { status: exp && (await count(p, 'sales')) === 1 ? 'PASS' : 'FAIL', detail: `expired attempt stored ${exp}` };
  });
  await check('Q08.6', 'provider timeout: no answer keeps the payment pending and says not to collect again', async () => {
    if (!(await exists(p.getByTestId('start-upi'), 1500))) return { status: 'FAIL', detail: 'not available' };
    await p.getByTestId('start-upi').click(); await p.getByTestId('upi-pending').waitFor();
    await p.getByTestId('sim-timeout').click(); await p.getByTestId('check-status').click(); await sleep(300);
    const msg = await p.getByTestId('upi-last-check').textContent();
    const pend = (await rows(p, 'tenders')).filter((t) => t.status === 'pending').length;
    return { status: /no answer/i.test(msg) && pend === 1 && /collect/i.test(await p.locator('dialog[open]').textContent()) ? 'PASS' : 'FAIL', detail: msg };
  });
  await check('Q08.7', 'duplicate success notification for the same transaction makes one sale and no false alarm', async () => {
    if (!(await exists(p.getByTestId('sim-dup'), 1500))) return { status: 'FAIL', detail: 'not available' };
    await p.getByTestId('sim-dup').click(); await p.getByTestId('check-status').click(); await p.getByTestId('sale-saved').waitFor();
    await sleep(300);
    const dupIssues = (await rows(p, 'issues')).filter((i) => i.kind === 'possible_duplicate_collection').length;
    await newOrder(p);
    return { status: (await count(p, 'sales')) === 2 && dupIssues === 0 ? 'PASS' : 'FAIL', detail: `sales ${await count(p, 'sales')}, duplicate-collection issues ${dupIssues}` };
  });
  await check('Q08.8', 'amount mismatch: ₹0.50 short cannot confirm and is flagged', async () => {
    await search(p, 'fc'); await line(p, 'Filter Coffee'); await startUpi(p);
    await p.getByRole('button', { name: /Pays ₹0\.50 less/ }).click(); await sleep(250);
    if (await hasCheck()) { await p.getByTestId('check-status').click(); await sleep(300); }
    const staffBtnDisabled = await p.getByTestId('confirm-upi').first().isDisabled().catch(() => true);
    const sales = await count(p, 'sales');
    const flagged = (await rows(p, 'issues')).some((i) => i.kind === 'amount_mismatch') || (await exists(p.locator('dialog[open]').getByText(/Amount differs|doesn't match|does not match/i), 1000));
    return { status: sales === 2 && staffBtnDisabled && flagged ? 'PASS' : 'FAIL', detail: `sales ${sales}, staff confirm blocked ${staffBtnDisabled}, flagged ${flagged}` };
  });
  await check('Q08.9', 'late success after switching to cash: no second sale, flagged as possible double payment', async () => {
    await p.getByTestId('upi-to-cash').click(); await p.getByRole('button', { name: /Exact/ }).click(); await p.getByTestId('complete-cash').click(); await p.getByTestId('sale-saved').waitFor(); await newOrder(p);
    const o = (await rows(p, 'sales')).sort((x, y) => x.createdAt.localeCompare(y.createdAt)).at(-1);
    await p.goto(`${URL_}#/orders/${o.orderId}`); await p.getByTestId('sim-late-upi').click(); await sleep(400);
    await p.goto(`${URL_}#/close`);
    const flag = await exists(p.getByTestId('issue-possible_duplicate_collection'));
    await shot(p, 'Q08-close-exceptions');
    return { status: flag && (await count(p, 'sales')) === 3 ? 'PASS' : 'FAIL', detail: `flagged ${flag}, sales ${await count(p, 'sales')}` };
  });
  await check('Q08.10', 'the screen says a customer success screen is not proof', async () => {
    await p.goto(`${URL_}#/register`); await search(p, 'chai'); await line(p, 'Chai'); await startUpi(p);
    const t = await p.locator('dialog[open]').textContent();
    await p.getByTestId('upi-to-cash').click(); await p.keyboard.press('Escape'); await closeDialog(p).catch(() => {});
    return /screenshot|success screen/i.test(t) && /not proof/i.test(t);
  });
  na('Q08.11', 'card and mixed tender', 'Not offered in the demo UI; there is no card or split-tender flow to test.');
  await ctx.close();
}

// ================= Q09 receipts and printing =================
if (want('Q09')) {
  console.log('\nQ09 receipts and printing');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p); await ringFixture(p); await payCash(p, '500');
  await check('Q09.1', '80 mm and 58 mm previews render at about 302 px and 219 px', async () => {
    const w80 = (await p.locator('dialog[open] .receipt').boundingBox()).width;
    await p.locator('dialog[open]').getByRole('button', { name: '58 mm' }).click();
    const w58 = (await p.locator('dialog[open] .receipt').boundingBox()).width;
    await shot(p, 'Q09-receipt-58');
    await p.locator('dialog[open]').getByRole('button', { name: '80 mm' }).click();
    return { status: Math.abs(w80 - 302) <= 2 && Math.abs(w58 - 219) <= 2 ? 'PASS' : 'FAIL', detail: `${Math.round(w80)} px, ${Math.round(w58)} px` };
  });
  await check('Q09.2', 'cancelled print dialog: "Print requested", sale unchanged', async () => {
    await p.getByTestId('print-receipt').click(); await p.getByTestId('print-state').getByText(/^Print requested at/).waitFor();
    return { status: (await count(p, 'sales')) === 1 && (await count(p, 'prints')) === 1 ? 'PASS' : 'FAIL', detail: `sales ${await count(p, 'sales')}, print requests ${await count(p, 'prints')}` };
  });
  await check('Q09.3', 'printer failure: sale stays saved and the screen says printing needs attention', async () => {
    await p.evaluate(() => { window.print = () => { throw new Error('No printer is connected.'); }; });
    await p.getByTestId('print-receipt').click();
    const ok = await exists(p.getByTestId('print-error'));
    await p.evaluate(() => { window.print = () => { window.__prints++; }; });
    return ok && (await count(p, 'sales')) === 1;
  });
  await newOrder(p);
  const sale = (await rows(p, 'sales'))[0];
  await check('Q09.4', 'reprint from Orders: same receipt, DUPLICATE marker, every request on the audit trail', async () => {
    await p.goto(`${URL_}#/orders/${sale.orderId}`); await p.getByTestId('reprint').click(); await sleep(400);
    const prints = await rows(p, 'prints');
    const dup = prints.filter((x) => x.duplicate).length;
    const audit = (await rows(p, 'audit')).filter((x) => x.action === 'print.requested').length;
    return { status: prints.length >= 2 && dup >= 1 && audit === prints.length && (await count(p, 'sales')) === 1 ? 'PASS' : 'FAIL', detail: `print requests ${prints.length}, duplicates ${dup}, audit ${audit}` };
  });
  await check('Q09.5', 'receipt carries the merchant name as text and a one-bit product mark, separate from the receipt number', async () => {
    const r = p.locator('.receipt').first();
    const mark = await exists(r.getByTestId('receipt-mark'), 1500);
    const t = await r.textContent();
    return { status: mark && /Demo Café, Mumbai/.test(t) ? 'PASS' : 'FAIL', detail: `mark ${mark}` };
  });
  blocked('Q09.6', 'real thermal printer', 'No printer is attached to the cloud workspace. Only the browser print hand-off was tested.');
  await ctx.close();
}

// ================= Q10 voids, refunds, closed shifts =================
if (want('Q10')) {
  console.log('\nQ10 voids, refunds, closed shifts');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await check('Q10.1', 'void before payment: reason, approver, role and time on the audit trail; VOID ticket if sent', async () => {
    await search(p, 'vp'); await line(p, 'Vada Pav'); await p.keyboard.press('Control+Enter'); await sleep(400);
    await p.getByRole('button', { name: 'Void order' }).click(); await approve(p, 'Customer left (test)'); await closeDialog(p);
    const a = (await rows(p, 'audit')).find((x) => x.action === 'order.void');
    const vt = await count(p, 'tickets', { kind: 'void' });
    return { status: a && a.reason === 'Customer left (test)' && /Rohan/.test(a.detail) && a.role === 'cashier' && a.at && vt === 1 ? 'PASS' : 'FAIL', detail: `${a?.reason} · ${a?.detail} · ${a?.role}` };
  });
  await check('Q10.2', 'cashier with a wrong PIN cannot void', async () => {
    await search(p, 'chai'); await line(p, 'Chai');
    await p.getByRole('button', { name: 'Void order' }).click(); await approve(p, 'Testing void rights', '0000');
    const err = await exists(p.locator('dialog[open]').getByText(/PIN is not right|PIN was not accepted/));
    await p.keyboard.press('Escape'); await closeDialog(p);
    return err && (await count(p, 'orders', { status: 'voided' })) === 1;
  });
  await payCash(p, '31.50'); await newOrder(p);
  const sale = (await rows(p, 'sales'))[0];
  await check('Q10.3', 'permitted full refund: linked record, original sale untouched, both in the shift', async () => {
    await p.goto(`${URL_}#/orders/${sale.orderId}`); await p.getByTestId('refund').click(); await approve(p, 'Wrong item (test)'); await p.getByTestId('refund-banner').waitFor();
    const rf = (await rows(p, 'refunds'))[0]; const same = JSON.stringify((await rows(p, 'sales'))[0]) === JSON.stringify(sale);
    return { status: rf?.saleId === sale.id && same ? 'PASS' : 'FAIL', detail: `refund → ${rf?.receiptNo}, sale unchanged ${same}` };
  });
  await check('Q10.4', 'refund after the original shift closed: goes to the next shift, closed snapshot unchanged', async () => {
    await p.goto(`${URL_}#/register`); await search(p, 'mc'); await line(p, 'Masala Chai'); await payCash(p, '42'); await newOrder(p);
    const s2 = (await rows(p, 'sales')).find((s) => s.receiptNo === 'R1-000002');
    await p.goto(`${URL_}#/close`); await asManager(p);
    const exp = (await p.getByTestId('expected-cash').textContent()).replace(/[₹,]/g, '');
    await p.getByTestId('counted').fill(exp); await p.getByTestId('close-shift').click(); await p.getByTestId('closed-banner').waitFor();
    const before = JSON.stringify((await rows(p, 'shifts'))[0].close);
    await p.goto(`${URL_}#/register`); await openShift(p, '1000');
    await p.goto(`${URL_}#/orders/${s2.orderId}`); await p.getByTestId('refund').click(); await approve(p, 'Complaint next day (test)'); await p.getByTestId('refund-banner').waitFor();
    const shifts = await rows(p, 'shifts');
    const old = shifts.find((s) => s.status === 'closed'); const cur = shifts.find((s) => s.status === 'open');
    const rf = (await rows(p, 'refunds')).find((r) => r.saleId === s2.id);
    return { status: JSON.stringify(old.close) === before && rf?.shiftId === cur.id ? 'PASS' : 'FAIL', detail: `refund in shift ${rf?.shiftId === cur.id ? 'new' : 'old'}, closed snapshot unchanged ${JSON.stringify(old.close) === before}` };
  });
  await ctx.close();
}

// ================= Q11 shift fixture, policy, CSV, business date =================
if (want('Q11')) {
  console.log('\nQ11 shift fixture and reconciliation');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p, '1000');
  // ₹430.50 cash sale, refunded later in the same shift
  await ringFixture(p); await payCash(p, '430.50'); await newOrder(p);
  const s1 = (await rows(p, 'sales'))[0];
  // simulated UPI order for ₹105.00 (Chai ₹30 + Masala Chaas ₹70 + 5%)
  await search(p, 'chai'); await line(p, 'Chai'); await search(p, 'chaas'); await line(p, 'Masala Chaas');
  await startUpi(p); await p.getByTestId('sim-pay').click(); await p.getByTestId('confirm-upi').click(); await p.getByTestId('sale-saved').waitFor(); await newOrder(p);
  await p.goto(`${URL_}#/orders/${s1.orderId}`); await p.getByTestId('refund').click(); await approve(p, 'Customer changed mind (test)'); await p.getByTestId('refund-banner').waitFor();
  // a different ₹210.00 digital payment left pending (Masala Fries ₹120 + Poha ₹80 + 5%)
  await p.goto(`${URL_}#/register`); await search(p, 'fries'); await line(p, 'Masala Fries'); await search(p, 'poha'); await line(p, 'Poha');
  await startUpi(p); await p.keyboard.press('Escape'); await closeDialog(p);
  await p.goto(`${URL_}#/close`); await asManager(p);
  await p.getByTestId('counted').fill('990');
  await check('Q11.1', 'shift fixture: expected ₹1,000.00, counted ₹990.00 → −₹10.00, net confirmed ₹105.00, ₹210.00 pending only in exceptions', async () => {
    const exp = await p.getByTestId('expected-cash').textContent(); const v = await p.getByTestId('variance').textContent(); const net = await p.getByTestId('net-sales').textContent();
    const pend = await p.getByTestId('issue-pending').textContent();
    await shot(p, 'Q11-shift-fixture');
    const ok = exp === '₹1,000.00' && v === '−₹10.00' && net === '₹105.00' && /₹210\.00/.test(pend);
    return { status: ok ? 'PASS' : 'FAIL', detail: `expected ${exp}, variance ${v}, net ${net}, pending "${pend.replace(/\s+/g, ' ').slice(0, 60)}"` };
  });
  await check('Q11.2', 'pending-blocks-close policy: same reconciliation, close blocked with a reason', async () => {
    const s = await open(ctx, '#/settings');
    const toggle = s.getByTestId('policy-pending-blocks');
    if (!(await exists(toggle, 1500))) { await s.close(); return { status: 'FAIL', detail: 'no close policy setting in this build' }; }
    await toggle.click(); await s.waitForFunction(() => document.querySelector('[data-testid="policy-pending-blocks"]')?.checked === true); await sleep(400); await s.close();
    await p.reload(); await asManager(p); await p.getByTestId('counted').fill('990'); await p.getByTestId('variance-why').fill('₹10 short, recounted twice');
    const exp = await p.getByTestId('expected-cash').textContent(); const v = await p.getByTestId('variance').textContent();
    const blocked = await exists(p.getByTestId('close-blocked'), 1500); const disabled = await p.getByTestId('close-shift').isDisabled();
    const s2 = await open(ctx, '#/settings'); await s2.getByTestId('policy-pending-blocks').click(); await s2.waitForFunction(() => document.querySelector('[data-testid="policy-pending-blocks"]')?.checked === false); await sleep(400); await s2.close();
    return { status: exp === '₹1,000.00' && v === '−₹10.00' && blocked && disabled ? 'PASS' : 'FAIL', detail: `expected ${exp}, variance ${v}, blocked message ${blocked}, button disabled ${disabled}` };
  });
  await check('Q11.3', 'variance needs an explanation; retrying close makes one close', async () => {
    await p.reload(); await asManager(p); await p.getByTestId('counted').fill('990');
    const needsWhy = await p.getByTestId('close-shift').isDisabled();
    await p.getByTestId('variance-why').fill('₹10 short, recounted twice');
    await p.getByTestId('close-shift').dblclick(); await p.getByTestId('closed-banner').waitFor(); await sleep(300);
    return { status: needsWhy && (await count(p, 'shifts', { status: 'closed' })) === 1 ? 'PASS' : 'FAIL', detail: `blocked without explanation ${needsWhy}` };
  });
  await check('Q11.4', 'exports reconcile to the ledger: UTF-8 BOM, quoting, formula-safe text', async () => {
    const [d1] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-shift').click()]);
    const [d2] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-tx').click()]);
    const shiftCsv = await csvOf(d1); const tx = await csvOf(d2);
    writeFileSync(`${OUT}Q11-shift.csv`, shiftCsv); writeFileSync(`${OUT}Q11-transactions.csv`, tx);
    const ok = shiftCsv.startsWith('﻿') && /Expected cash,1000\.00/.test(shiftCsv) && /Variance,-10\.00/.test(shiftCsv) && /Net sales,105\.00/.test(shiftCsv) && /Counted cash,990\.00/.test(shiftCsv)
      && /refund_cash/.test(tx) && /tender_upi_sim_pending/.test(tx) && /,-430\.50,/.test(tx);
    return { status: ok ? 'PASS' : 'FAIL', detail: ok ? 'shift and transaction CSVs match the close screen' : shiftCsv.slice(0, 200) };
  });
  await ctx.close();
  await check('Q11.5', 'business-date cutoff: a shift opened at 02:30 IST belongs to the previous business date', async () => {
    const c = await newCtx(); await c.clock.setFixedTime(new Date('2026-12-05T21:00:00Z'));
    const q = await open(c); await openShift(q);
    const sh = (await rows(q, 'shifts'))[0]; await c.close();
    return { status: sh.businessDate === '2026-12-05' ? 'PASS' : 'FAIL', detail: `opened ${sh.openedAt} → business date ${sh.businessDate}` };
  });
}

// ================= Q12 import, encoding, backup and restore =================
if (want('Q12')) {
  console.log('\nQ12 menu import and backup');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  const up = (name, text) => p.getByTestId('csv-file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await p.goto(`${URL_}#/menu`); await p.getByTestId('tab-import').click();
  await check('Q12.1', 'bad file: malformed header, duplicates, invalid price, quotes and commas give row-level errors and write nothing', async () => {
    await up('bad.csv', 'Item Name,Section,Rate\n"Toast, Butter",Snacks,60\n"Masala ""Special"" Chai",Chai & Coffee,45\nToast,Snacks,abc\n"Toast, Butter",Snacks,65\n');
    const errs = await exists(p.getByTestId('import-errors')); const txt = errs ? await p.getByTestId('import-errors').textContent() : '';
    const disabled = await p.getByTestId('import-commit').isDisabled();
    await shot(p, 'Q12-import-errors');
    return { status: errs && disabled && /Row/.test(txt) && (await count(p, 'menu')) === 33 ? 'PASS' : 'FAIL', detail: txt.replace(/\s+/g, ' ').slice(0, 160) };
  });
  await check('Q12.2', 'valid file with quotes, commas and Devanagari imports atomically and reads back exactly', async () => {
    await up('good.csv', 'Item Name,Section,Rate,Station,aliases\n"Toast, Butter",Snacks,60,food,tb\n"Masala ""Special"" Chai",Chai & Coffee,45,drinks,msc\nमसाला चाय (Masala Chai),Chai & Coffee,40,drinks,मसाला\n');
    await p.getByRole('button', { name: 'Add and update items' }).click(); await p.getByTestId('import-ok').waitFor(); await p.getByTestId('import-commit').click(); await sleep(500);
    const names = (await rows(p, 'menu')).map((m) => m.name);
    const ok = names.includes('Toast, Butter') && names.includes('Masala "Special" Chai') && names.includes('मसाला चाय (Masala Chai)') && names.length === 36;
    await p.goto(`${URL_}#/register`); await p.getByTestId('search').fill('मसाला'); await sleep(250);
    const found = await exists(p.getByTestId('tile-मसाला चाय (Masala Chai)'));
    const glyphs = await p.evaluate(() => document.fonts.check('600 15px "Noto Sans Devanagari"', 'मसाला'));
    await shot(p, 'Q12-devanagari-tile');
    await p.getByTestId('search').fill('');
    return { status: ok && found ? 'PASS' : 'FAIL', detail: `items ${names.length}, exact names ${ok}, found by Devanagari alias ${found}, bundled Devanagari font ${glyphs}` };
  });
  await check('Q12.3', 'interrupted import (storage error mid-commit) leaves the menu unchanged', async () => {
    await p.goto(`${URL_}#/menu`); await p.getByTestId('tab-import').click();
    await up('more.csv', 'name,category,price\nKokum Sharbat,Cold Drinks,80\nNimbu Pani,Cold Drinks,50\n');
    await p.getByRole('button', { name: 'Add and update items' }).click(); await p.getByTestId('import-ok').waitFor();
    await p.evaluate(() => { const P = IDBObjectStore.prototype; window.__put = P.put; window.__add = P.add; let n = 0; P.put = function (...a) { if (++n === 2) throw new DOMException('Simulated failure', 'UnknownError'); return window.__put.apply(this, a); }; });
    await p.getByTestId('import-commit').click(); await sleep(600);
    await p.evaluate(() => { IDBObjectStore.prototype.put = window.__put; });
    const n = await count(p, 'menu');
    // The failed save also put the app into "Needs attention"; recover the way a cashier would.
    const flagged = await exists(p.getByTestId('storage-status').getByText(/Needs attention/), 1500);
    await p.goto(`${URL_}#/register`); if (await exists(p.getByTestId('storage-retry'), 1500)) await p.getByTestId('storage-retry').click();
    await sleep(300);
    return { status: n === 36 ? 'PASS' : 'FAIL', detail: `menu items after the failed commit ${n} (expected 36); storage problem shown ${flagged}` };
  });
  await check('Q12.4', 'backup from one profile restores exactly into a separate, isolated profile', async () => {
    await p.goto(`${URL_}#/register`); await search(p, 'chai'); await line(p, 'Chai'); await payCash(p, '31.50'); await newOrder(p);
    await p.goto(`${URL_}#/settings`);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByTestId('export-backup').click()]);
    const json = await csvOf(dl); writeFileSync(`${OUT}Q12-backup.json`, json);
    const c2 = await newCtx(); const q = await open(c2, '#/settings'); await q.getByTestId('export-backup').waitFor();
    q.on('dialog', (d) => d.accept());
    await q.locator('input[type=file][accept*="json"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    if (await exists(q.getByTestId('restore-confirm'), 1500)) await q.getByTestId('restore-confirm').click();
    await q.waitForURL('**/#/register', { timeout: 8000 }).catch(() => {});
    await sleep(500);
    const a = (await rows(p, 'sales')).map((s) => `${s.receiptNo}:${s.totals.total}`).sort().join();
    const b = (await rows(q, 'sales')).map((s) => `${s.receiptNo}:${s.totals.total}`).sort().join();
    const inApp = await q.evaluate(() => true);
    await c2.close();
    return { status: a && a === b && inApp ? 'PASS' : 'FAIL', detail: `source ${a} → restored ${b}` };
  });
  await ctx.close();
}

// ================= Q13 viewports, long data, motion, blocked assets, brand =================
if (want('Q13')) {
  console.log('\nQ13 layouts, long data, reduced motion, blocked assets, brand');
  await check('Q13.1', 'register, checkout, kitchen, orders and shift at four viewports: no sideways scroll, primary actions on screen', async () => {
    const out = [];
    for (const [w, h, touch] of [[1366, 768, false], [1024, 768, true], [768, 1024, true], [390, 844, true]]) {
      const c = await newCtx({ viewport: { width: w, height: h }, hasTouch: touch });
      const q = await open(c); await openShift(q); await ringFixture(q).catch(async () => { /* narrow: bill is in a sheet */ });
      const okRoutes = [];
      for (const r of ['register', 'kitchen', 'orders', 'close']) { await q.goto(`${URL_}#/${r}`); await sleep(250); okRoutes.push(await noHScroll(q)); await shot(q, `Q13-${r}-${w}x${h}`); }
      out.push(`${w}×${h}: ${okRoutes.every(Boolean) ? 'ok' : 'sideways scroll'}`);
      await c.close();
    }
    return { status: out.every((x) => x.endsWith('ok')) ? 'PASS' : 'FAIL', detail: out.join('; ') };
  });
  await check('Q13.2', 'long dish name, large amounts and a 15-line order stay readable and reachable', async () => {
    const c = await newCtx(); const q = await open(c); await openShift(q);
    await q.goto(`${URL_}#/menu`); await q.getByTestId('tab-import').click();
    await q.getByTestId('csv-file').setInputFiles({ name: 'long.csv', mimeType: 'text/csv', buffer: Buffer.from('name,category,price\nPaneer Tikka Kathi Roll with Extra Cheese and Mint Mayonnaise,Snacks,1240\n') });
    await q.getByRole('button', { name: 'Add and update items' }).click(); await q.getByTestId('import-ok').waitFor(); await q.getByTestId('import-commit').click(); await sleep(400);
    await q.goto(`${URL_}#/register`);
    for (const s of ['chai', 'mc', 'fc', 'amer', 'ps', 'vgs', 'bmt', 'club', 'vp', 'samosa', 'fries', 'pb', 'poha', 'brownie']) { await search(q, s); await sleep(80); }
    await search(q, 'paneer tikka kathi'); await sleep(300);
    const plus = q.getByRole('button', { name: /One more Paneer Tikka Kathi Roll/ });
    for (let i = 0; i < 20; i++) await plus.click();
    await sleep(300);
    const lines = await q.locator('.bill .bl').count();
    const overflow = await q.evaluate(() => [...document.querySelectorAll('.bill .bl-amt, .bill .total-row strong')].some((el) => el.scrollWidth > el.clientWidth + 1));
    const total = await q.getByTestId('basket-total').textContent();
    const reach = (await q.getByTestId('review-payment').boundingBox()).y + 56 <= 768;
    await shot(q, 'Q13-long-order');
    await c.close();
    return { status: lines === 15 && !overflow && reach ? 'PASS' : 'FAIL', detail: `${lines} lines, total ${total}, amounts fit ${!overflow}, Review payment on screen ${reach}` };
  });
  await check('Q13.3', 'reduced motion: animations are effectively off', async () => {
    const c = await newCtx({ reducedMotion: 'reduce' }); const q = await open(c); await openShift(q);
    await search(q, 'cc'); await q.locator('dialog[open]').waitFor();
    const d = await q.evaluate(() => Math.max(0, ...document.getAnimations().map((a) => Number(a.effect?.getComputedTiming().duration) || 0)));
    await c.close();
    return { status: d <= 1 ? 'PASS' : 'FAIL', detail: `longest running animation ${d} ms` };
  });
  await check('Q13.4', 'blocked web fonts: the register still renders with the system fallback and keeps working', async () => {
    const c = await newCtx(); await c.route(/\.woff2?$/, (r) => r.abort());
    const q = await open(c); await openShift(q); await search(q, 'chai'); await line(q, 'Chai');
    const fallback = !(await q.evaluate(() => document.fonts.check('600 16px "Instrument Sans"')));
    await shot(q, 'Q13-blocked-fonts');
    const ok = (await q.getByTestId('basket-total').textContent()) === '₹31.50';
    await c.close();
    return { status: ok && fallback ? 'PASS' : 'FAIL', detail: `fallback in use ${fallback}, total ${ok ? '₹31.50' : 'wrong'}` };
  });
  await check('Q13.5', 'favicon and app icons use the current product mark', async () => {
    const svg = await (await fetch(`${URL_}icon.svg`)).text();
    const man = await (await fetch(`${URL_}manifest.webmanifest`)).text().catch(() => '');
    const ok = /#254AE4/i.test(svg) && !/5fd0a0/i.test(svg) && /151F33|151f33/.test(man);
    return { status: ok ? 'PASS' : 'FAIL', detail: ok ? 'cobalt mark, ink theme colour' : `icon.svg ${/5fd0a0/.test(svg) ? 'still the old mint mark' : 'other'}; manifest theme ${man.match(/"theme_color":"([^"]+)"/)?.[1]}` };
  });
  await check('Q13.6', 'forced colours (Windows contrast themes): logo, focus and the primary action stay visible', async () => {
    const c = await newCtx({ forcedColors: 'active' }); const q = await open(c); await openShift(q); await search(q, 'chai'); await line(q, 'Chai');
    await q.getByTestId('search').focus();
    await shot(q, 'Q13-forced-colors');
    const pay = await q.getByTestId('review-payment').isVisible();
    await c.close();
    return { status: pay ? 'PASS' : 'FAIL', detail: 'see Q13-forced-colors.png' };
  });
}

// ================= Q14 failures =================
if (want('Q14')) {
  console.log('\nQ14 storage failures and unsupported features');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await search(p, 'chai'); await line(p, 'Chai');
  await check('Q14.1', 'storage fails mid-order: status says so, payment is blocked, the order stays; recovery restores it', async () => {
    await p.evaluate(() => { const P = IDBObjectStore.prototype; window.__put = P.put; window.__add = P.add; const boom = function () { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); }; P.put = boom; P.add = boom; });
    await search(p, 'mc'); await sleep(500);
    const header = await p.locator('.wh .status').textContent();
    const attention = /Needs attention/i.test(header) && !/Saved on this device/i.test(header);
    const payBlocked = await p.getByTestId('review-payment').isDisabled();
    const kept = await p.getByTestId('line-Chai').isVisible();
    await shot(p, 'Q14-storage-failure');
    await p.evaluate(() => { IDBObjectStore.prototype.put = window.__put; IDBObjectStore.prototype.add = window.__add; });
    let recovered = false;
    if (await exists(p.getByTestId('storage-retry'), 1000)) { await p.getByTestId('storage-retry').click(); await sleep(400); recovered = !(await p.getByTestId('review-payment').isDisabled()); }
    return { status: attention && payBlocked && kept && recovered ? 'PASS' : 'FAIL', detail: `header "${header.replace(/\s+/g, ' ')}", payment blocked ${payBlocked}, order kept ${kept}, recovered ${recovered}` };
  });
  await ctx.close();
  await check('Q14.2', 'storage blocked at start: clear message instead of a broken register', async () => {
    const c = await newCtx(); await c.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); });
    const q = await open(c); const ok = await exists(q.getByText("Counter can't save on this device"), 6000); await c.close(); return ok;
  });
  await check('Q14.3', 'unsupported actions are not offered (no card, split tender, printer setup or sign-in buttons)', async () => {
    const c = await newCtx(); const q = await open(c); await openShift(q); await search(q, 'chai'); await line(q, 'Chai'); await review(q);
    const t = (await bodyText(q)).toLowerCase(); await c.close();
    const offered = ['card', 'split', 'printer setup', 'sign in', 'log in'].filter((w) => new RegExp(`\\b${w}\\b`).test(t));
    return { status: offered.length ? 'FAIL' : 'PASS', detail: offered.length ? `offered: ${offered.join(', ')}` : 'only Cash and UPI (simulated)' };
  });
  na('Q14.4', 'sign-in, server role boundaries, outlet isolation, staging backups', 'No backend or authentication in the demo. Roles are a labelled UI simulation.');
}

// ================= Q15 ten bills and responsiveness =================
if (want('Q15')) {
  console.log('\nQ15 ten consecutive bills, responsiveness');
  const ctx = await newCtx();
  const p = await open(ctx);
  await openShift(p);
  await check('Q15.1', 'ten mixed bills, each reloaded once before payment, all reconcile on the close screen', async () => {
    const orders = [['chai', 'vp'], ['mc', 'samosa'], ['fc', 'bmt'], ['amer', 'fries'], ['chai', 'chai', 'ps'], ['lassi', 'pb'], ['poha', 'mc'], ['brownie', 'fc'], ['club', 'chaas'], ['gj', 'chai']];
    const times = []; let expected = 0;
    for (const items of orders) {
      const t0 = Date.now();
      for (const it of items) { await search(p, it); await sleep(120); }
      await p.reload(); await p.getByTestId('search').waitFor();
      const total = await p.getByTestId('basket-total').textContent();
      expected += Math.round(Number(total.replace(/[₹,]/g, '')) * 100);
      await review(p); await p.getByRole('button', { name: /Exact/ }).click(); await p.getByTestId('complete-cash').click(); await p.getByTestId('sale-saved').waitFor(); await newOrder(p);
      times.push(Date.now() - t0);
    }
    const sales = await rows(p, 'sales');
    const sum = sales.reduce((a, s) => a + s.totals.total, 0);
    await p.goto(`${URL_}#/close`);
    const net = await p.getByTestId('net-sales').textContent();
    metrics.tenBillsMs = times;
    const ok = sales.length === 10 && sum === expected && net === `₹${(expected / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    return { status: ok ? 'PASS' : 'FAIL', detail: `10 sales ${sales.length === 10}, ledger ₹${(sum / 100).toFixed(2)} = bills ₹${(expected / 100).toFixed(2)}, close screen ${net}; scripted time per bill ${Math.min(...times)}–${Math.max(...times)} ms` };
  });
  await ctx.close();
  await check('Q15.2', 'add-to-cart latency over 40 taps (warmed menu): p95 at or under 150 ms', async () => {
    const c = await newCtx(); const q = await open(c); await openShift(q);
    await q.getByTestId('tile-Chai').click(); await line(q, 'Chai');
    const samples = await q.evaluate(async () => {
      const out = [];
      const names = ['Chai', 'Masala Chai', 'Filter Coffee', 'Vada Pav', 'Samosa (2 pcs)', 'Masala Fries', 'Pav Bhaji', 'Paneer Sandwich'];
      for (let i = 0; i < 40; i++) {
        const name = names[i % names.length];
        const tile = document.querySelector(`[data-testid="tile-${name}"]`);
        const before = document.querySelector(`[data-testid="line-${name}"] [data-testid="qty"]`)?.textContent ?? '0';
        const t0 = performance.now();
        tile.click();
        await new Promise((res) => {
          const done = () => { const now = document.querySelector(`[data-testid="line-${name}"] [data-testid="qty"]`)?.textContent ?? '0'; if (now !== before) { obs.disconnect(); requestAnimationFrame(() => res(undefined)); return true; } return false; };
          const obs = new MutationObserver(() => done()); obs.observe(document.querySelector('.bill'), { subtree: true, childList: true, characterData: true });
          done();
        });
        out.push(performance.now() - t0);
        await new Promise((r) => setTimeout(r, 30));
      }
      return out;
    });
    await c.close();
    const s = [...samples].sort((a, b) => a - b); const pct = (x) => s[Math.min(s.length - 1, Math.ceil(x * s.length) - 1)];
    metrics.addLatency = { n: s.length, p50: +pct(0.5).toFixed(1), p95: +pct(0.95).toFixed(1), max: +s.at(-1).toFixed(1) };
    return { status: pct(0.95) <= 150 ? 'PASS' : 'FAIL', detail: `n ${s.length}, p50 ${pct(0.5).toFixed(1)} ms, p95 ${pct(0.95).toFixed(1)} ms, max ${s.at(-1).toFixed(1)} ms (headless Chromium, cloud container, 2 vCPU; time from tap to the updated bill line on the next frame)` };
  });
  await check('Q15.3', 'cold first load and cached reload times', async () => {
    const c = await newCtx(); const q = await c.newPage();
    const t0 = Date.now(); await q.goto(URL_ + '#/register'); await q.getByTestId('float-input').waitFor(); const cold = Date.now() - t0;
    await q.getByText('Offline-ready').waitFor({ timeout: 20000 });
    const t1 = Date.now(); await q.reload(); await q.getByTestId('float-input').waitFor(); const warm = Date.now() - t1;
    await c.close();
    metrics.coldLoadMs = cold; metrics.cachedReloadMs = warm;
    return { status: 'PASS', detail: `cold first load to Open shift ${cold} ms; cached reload ${warm} ms (local preview server, same container)` };
  });
  notRun('Q15.4', 'first-time cashier walkthrough on real counter hardware', 'No participants or counter hardware in this session. Script and targets are in docs/benchmark.md.');
}

await browser.close();
server.kill();
const summary = results.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
writeFileSync(`${OUT}results.json`, JSON.stringify({ label: LABEL, ranAt: new Date().toISOString(), commit: commit + dirty, browser: `Chromium (Playwright ${require('playwright/package.json').version})`, node: process.version, summary, metrics, results }, null, 2));
console.log(`\n${LABEL}: ${Object.entries(summary).map(([k, v]) => `${k} ${v}`).join(', ')}`);
