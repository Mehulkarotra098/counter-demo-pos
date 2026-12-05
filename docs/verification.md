> **Latest run (audit, 5 Dec 2026):** `npm run verify` passes with 46/46 unit tests, 21/21 contrast pairs and 82/82 browser checks; the Q01–Q15 audit matrix is in [`qa-report.md`](qa-report.md). The sections below are from the earlier build and are kept for history.

# Verification results

Run on 5 December 2026 in a Linux cloud workspace (2 CPU cores) with Node 22.23.4 and headless Chromium from Playwright 1.63.0. All of the browser checks run against the production build served by `vite preview`, not the dev server.

Rerun everything with one command:

```bash
npm run verify   # typecheck → unit tests → contrast → production build → browser checks
```

## Summary

| Step | Command | Result |
|---|---|---|
| Type check (strict, `noUncheckedIndexedAccess`) | `npm run typecheck` | Passed, 0 errors |
| Unit and ledger tests (Vitest, fake IndexedDB) | `npm test` | **30 / 30 passed**, in 3 files |
| Production build (PWA, service worker, precache) | `npm run build` | Passed |
| Colour contrast of the design tokens | `npm run contrast` | **21 / 21 pairs pass** WCAG 2.2 AA (table below) |
| Browser checks (Playwright, 8 flows) | `npm run e2e` | **82 / 82 passed** after the UI redesign (48 workflow checks + 34 redesign checks) |
| Accessibility scans (axe-core 4.10.2, WCAG 2.0–2.2 A/AA rules) | inside `npm run e2e` | **0 violations** in 13 real screen states (`docs/evidence/axe.json`) |
| Fresh checkout (unzip source → `npm ci` → `npm run verify`) | in a new empty folder | Passed: 30/30, contrast, build, 82/82 |
| Lost or duplicate financial records | Asserted by raw IndexedDB counts in flows 1, 3, 4 and 6 | **None found** |

Raw results are in `docs/evidence/results.json`, the screenshots are `docs/evidence/01–14*.png`, and the CSV exports produced by flow 1 are `docs/evidence/export-*.csv`.

Each browser check counts records straight from IndexedDB, without going through the app's code, so a passing UI cannot hide a duplicate sale.

## Unit and ledger tests (30)

**Money and tax** (`src/test/money-tax.test.ts`)
- Canonical fixture:
  - 2 chai at ₹30, cold coffee at ₹160 with Less ice (₹0), paneer sandwich at ₹190
  - subtotal ₹410, synthetic 5% tax ₹20.50, total ₹430.50, change ₹69.50 from ₹500
- Rounds half up. Largest-remainder allocation always sums to the total.
- Exclusive and inclusive tax, with rounding once per rate group.
- Percentage and fixed discounts with residual paise allocated deterministically. A fixed discount is capped at the subtotal.
- Mixed tax rates are grouped and taxed per rate.
- Parsing of what cashiers type.

**Search and CSV** (`src/test/search-csv.test.ts`)
- Sample menu has 30+ valid items.
- Alias, initials and partial-word search work. Sold-out items stay visible, and a missing item is reported as missing.
- Header mapping. Bad headers, prices and duplicates are rejected.
- Formula escaping. Quoted fields are parsed correctly.

**Ledger** (`src/test/ledger.test.ts`)
- A repeated checkout (same operation, new operation, or parallel calls) never creates a second sale.
- A reused operation ID with a different payload is rejected.
- Short cash or an empty order is refused with nothing written.
- One KOT is created per station, then linked additions and cancellations.
- A void tells the kitchen and keeps the audit trail. A sold-out item is blocked.
- Pending UPI never counts. A merchant record with the wrong amount is refused. A late UPI after a cash fallback is flagged, not turned into a second sale.
- A refund is a linked record and the original is untouched.
- The shift closes once and needs an explanation for any variance. A later refund needs an open shift.
- Import is atomic, and a backup restores exactly. The example day is coherent.

## Browser checks (48), mapped to section 7 of the brief

### 1. Laptop 1366×768, keyboard only: sample order → kitchen → cash → receipt → close → export (13 checks)
- The basket shows ₹430.50.
- A second tab on the kitchen screen updates live without a reload.
- Exactly one KOT is created per station.
- Change due shows ₹69.50 before commit. The sale is saved as `R1-000001`.
- The browser print dialog is stubbed and treated as cancelled. One print request is recorded and the sale is unaffected.
- The 58 mm preview is narrower than the 80 mm one.
- Expected cash shows ₹2,430.50 and variance ₹0.00. The shift closes once.
- The shift CSV reconciles (net 430.50, expected 2430.50, variance 0.00). The transactions CSV holds the one sale.
- No page errors.

