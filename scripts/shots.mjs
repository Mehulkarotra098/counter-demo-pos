// Direct screenshots of the running production build: the register with the sample order at laptop and tablet
// sizes, the options drawer, checkout, the saved receipt, simulated UPI pending, the narrow-screen order sheet,
// a long bill, browser zoom, and the other screens. Usage: npm run build && npm run shots
//   SHOTS_DIR=… to write elsewhere (default docs/screens), SHOTS_DPR=1 for quick review captures.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4175;
const URL_ = `http://localhost:${PORT}/`;
// The automated checks use their own hidden restaurant, so they never touch the showcase ones.
const APP = `${URL_}r/e2e`;
const API = `${URL_}api/o/e2e/`;
const OUT = join(process.env.SHOTS_DIR ?? fileURLToPath(new URL('../docs/screens/', import.meta.url)), '/');
const DPR = Number(process.env.SHOTS_DPR ?? 2);
mkdirSync(OUT, { recursive: true });

// The production build on a throwaway local Postgres (never Neon).
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--port', String(PORT)], {
  stdio: 'ignore', env: { ...process.env, DATABASE_URL: '', POSTGRES_URL: '', COUNTER_PGLITE_DIR: join(mkdtempSync(join(tmpdir(), 'counter-shots-')), 'pg') },
});
for (let i = 0; i < 150; i++) { try { if ((await fetch(`${URL_}api/health`)).ok) break; } catch { /* wait */ } await sleep(200); }
/** Each capture starts from a clean demo, as a new browser profile did before the data moved to the server. */
const resetServer = () => fetch(`${API}rpc/resetDemo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ args: ['clean'] }) });
const browser = await chromium.launch();
const shot = async (p, name, opts = {}) => { await p.locator('.toast').first().waitFor({ state: 'detached', timeout: 6000 }).catch(() => {}); await p.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished.catch(() => {})))); await sleep(250); await p.screenshot({ path: `${OUT}${name}.png`, ...opts }); console.log(`  ${name}.png`); };

async function ctxAt(width, height, extra = {}) {
  await resetServer();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: DPR, ...extra });
  await ctx.addInitScript(() => { window.print = () => {}; });
  return ctx;
}
async function start(ctx, hash = '#/register') {
  const p = await ctx.newPage();
  await p.goto(APP + hash);
  await p.getByTestId('float-input').fill('2000');
  await p.getByTestId('open-shift').click();
  await p.getByTestId('search').waitFor();
  await p.evaluate(() => document.fonts.ready);
  return p;
}
const closeDialog = (p) => p.locator('dialog[open]').waitFor({ state: 'detached' });
async function add(p, q) { const s = p.getByTestId('search'); await s.fill(q); await s.press('Enter'); }
async function ringFixture(p, { stopAtDrawer = false } = {}) {
  await add(p, 'chai'); await p.getByTestId('line-Chai').waitFor(); await add(p, 'chai');
  await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [data-testid="qty"]')?.textContent === '2');
  await add(p, 'cc');
  await p.getByRole('button', { name: /Less ice/ }).click();
  if (stopAtDrawer) return;
  await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await sandwichWithNote(p);
}
async function sandwichWithNote(p) {
  await add(p, 'ps'); await p.getByTestId('line-Paneer Sandwich').waitFor();
  await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: /Edit options and note/ }).click();
  await p.getByRole('button', { name: 'Cut in half' }).click();
  await p.getByTestId('sheet-add').click(); await closeDialog(p);
  await p.getByTestId('line-Paneer Sandwich').getByText('“Cut in half”').waitFor();
  await p.getByTestId('search').fill('');
  await p.getByTestId('search').blur();
}

/** On narrow screens the bill lives in a sheet, so follow progress on the "View order" button instead. */
async function ringFixtureNarrow(p) {
  const items = (n) => p.getByTestId('view-order').getByText(`${n} items`).waitFor();
  await add(p, 'chai'); await p.getByTestId('view-order').getByText('1 item').waitFor(); await add(p, 'chai'); await items(2);
  await add(p, 'cc'); await p.getByRole('button', { name: /Less ice/ }).click(); await p.getByTestId('sheet-add').click(); await closeDialog(p); await items(3);
  await add(p, 'ps'); await items(4);
  await p.getByTestId('view-order').click();
  await p.locator('dialog[open]').getByTestId('line-Paneer Sandwich').getByRole('button', { name: /Edit options and note/ }).click();
  await p.getByRole('button', { name: 'Cut in half' }).click();
  await p.getByTestId('sheet-add').click();
  await p.locator('dialog[open]').getByText('“Cut in half”').waitFor();
}

try {
  // Laptop: empty, drawer, sample order, search, kitchen state, payment, receipt, UPI pending, long bill, other screens
  {
    const ctx = await ctxAt(1366, 768);
    const p = await start(ctx);
    await shot(p, 'laptop-01-register-empty');
    await ringFixture(p, { stopAtDrawer: true });
    await shot(p, 'laptop-02-options-drawer');
    await p.getByTestId('sheet-add').click(); await closeDialog(p);
    await sandwichWithNote(p);
    await shot(p, 'laptop-03-register-sample-order');
    await p.getByTestId('search').fill('cc');
    await shot(p, 'laptop-04-search-cc');
    await p.getByTestId('search').fill('');
    await p.keyboard.press('Control+Enter');
    await p.getByTestId('kitchen-state').waitFor();
    await shot(p, 'laptop-05-sent-to-kitchen');
    await p.keyboard.press('F8');
    await p.locator('dialog[open]').waitFor();
    await p.getByTestId('cash-input').fill('500');
    await p.getByTestId('change-due').getByText('₹69.50').waitFor();
    await shot(p, 'laptop-06-checkout-cash');
    await p.getByTestId('complete-cash').click();
    await p.getByTestId('sale-saved').waitFor();
    await p.getByTestId('print-receipt').click();
    await p.getByTestId('print-state').getByText(/^Print requested at/).waitFor();
    await shot(p, 'laptop-07-receipt-saved');
    await p.getByTestId('new-order').click(); await closeDialog(p);
    await add(p, 'mc'); await p.getByTestId('line-Masala Chai').waitFor();
    await p.keyboard.press('F8'); await p.locator('dialog[open]').waitFor();
    await p.getByRole('button', { name: 'UPI (simulated)' }).click();
    await p.getByTestId('start-upi').click();
    await p.getByTestId('upi-pending').waitFor();
    await shot(p, 'laptop-08-upi-pending');
    await p.getByTestId('sim-pay').click(); await p.getByTestId('confirm-upi').click();
    await p.getByTestId('sale-saved').waitFor();
    await p.getByTestId('new-order').click(); await closeDialog(p);
    for (const q of ['chai', 'mc', 'fc', 'amer', 'ps', 'vgs', 'bmt', 'club', 'vp', 'samosa', 'fries', 'pb', 'poha', 'brownie']) { await add(p, q); await sleep(150); }
    await p.getByTestId('search').fill(''); await p.getByTestId('search').blur();
    await shot(p, 'laptop-09-long-bill');
    const k = await ctx.newPage(); await k.goto(APP + '#/kitchen'); await k.getByTestId('kitchen').waitFor();
    await shot(k, 'laptop-10-kitchen');
    await k.goto(APP + '#/orders'); await k.locator('tbody tr').first().click(); await k.getByTestId('order-detail').waitFor();
    await shot(k, 'laptop-11-orders');
    await k.goto(APP + '#/close'); await k.getByTestId('counted').fill('2430.50');
    await shot(k, 'laptop-12-close-shift');
    await ctx.close();
  }
  // Tablet landscape with the sample order, the category overflow, and checkout
  {
    const ctx = await ctxAt(1024, 768, { hasTouch: true });
    const p = await start(ctx);
    await ringFixture(p);
    await shot(p, 'tablet-01-register-sample-order');
    await p.getByTestId('cat-more').click();
    await p.locator('#cat-more-list').waitFor();
    await shot(p, 'tablet-02-more-categories');
    await p.locator('#cat-more-list button').first().click();
    await p.keyboard.press('F8'); await p.locator('dialog[open]').waitFor();
    await p.getByRole('button', { name: 'Exact' }).click();
    await shot(p, 'tablet-03-checkout-exact');
    await ctx.close();
  }
  // Narrow portrait phone: View order button and the order sheet
  {
    const ctx = await ctxAt(390, 844, { hasTouch: true, isMobile: true });
    const p = await start(ctx);
    await ringFixtureNarrow(p);
    await shot(p, 'narrow-02-order-sheet');
    await p.locator('dialog[open]').getByRole('button', { name: 'Close order view' }).click();
    await closeDialog(p);
    await shot(p, 'narrow-01-view-order');
    await ctx.close();
  }
  // Browser zoom on a 1366×768 laptop: 150% ≈ 911×512 and 200% ≈ 683×384 CSS pixels
  for (const [w, h, name] of [[911, 512, 'zoom-150-register'], [683, 384, 'zoom-200-register']]) {
    const ctx = await ctxAt(w, h);
    const p = await start(ctx);
    if (w >= 860) await ringFixture(p); else { await ringFixtureNarrow(p); await p.locator('dialog[open]').getByRole('button', { name: 'Close order view' }).click(); await closeDialog(p); }
    await shot(p, name);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
