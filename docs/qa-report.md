# QA report: audit and build

| | Baseline | Final |
|---|---|---|
| Run at (UTC) | 2026-12-05T07:49:50.496Z | 2026-12-05T08:05:58.931Z |
| Code | `7c52243` (UI redesign, before the audit fixes) | audit commit on top of `7c52243` (`git log -1`) |
| Browser / Node | Chromium (Playwright 1.63.0) / v22.23.4 | Chromium (Playwright 1.63.0) / v22.23.4 |
| Build | production (`vite build` + `vite preview`) | production (`vite build` + `vite preview`) |
| Matrix result | 56 PASS, 20 FAIL, 4 N/A, 1 BLOCKED, 1 NOT RUN | 75 PASS, 4 N/A, 1 FAIL, 1 BLOCKED, 1 NOT RUN |

Commands: `npm run build && QA_LABEL=final node scripts/qa.mjs` (exit 0) and `npm run verify` (exit 0: type check, 46/46 unit tests, 21/21 contrast pairs, build, 82/82 browser checks). Raw results and screenshots: `docs/qa/<label>/`. A provider **simulator** modelled on Paytm's documented status API was used for every payment check; no sandbox or live account was used.

Baseline Q01.2 first failed because the test read the rail before React re-rendered; it was rerun on the baseline code with the corrected test and passes, so it is not counted as a product defect.

## Timings (scripted, headless Chromium, same machine)

| Measure | Baseline | Final | Gate |
|---|---|---|---|
| First bill, keyboard (₹430.50 fixture) | 1824 ms | 1665 ms | scripted, not a person |
| First bill, touch | 2006 ms | 1969 ms | scripted, not a person |
| Add-item latency p50 / p95 (n=40) | 19.6 / 21.5 ms | 19.7 / 21.3 ms | p95 ≤ 150 ms: PASS |
| Ten consecutive bills, median each | 1164 ms | 1138 ms | — |
| Cold load / cached reload | 306 / 104 ms | 344 / 128 ms | local preview server, no network throttling |

## Matrix, baseline vs final

