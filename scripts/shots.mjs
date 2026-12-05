// Captures real screens from the running production build for the product preview.
// Step 1 (needs a build): writes public/showcase/{register,kitchen,payment,receipt,close}.png from a live run of the sample order.
// Step 2 (run after rebuilding so the images are bundled): `node scripts/shots.mjs preview` writes
// docs/evidence/preview-3d.png and docs/evidence/preview-flat.png from #/showcase.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4175;
const URL_ = `http://localhost:${PORT}/`;
const OUT = new URL('../public/showcase/', import.meta.url).pathname;
const EV = new URL('../docs/evidence/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
mkdirSync(EV, { recursive: true });
const mode = process.argv[2] ?? 'screens';

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* wait */ } await sleep(200); }
const browser = await chromium.launch();

try {
  if (mode === 'preview') {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(URL_ + '#/showcase');
    await p.locator('.sc-stage img').first().waitFor({ timeout: 15000 });
    await p.waitForFunction(() => [...document.images].length >= 3 && [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    await sleep(400);
    await p.screenshot({ path: `${EV}preview-3d.png` });
    await p.goto(URL_ + '#/showcase?flat=1');
    await p.reload();
    await p.locator('.sc-flat img').first().waitFor({ timeout: 15000 });
    await p.waitForFunction(() => [...document.images].length > 0 && [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    await p.screenshot({ path: `${EV}preview-flat.png`, fullPage: true });
    console.log('wrote docs/evidence/preview-3d.png and preview-flat.png');
  } else {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { window.print = () => {}; });
    const p = await ctx.newPage();
    await p.goto(URL_ + '#/register');
    const kitchen = await ctx.newPage();
    await kitchen.goto(URL_ + '#/kitchen');
    await p.bringToFront();
    await p.getByTestId('float-input').fill('2000');
    await p.getByTestId('open-shift').click();
    const s = p.getByTestId('search');
    await s.waitFor();
    const add = async (q) => { await s.fill(q); await s.press('Enter'); };
    const closeDialog = () => p.locator('dialog[open]').waitFor({ state: 'detached' });
    await add('chai'); await p.getByTestId('line-Chai').waitFor(); await add('chai');
    await p.waitForFunction(() => document.querySelector('[data-testid="line-Chai"] [aria-label^="Quantity"]')?.textContent === '2');
    await add('cc');
    await p.getByRole('button', { name: /Less ice/ }).click();
    await p.getByTestId('sheet-add').click(); await closeDialog();
    await add('ps'); await p.getByTestId('line-Paneer Sandwich').waitFor();
    await p.getByTestId('line-Paneer Sandwich').getByRole('button', { name: 'Options / note' }).click();
    await p.getByRole('button', { name: 'Cut in half' }).click();
    await p.getByTestId('sheet-add').click(); await closeDialog();
    await p.getByTestId('line-Paneer Sandwich').getByText('“Cut in half”').waitFor();
    await s.fill('');
    const dismiss = p.getByRole('button', { name: 'Dismiss guide' });
    if (await dismiss.count()) { await dismiss.click(); await dismiss.waitFor({ state: 'detached' }); }
    await p.screenshot({ path: `${OUT}register.png` });

    await p.waitForFunction(() => !document.querySelector('[data-testid="send-kitchen"]')?.hasAttribute('disabled'));
    await p.keyboard.press('Control+Enter');
    await kitchen.getByText('Cut in half').waitFor({ timeout: 8000 });
    await kitchen.bringToFront();
    await sleep(300);
    await kitchen.screenshot({ path: `${OUT}kitchen.png` });
    await p.bringToFront();

    await p.waitForFunction(() => !document.querySelector('[data-testid="review-payment"]')?.hasAttribute('disabled'));
    await p.keyboard.press('F8');
    await p.locator('dialog[open]').waitFor();
    await p.getByTestId('cash-input').fill('500');
    await p.getByTestId('change-due').getByText('₹69.50').waitFor();
    await p.screenshot({ path: `${OUT}payment.png` });

    await p.getByTestId('complete-cash').click();
    await p.getByTestId('sale-saved').waitFor();
    await p.locator('.receipt-wrap .receipt').first().screenshot({ path: `${OUT}receipt.png` });
    await p.getByTestId('new-order').click();

    await p.goto(URL_ + '#/close');
    await p.getByTestId('counted').fill('2430.50');
    await p.getByTestId('variance').getByText('₹0.00').waitFor();
    await p.screenshot({ path: `${OUT}close.png` });
    console.log('wrote public/showcase/{register,kitchen,payment,receipt,close}.png');
  }
} finally {
  await browser.close();
  server.kill();
}