### 2. Tablet 1024×768, touch (4 checks)
- The review-payment button is visible without scrolling.
- Menu tiles are at least 44×44 px.
- The basket is correct (₹262.50) and the touch checkout completes.

### 3. Offline (5 checks)
- The app says "Offline-ready" only after the service worker finishes caching.
- With the network cut, a reload loads the app shell and fonts from cache and restores the open cart.
- The cash sale completes offline and is still there exactly once after a second offline reload.
- Back online, there is still one sale. **The demo uses local persistence only.** There is no backend, so pilot replay and duplicate acknowledgments were **not tested** (see below).

### 4. Duplicate and interruption (6 checks)
- A double click gives one sale and one tender.
- Two tabs completing the same order still give one sale.
- A test hook stops the app after the commit and before the confirmation. After a reload the sale exists once, the register offers "Last sale R1-000003", and reopening the order shows Paid with its receipt.

### 5. Amend, sold out, void, refund (9 checks)
- The kitchen shows linked ADDED TO and CANCEL FROM tickets.
- A sold-out item is shown as Sold out and cannot be added. A missing item says "No item matches".
- A void creates a VOID ticket, and the audit trail shows the reason.
- A refund is a linked record and the original sale is kept. The close screen nets them to ₹0.00.

### 6. Simulated UPI (4 checks)
- A pending UPI payment appears as an issue and is not counted in any total.
- Staff confirmation completes one sale.
- A late UPI "success" after a cash fallback creates no second sale and is flagged as a possible double payment.

### 7. Import, export and failure states (7 checks)
- Missing columns, bad prices and duplicate items are reported, and commit is disabled. Nothing is written: the menu stays at 33 items.
- A valid file imports atomically (34 items).
- Formula-like text is escaped in the CSV.
- The Orders screen shows an empty state.
- Blocked storage shows a clear message instead of a broken register.

### 8. Redesigned register (34 checks, added with the UI redesign)
- Laptop 1366×768: four product columns, bill 382 px wide, tiles 90 px tall, quantity buttons 44×44 px, search, total and Review payment visible with no page scroll.
- Review payment is the only filled cobalt button in the bill. Every category fits at laptop width, so there is no More control.
- Adding an item is announced through a polite live region.
- Options drawer opens on the right edge with the required size focused. Escape closes it, adds nothing, and returns focus to search.
- Hold then Resume brings the order back with options and note intact (₹430.50, 2 chai).
- Payment opens with the cash field focused. A thrown print error shows "Sale saved, but printing needs attention" and the sale exists once.
- Long bill (14 lines): lines scroll inside the bill, the total and Review payment stay visible, the page does not scroll.
- Tablet 1024×768: three columns, bill 336 px, search, quantities and Review payment reachable without page scroll. Hidden categories open from a labelled "More (5)" control by keyboard, and the chosen one stays on screen selected.
- Phone 390×844: no sideways scroll. A persistent "View order · ₹231.00" button opens the order as a sheet, and closing and reopening keeps the draft. Item options open as a bottom sheet.
- Browser zoom: at 150% (911×512) the total and Review payment are still visible. At 200% (683×384) the page scrolls normally, nothing is cut off sideways, and View order stays reachable.
- axe-core finds no violations on: open shift, empty register, sample order, options drawer, payment, sale saved, kitchen, orders, close shift, tablet register and the phone order sheet.