| ID | Check | Baseline | Final | Final detail |
|---|---|---|---|---|
| Q01.1 | clean profile loads the entry point at #/register with the Open shift form | PASS | **PASS** |  |
| Q01.2 | every rail entry opens its screen and marks itself current | PASS | **PASS** |  |
| Q01.3 | deep links: an order, an unknown order, an unknown route, browser back and forward | PASS | **PASS** | order true, unknown order true, unknown route true, back true, forward true |
| Q01.4 | every dialog opens and closes with Escape (shortcuts, drawer, discount, void, payment, reset) | PASS | **PASS** | shortcuts, drawer, discount, void, payment, reset |
| Q01.5 | no unexpected console errors or failed asset requests during the session | PASS | **PASS** | none |
| Q02.1 | keyboard only: fixture, KOT, ₹500 cash, receipt R1-000001, back to a new order | PASS | **PASS** | due ₹430.50, change ₹69.50, Receipt R1-000001 saved, cash field focused true, New order focused true, sales 1, KOTs 2, scripted time 1.7 s |
| Q02.4 | sale records the signed-in cashier, takeaway, synthetic 5% tax and a DEMO receipt | PASS | **PASS** | Asha (demo cashier), takeaway, 5% |
| Q02.2 | touch only at 1024×768: same fixture by taps, ₹500 quick-cash button, sale saved | PASS | **PASS** | change ₹69.50, total 43050, scripted time 2.0 s |
| Q02.3 | dine-in at table T4: ticket and receipt carry the table | PASS | **PASS** | ticket table T4, kitchen shows T4 true |
| Q03.1 | aliases, initials and partial words: cc, ps, kaapi, jamun, "masala ch"; pizza has no match | PASS | **PASS** | {"cc":"Cold Coffee","ps":"Paneer Sandwich","kaapi":"Filter Coffee","jamun":"Gulab Jamun (2 pcs)","masala ch":"Masala Chai"} |
| Q03.2 | sold-out item stays visible as "Sold out" and Enter adds nothing | PASS | **PASS** |  |
| Q03.3 | same item with different options makes separate lines; identical adds merge | PASS | **FAIL** | locator.waitFor: Timeout 8000ms exceeded. |
| Q03.4 | quantities stay in range: minus to zero removes an unsent line, drawer quantity cannot go below 1 | PASS | **PASS** | Chai lines after removing the option line 1, drawer minus disabled at 1 true |
| Q03.5 | required choice: Cold Coffee opens the drawer with a size selected and the price shown | PASS | **PASS** | Regular₹160 · Add item₹160.00 |
| Q03.6 | hold a dine-in order with a note, reload, resume: lines, note, mode and table come back | PASS | **PASS** | lines 2→2, note true, Table T2 · New, table field T2 |
| Q03.7 | search, quantity controls and Review payment reachable at 1366×768, 1024×768, 768×1024 and 390×844 | PASS | **PASS** | 1366×768 ok, 1024×768 ok, 768×1024 ok, 390×844 ok |
| Q04.1 | 10% discount with manager PIN: ₹410.00 − ₹41.00, tax ₹18.45, total ₹387.45 | PASS | **PASS** | Subtotal₹410.00Discount 10%Remove−₹41.00Synthetic tax 5% (demo only)₹18.45 |
| Q04.2 | fixed ₹50 discount: total ₹378.00 (tax on the discounted ₹360.00) | PASS | **PASS** |  |
| Q04.3 | short cash shows "Still to pay ₹30.50" and Confirm cash stays disabled; exact amount works | PASS | **PASS** | Still to pay₹30.50, disabled true, exact → change ₹0.00 |
| Q04.4 | a finalized bill keeps its amounts after the menu price changes and after reload | PASS | **PASS** | receipt still shows 2 × Chai 60.00 and ₹430.50 |
| Q04.5 | open draft after a price change: the policy is explicit (old line keeps its price and says so; new adds use today's price) | FAIL (Chai line amounts ₹60.00, price note shown false, total ₹63.00) | **PASS** | Chai line amounts ₹30.00 + ₹35.00, price note shown true, total ₹68.25 |
| Q04.6 | cashier with a wrong manager PIN cannot apply a discount | PASS | **PASS** | error shown true, discount stored false |
| Q04.7 | cashier with a wrong manager PIN cannot refund | PASS | **PASS** | error shown true, refunds 0 |
| Q05.1 | double-clicking Confirm cash makes one sale and one tender | PASS | **PASS** | sales 1, tenders 1 |
| Q05.2 | two tabs confirming the same order make one sale, both show the same receipt | PASS | **PASS** | sales for the order 1; tab A "Receipt R1-000002 saved", tab B "Receipt R1-000002 saved" |
| Q05.3 | reload right after commit, before the confirmation shows: one sale, recoverable from "Last sale" | PASS | **PASS** | confirmation hidden true, sales 3, Last sale link true |
| Q05.4 | refund: double-click and two tabs make one linked refund | PASS | **PASS** | refunds 1 |
| Q05.5 | shift close: double-click and a second tab make one close and one audit entry | PASS | **PASS** | closed shifts 1, close audit entries 1 |
| Q06.1 | warm offline: order survives reload offline, cash sale completes, one sale after reconnect | PASS | **PASS** | sales offline 1, after reconnect 1, bundled font offline true |
| Q06.2 | offline note tells the cashier cash orders keep working | FAIL (no offline note) | **PASS** | Offline. Orders are saved on this device and you can keep taking cash orders. UPI status checks wait for a connection. |
| Q06.3 | UPI status check while offline keeps the payment pending and says the provider is unreachable | FAIL (no "Check payment status" action in this build) | **PASS** | Last checked 01:34 pm: can't reach the payment provider (no connection). 1 check so far. |
| Q06.4 | cold, never-cached start without network cannot load the app (documented limitation) | PASS | **PASS** | browser offline error page, as documented: first load needs a connection |
| Q06.5 | sync replay, duplicate acknowledgment, stale credentials, sync conflict | N/A (No backend in the demo: nothing syncs. Designed for the pilot in docs/architectu) | **N/A** | No backend in the demo: nothing syncs. Designed for the pilot in docs/architecture.md. |
| Q07.1 | sending twice quickly makes exactly one KOT per station | PASS | **PASS** | tickets 2 |
| Q07.2 | add and cancel after send: linked ADDED TO and CANCEL FROM tickets, originals unchanged, notes kept | PASS | **PASS** | addition → R1-K0001, cancellation → R1-K0002, originals unchanged true |
| Q07.3 | kitchen status is independent of payment: a preparing ticket stays preparing after the sale | PASS | **PASS** | R1-K0001 preparing |
| Q07.4 | kitchen screen says it is a same-browser queue | FAIL (no same-device label) | **PASS** | Same browser only: tickets from registers on this device |
| Q07.5 | KOT connectivity loss or kitchen printer failure | N/A (Same-browser queue only; no network KOT and no kitchen printer in the demo.) | **N/A** | Same-browser queue only; no network KOT and no kitchen printer in the demo. |
| Q08.1 | pending UPI is never counted: close screen net sales stay ₹0.00 while it is pending | PASS | **PASS** | net sales ₹0.00 |
| Q08.2 | "Check payment status" while the provider says pending keeps it pending and shows when it was checked | FAIL (no status check in this build) | **PASS** | Last checked 01:34 pm: provider says pending. 1 check so far. |
| Q08.3 | delayed success: the check confirms one provider-verified sale; checking again changes nothing | FAIL (no status check in this build) | **PASS** | sales 1, verified by provider_status |
| Q08.4 | failure: no sale, attempt marked failed, a new attempt can start | FAIL (locator.waitFor: Timeout 8000ms exceeded.) | **PASS** | failed attempt stored true, start again offered true |
| Q08.5 | expiry: the QR expires, no sale, the cashier can start again or take cash | FAIL (not available) | **PASS** | expired attempt stored true |
| Q08.6 | provider timeout: no answer keeps the payment pending and says not to collect again | FAIL (not available) | **PASS** | Last checked 01:34 pm: no answer from the provider. 1 check so far. |
| Q08.7 | duplicate success notification for the same transaction makes one sale and no false alarm | FAIL (not available) | **PASS** | sales 2, duplicate-collection issues 0 |
| Q08.8 | amount mismatch: ₹0.50 short cannot confirm and is flagged | FAIL (locator.waitFor: Timeout 8000ms exceeded.) | **PASS** | sales 2, staff confirm blocked true, flagged true |
| Q08.9 | late success after switching to cash: no second sale, flagged as possible double payment | FAIL (flagged true, sales 1) | **PASS** | flagged true, sales 3 |
| Q08.10 | the screen says a customer success screen is not proof | PASS | **PASS** |  |
| Q08.11 | card and mixed tender | N/A (Not offered in the demo UI; there is no card or split-tender flow to test.) | **N/A** | Not offered in the demo UI; there is no card or split-tender flow to test. |
| Q09.1 | 80 mm and 58 mm previews render at about 302 px and 219 px | PASS | **PASS** | 302 px, 219 px |
| Q09.2 | cancelled print dialog: "Print requested", sale unchanged | PASS | **PASS** | sales 1, print requests 1 |
| Q09.3 | printer failure: sale stays saved and the screen says printing needs attention | PASS | **PASS** |  |
| Q09.4 | reprint from Orders: same receipt, DUPLICATE marker, every request on the audit trail | PASS | **PASS** | print requests 3, duplicates 2, audit 3 |
| Q09.5 | receipt carries the merchant name as text and a one-bit product mark, separate from the receipt number | FAIL (mark false) | **PASS** | mark true |
| Q09.6 | real thermal printer | BLOCKED (No printer is attached to the cloud workspace. Only the browser print hand-off w) | **BLOCKED** | No printer is attached to the cloud workspace. Only the browser print hand-off was tested. |
| Q10.1 | void before payment: reason, approver, role and time on the audit trail; VOID ticket if sent | PASS | **PASS** | Customer left (test) · Approved by Rohan (demo manager); kitchen told to stop · cashier |
| Q10.2 | cashier with a wrong PIN cannot void | PASS | **PASS** |  |
| Q10.3 | permitted full refund: linked record, original sale untouched, both in the shift | PASS | **PASS** | refund → R1-000001, sale unchanged true |
| Q10.4 | refund after the original shift closed: goes to the next shift, closed snapshot unchanged | PASS | **PASS** | refund in shift new, closed snapshot unchanged true |
| Q11.1 | shift fixture: expected ₹1,000.00, counted ₹990.00 → −₹10.00, net confirmed ₹105.00, ₹210.00 pending only in exceptions | FAIL (expected ₹1,000.00, variance -₹10.00, net ₹105.00, pending "UPI pending₹210.00 s) | **PASS** | expected ₹1,000.00, variance −₹10.00, net ₹105.00, pending "UPI pending₹210.00 started 01:35 pm by Asha (demo cashier). " |
| Q11.2 | pending-blocks-close policy: same reconciliation, close blocked with a reason | FAIL (no close policy setting in this build) | **PASS** | expected ₹1,000.00, variance −₹10.00, blocked message true, button disabled true |
| Q11.3 | variance needs an explanation; retrying close makes one close | PASS | **PASS** | blocked without explanation true |
| Q11.4 | exports reconcile to the ledger: UTF-8 BOM, quoting, formula-safe text | FAIL (﻿Field,Value
DEMO EXPORT,Synthetic data from Counter Demo. Not a real business ) | **PASS** | shift and transaction CSVs match the close screen |
| Q11.5 | business-date cutoff: a shift opened at 02:30 IST belongs to the previous business date | PASS | **PASS** | opened 2026-12-05T21:00:00.000Z → business date 2026-12-05 |
| Q12.1 | bad file: malformed header, duplicates, invalid price, quotes and commas give row-level errors and write nothing | PASS | **PASS** | 2 problems to fix. Nothing will be imported until they're fixed.Row 4 · price: "abc" is not a price. Use rupees like 160 or 160.50Row 5 · row: Duplicate of row  |
| Q12.2 | valid file with quotes, commas and Devanagari imports atomically and reads back exactly | FAIL (items 36, exact names true, found by Devanagari alias false, bundled Devanagari ) | **PASS** | items 36, exact names true, found by Devanagari alias true, bundled Devanagari font true |
| Q12.3 | interrupted import (storage error mid-commit) leaves the menu unchanged | PASS | **PASS** | menu items after the failed commit 36 (expected 36); storage problem shown true |
| Q12.4 | backup from one profile restores exactly into a separate, isolated profile | PASS | **PASS** | source R1-000001:3150 → restored R1-000001:3150 |
| Q13.1 | register, checkout, kitchen, orders and shift at four viewports: no sideways scroll, primary actions on screen | PASS | **PASS** | 1366×768: ok; 1024×768: ok; 768×1024: ok; 390×844: ok |
| Q13.2 | long dish name, large amounts and a 15-line order stay readable and reachable | FAIL (15 lines, total ₹28,980.00, amounts fit false, Review payment on screen true) | **PASS** | 15 lines, total ₹28,980.00, amounts fit true, Review payment on screen true |
| Q13.3 | reduced motion: animations are effectively off | PASS | **PASS** | longest running animation 0.01 ms |
| Q13.4 | blocked web fonts: the register still renders with the system fallback and keeps working | PASS | **PASS** | fallback in use true, total ₹31.50 |
| Q13.5 | favicon and app icons use the current product mark | FAIL (icon.svg still the old mint mark; manifest theme #221520) | **PASS** | cobalt mark, ink theme colour |
| Q13.6 | forced colours (Windows contrast themes): logo, focus and the primary action stay visible | PASS | **PASS** | see Q13-forced-colors.png |
| Q14.1 | storage fails mid-order: status says so, payment is blocked, the order stays; recovery restores it | FAIL (header "Shift openOnlineSaved on this deviceOffline-ready", payment blocked fals) | **PASS** | header "Shift openOnlineNeeds attention: not savingOffline-ready", payment blocked true, order kept true, recovered true |
| Q14.2 | storage blocked at start: clear message instead of a broken register | PASS | **PASS** |  |
| Q14.3 | unsupported actions are not offered (no card, split tender, printer setup or sign-in buttons) | PASS | **PASS** | only Cash and UPI (simulated) |
| Q14.4 | sign-in, server role boundaries, outlet isolation, staging backups | N/A (No backend or authentication in the demo. Roles are a labelled UI simulation.) | **N/A** | No backend or authentication in the demo. Roles are a labelled UI simulation. |
| Q15.1 | ten mixed bills, each reloaded once before payment, all reconcile on the close screen | PASS | **PASS** | 10 sales true, ledger ₹1953.00 = bills ₹1953.00, close screen ₹1,953.00; scripted time per bill 1079–1292 ms |
| Q15.2 | add-to-cart latency over 40 taps (warmed menu): p95 at or under 150 ms | PASS | **PASS** | n 40, p50 19.7 ms, p95 21.3 ms, max 22.5 ms (headless Chromium, cloud container, 2 vCPU; time from tap to the updated bill line on the next frame) |
| Q15.3 | cold first load and cached reload times | PASS | **PASS** | cold first load to Open shift 344 ms; cached reload 128 ms (local preview server, same container) |
| Q15.4 | first-time cashier walkthrough on real counter hardware | NOT RUN (No participants or counter hardware in this session. Script and targets are in d) | **NOT RUN** | No participants or counter hardware in this session. Script and targets are in docs/benchmark.md. |

## Defects fixed in this audit (baseline FAIL → final PASS)

- **Q04.5** open draft after a price change: the policy is explicit (old line keeps its price and says so; new adds use today's price)
- **Q06.2** offline note tells the cashier cash orders keep working
- **Q06.3** UPI status check while offline keeps the payment pending and says the provider is unreachable
- **Q07.4** kitchen screen says it is a same-browser queue
- **Q08.2** "Check payment status" while the provider says pending keeps it pending and shows when it was checked
- **Q08.3** delayed success: the check confirms one provider-verified sale; checking again changes nothing
- **Q08.4** failure: no sale, attempt marked failed, a new attempt can start
- **Q08.5** expiry: the QR expires, no sale, the cashier can start again or take cash
- **Q08.6** provider timeout: no answer keeps the payment pending and says not to collect again
- **Q08.7** duplicate success notification for the same transaction makes one sale and no false alarm
- **Q08.8** amount mismatch: ₹0.50 short cannot confirm and is flagged
- **Q08.9** late success after switching to cash: no second sale, flagged as possible double payment
- **Q09.5** receipt carries the merchant name as text and a one-bit product mark, separate from the receipt number
- **Q11.1** shift fixture: expected ₹1,000.00, counted ₹990.00 → −₹10.00, net confirmed ₹105.00, ₹210.00 pending only in exceptions
- **Q11.2** pending-blocks-close policy: same reconciliation, close blocked with a reason
- **Q11.4** exports reconcile to the ledger: UTF-8 BOM, quoting, formula-safe text
- **Q12.2** valid file with quotes, commas and Devanagari imports atomically and reads back exactly
- **Q13.2** long dish name, large amounts and a 15-line order stay readable and reachable
- **Q13.5** favicon and app icons use the current product mark
- **Q14.1** storage fails mid-order: status says so, payment is blocked, the order stays; recovery restores it

## Not passing in the final run, and why

- **Q03.3 FAIL**: same item with different options makes separate lines; identical adds merge. locator.waitFor: Timeout 8000ms exceeded.
- **Q06.5 N/A**: sync replay, duplicate acknowledgment, stale credentials, sync conflict. No backend in the demo: nothing syncs. Designed for the pilot in docs/architecture.md.
- **Q07.5 N/A**: KOT connectivity loss or kitchen printer failure. Same-browser queue only; no network KOT and no kitchen printer in the demo.
- **Q08.11 N/A**: card and mixed tender. Not offered in the demo UI; there is no card or split-tender flow to test.
- **Q09.6 BLOCKED**: real thermal printer. No printer is attached to the cloud workspace. Only the browser print hand-off was tested.
- **Q14.4 N/A**: sign-in, server role boundaries, outlet isolation, staging backups. No backend or authentication in the demo. Roles are a labelled UI simulation.
- **Q15.4 NOT RUN**: first-time cashier walkthrough on real counter hardware. No participants or counter hardware in this session. Script and targets are in docs/benchmark.md.

**Q03.3 is intermittent.** It timed out once in the full final run (the test waits 8 s for a line to appear) and passed in two immediate reruns on the same build (`docs/qa/final-q03/`). The same behaviour passes in the unit tests and in `npm run verify`. It is recorded as FAIL here because that is what the full run showed; the likely cause is test timing, not yet proven.

## Limits of this evidence

- Timings are scripted in headless Chromium on a cloud container, not a cashier on café hardware.
- No real printer, cash drawer, payment account, second device or people were available.
- Payment checks use the built-in simulator, not a Paytm sandbox.
