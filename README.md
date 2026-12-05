# Counter Demo

An original point-of-sale demo for Indian cafés and quick-service counters. It covers the whole path from the counter to the kitchen to closing the shift:

- **Register:** search by name, alias or initials, item options and notes, takeaway or dine-in, hold, discount
- **Kitchen queue:** one KOT per station, linked additions, cancellations and voids, updating live in a second tab
- **Payment:** cash with change due, or simulated UPI that is never counted while pending. **Check payment status** asks the (simulated) provider again; success, pending, no answer, failure, expiry, late and duplicate notifications are all handled
- **Receipts:** 58 / 80 mm previews, duplicate reprints
- **Orders:** void with an audit trail, linked cash refunds, recovery of the last sale
- **Shift close:** expected vs counted cash, variance with a required explanation, every open issue linked to its order, CSV exports
- **Menu:** CSV import that rejects bad files whole, sold-out toggles, item editing
- **Settings:** backup and restore, a clean start or a prefilled example day

It runs entirely in the browser, keeps working offline after the first load, and stores everything on the device in IndexedDB.

![Register with the sample order](docs/evidence/01-register-fixture.png)

## Demo status

| | |
|---|---|
| **What this is** | A working single-register demo with **synthetic data**. Every number on screen comes from a saved local ledger. |
| **What this is not** | It is not ready for real sales. There is no backend, no real payment provider, no fiscal invoice, and no tested printer. Roles and the manager PIN are UI only. Tax is a labelled **synthetic 5%**. |
| **Checks** | `npm run verify`: 46/46 unit and ledger tests, 21/21 contrast pairs, 82/82 browser checks on the production build, strict type check. QA matrix Q01–Q15: see [`docs/qa-report.md`](docs/qa-report.md). |
| **Scope** | **One outlet, one billing register (`R1`), one browser profile.** The kitchen screen is a second tab or window in the same browser profile. Multi-register and multi-device need the pilot backend described in [`docs/architecture.md`](docs/architecture.md). |
| **Deployment** | None. It runs locally. Public hosting, paid services, live billing and real accounts are separate decisions for the founder. |

**Who it's for (buyer and test profile):** the owner of a single-outlet café or QSR in the Mumbai area with one counter, a food and a drinks station, and 30–80 items, mostly takeaway. The test user is a cashier who may be new that week. They use a touchscreen in a rush and a keyboard when it's quiet. The full set of assumptions is in [`docs/assumptions.md`](docs/assumptions.md).

## Run it

You need Node 20 or newer (it was tested on Node 22) and npm.

```bash
npm install
npm run dev          # http://localhost:5173  (fast reload while editing)
```

To try it the way a café would use it, including offline mode, run the production build:

```bash
npm run build
npm run preview      # http://localhost:4173
```

To rerun from a fresh checkout and prove it still works:

```bash
git clone <your copy> counter-demo && cd counter-demo   # or unzip the source archive
npm ci
npx playwright install chromium    # once, for the browser checks
npm run verify       # type check → 46 unit tests → contrast → production build → 82 browser checks
npm run build && QA_LABEL=final node scripts/qa.mjs   # audit QA matrix Q01–Q15 → docs/qa/final
npm run shots        # optional: re-capture the screenshots in docs/screens (2x, from the running build)
```

Results are written to `docs/evidence/` (screenshots, `results.json`, sample CSV exports).

## Your first order

Open the app, enter an opening float of **₹2,000**, then ring up:

| Item | Price |
|---|---|
| 2 × Chai | ₹30 each |
| 1 × Cold Coffee (Regular) with **Less ice** | ₹160 + ₹0 |
| 1 × Paneer Sandwich with the note **"Cut in half"** | ₹190 |

This gives a subtotal of **₹410.00**, synthetic tax of **₹20.50** and a total of **₹430.50**. Take **₹500** cash and the change due is **₹69.50**. The receipt is `R1-000001`. When you close the shift, the expected cash is **₹2,430.50**.

## Five-minute walkthrough

1. **Open the shift (0:00).** Enter a float of ₹2,000 and choose *Open shift*. The *Sample order* bar under the menu shows the next step and ticks steps off as you go.
2. **Open the kitchen (0:20).** Open `#/kitchen` in a second tab or window and put it side by side with the register.
3. **Ring the order (0:40).**
   - Press `/` and type `chai`, then press Enter twice.
   - Type `cc` (the initials of Cold Coffee), press Enter, pick *Less ice*, then *Add*.
   - Type `ps`, press Enter, open *Options / note* on the sandwich and tap *Cut in half*.
