// Prints architecture.html (or the HTML file named second) to a PDF, with Playwright's Chromium.
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, '..', 'Counter-Demo-Architecture.pdf');
const input = process.argv[3] ?? 'architecture.html';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(join(here, input)).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: out, width: '297mm', height: '210mm', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log(out);