### Colour contrast of the tokens (`npm run contrast`)
| Pair | Foreground | Background | Ratio | Needs | Result |
|---|---|---|---|---|---|
| Ink text on Surface | `#182235` | `#FFFFFF` | 15.92:1 | 4.5:1 | Pass |
| Ink text on Canvas | `#182235` | `#F7F6F2` | 14.72:1 | 4.5:1 | Pass |
| Muted ink on Surface | `#526078` | `#FFFFFF` | 6.36:1 | 4.5:1 | Pass |
| Muted ink on Canvas | `#526078` | `#F7F6F2` | 5.88:1 | 4.5:1 | Pass |
| On rail (active) on Rail | `#E7EDFA` | `#151F33` | 14.03:1 | 4.5:1 | Pass |
| On rail, inactive labels (#B6C0D4) on Rail | `#B6C0D4` | `#151F33` | 9.00:1 | 4.5:1 | Pass |
| White on Cobalt (primary button) | `#FFFFFF` | `#254AE4` | 6.61:1 | 4.5:1 | Pass |
| White on Deep cobalt (hover/pressed) | `#FFFFFF` | `#1B39BE` | 8.84:1 | 4.5:1 | Pass |
| Cobalt text on Pale cobalt (selected) | `#254AE4` | `#ECF0FF` | 5.81:1 | 4.5:1 | Pass |
| Ink on Saffron | `#182235` | `#FFC857` | 10.35:1 | 4.5:1 | Pass |
| Green ink on green background | `#1B6948` | `#EAF6EF` | 5.99:1 | 4.5:1 | Pass |
| Amber ink on amber background | `#855000` | `#FFF2D6` | 6.02:1 | 4.5:1 | Pass |
| Red ink on red background | `#A9272B` | `#FDECEE` | 6.11:1 | 4.5:1 | Pass |
| Red text on Surface (risky action) | `#A9272B` | `#FFFFFF` | 6.97:1 | 4.5:1 | Pass |
| Disabled label on disabled fill (exempt, shown for reference) | `#5F6B80` | `#EDEFF3` | 4.68:1 | 4.5:1 | Pass |
| Control border on Surface | `#7B889D` | `#FFFFFF` | 3.59:1 | 3:1 | Pass |
| Control border on Canvas | `#7B889D` | `#F7F6F2` | 3.32:1 | 3:1 | Pass |
| Cobalt focus ring on Surface | `#254AE4` | `#FFFFFF` | 6.61:1 | 3:1 | Pass |
| Cobalt focus ring on Canvas | `#254AE4` | `#F7F6F2` | 6.11:1 | 3:1 | Pass |
| Cobalt selection border on Pale cobalt | `#254AE4` | `#ECF0FF` | 5.81:1 | 3:1 | Pass |
| White focus ring on Rail | `#FFFFFF` | `#151F33` | 16.46:1 | 3:1 | Pass |

axe-core also checks the contrast of every rendered state above, including disabled, selected and pending states.

Screenshots of these states, captured from the running build at 2×, are in `docs/screens/`.

## Run, blocked or skipped

| Item from the brief | Status | Reason |
|---|---|---|
| Type check, unit tests, build, browser routes above | **Run, passed** | See above. |
| Canceled print dialog does not change payment state | **Run, passed** | `window.print` is stubbed in the test. A real OS print dialog cannot be driven headless. |
| Pilot replay and duplicate acknowledgments | **Skipped** | There is no backend in the demo. This is designed in `docs/architecture.md` and must be tested when the outlet API exists. |
| Real thermal printer test | **Blocked** | There is no printer in the cloud workspace. Only the browser print preview was checked. This is a live-use gate. |
| Real UPI / payment provider | **Skipped by design** | The demo only simulates UPI. No provider account was created and no money was moved. |
| Human usability targets (4 of 5 cashiers unassisted, median ≤30 s three-line order, owner explains the variance in under 2 min) | **Not measured** | No people were tested. These are targets, not results. `docs/benchmark.md` has the script to measure them with a real café. |
| Incumbent comparison (Petpooja, Restroworks, Gofrugal, etc.) | **Not measured** | Needs hands-on sessions with equal practice time. The script is in `docs/benchmark.md`. |
| Restore evidence on a second device, tenant isolation, verified roles, approved tax profile | **Not applicable to the demo** | These are live-use gates (see `docs/roadmap.md`). In the demo, roles are UI only and tax is synthetic. |
| Safari / Firefox / real Android tablet | **Not run** | Only Chromium was available. |
| Human first-time cashier test of the redesign (4 of 5 unassisted, median time) | **Not measured** | No people were tested. The redesign has only been checked by automated layout, keyboard and accessibility checks. |
| Real screen reader (NVDA, VoiceOver, TalkBack) | **Not run** | axe-core checks roles, names and contrast, but a person with a screen reader has not used it. |

## Release gate

One lost or duplicate financial record fails the release. **None were found in any run of the demo.** This shows that the demo works. It does not make the product ready for real sales: the live-use gates above remain open.