4. **Send to kitchen (1:30).** Press `Ctrl+Enter`. The kitchen tab shows one ticket for Food and one for Drinks, with no reload. Tap *Start*, then *Ready*.
5. **Amend (2:00, optional).** Add another chai and send again. The kitchen gets a separate ticket marked *ADDED TO* and linked to the first one.
6. **Take payment (2:30).** Press `F8`, type `500`, and see change ₹69.50. Choose *Complete cash sale*. Then try *Print receipt* and switch between 58 and 80 mm. The app records "Print requested", never "printed".
7. **Try UPI (3:15).**
   - Start a new order and choose *Start simulated UPI*. The pending amount appears but is not counted.
   - Choose *Customer pays*, then *Confirm received*.
8. **Close the day (4:00).**
   - Go to *Close shift* and switch the role (top right) to *Rohan (demo manager)*.
   - Type the counted cash. If it differs from expected, the app asks why.
   - Close the shift, then choose *Export shift CSV* and *Export transactions CSV*.
9. **See a messy day (4:40).** Go to *Settings → Load example day* for a closed shift with a refund, a void and a −₹20 variance to explain.

Keyboard: `/` search · `↑ ↓` move · `Enter` add · `Shift+Enter` options and note · `Ctrl+Enter` send to kitchen · `F8` review payment. The demo manager PIN for discounts and voids is `2468`.

## Export, back up and reset

- **Exports:** *Close shift → Export shift CSV / Export transactions CSV*. Text that a spreadsheet could read as a formula is escaped.
- **Backup:** *Settings → Export backup (JSON)*. Restore it from the same screen. A restore replaces all data on this device.
- **Reset:** *Settings → Demo data*. Choose *Start clean* (empty ledger, sample menu) or *Load example day* (a prefilled closed shift). You must type `RESET`, and you are offered a backup first. A reset restarts receipt, ticket and token numbers.
- Data lives only in this browser profile. Clearing site data erases it. *Settings → Ask the browser to keep this data* requests persistent storage.

## Screenshots and design

Direct screenshots of the running build are in [`docs/screens/`](docs/screens): the register with the sample order at laptop (1366×768) and tablet (1024×768) sizes, the options drawer, cash checkout, the saved receipt, simulated UPI pending, a long bill, the phone order sheet, 150% and 200% browser zoom, kitchen, orders and shift close. The earlier 3D showcase was dropped in the UI redesign in favour of these flat screenshots.

Design system: warm-white canvas `#F7F6F2`, white surfaces, an ink rail `#151F33`, cobalt `#254AE4` only for selection, focus and the next action (Review payment is the only filled cobalt button in the bill), and saffron `#FFC857` only in the original flat food illustrations (`src/ui/components/art.tsx`). Instrument Sans is bundled locally; Noto Sans Devanagari (also bundled) supplies the ₹ sign and Hindi item names. Logo files and sizes: [`docs/assets.md`](docs/assets.md).

![Register with the sample order](docs/screens/laptop-03-register-sample-order.png)

## Docs

- [`docs/qa-report.md`](docs/qa-report.md): audit QA matrix, baseline vs final, fixes, blockers, timings
- [`docs/founder-qa.md`](docs/founder-qa.md): the eight founder questions answered with proof and release status
- [`docs/operating-notes.md`](docs/operating-notes.md): device, offline, UPI pending, storage failure and recovery steps
- [`docs/assets.md`](docs/assets.md): logo and icon manifest
- [`docs/benchmark.md`](docs/benchmark.md): sourced comparison with incumbent POS products, plus a side-by-side test script to run with a real café
- [`docs/architecture.md`](docs/architecture.md): diagrams marked as implemented demo vs designed pilot, money and tax rules, ledger invariants, offline design
- [`docs/roadmap.md`](docs/roadmap.md): phases, live-use gates, founder checklist, draft invitation, pilot offer
- [`docs/verification.md`](docs/verification.md): what was run, passed, blocked or skipped, and why
- [`docs/assumptions.md`](docs/assumptions.md): assumption log

## Project layout

```
src/domain   "Sovereign Engine" core with src/db/repo.ts: pure logic (money, tax, orders, kitchen deltas, search, CSV), unit tested
src/db       Dexie schema and transactional operations (repo.ts), seed, exports
src/ui       React screens (register, kitchen, orders, close, menu, settings), icons and illustrations
src/test     Vitest unit and ledger tests
scripts      e2e.mjs (browser checks), shots.mjs (screenshots), contrast.mjs (colour contrast)
docs         the documents above, plus evidence/ screenshots and results
```
