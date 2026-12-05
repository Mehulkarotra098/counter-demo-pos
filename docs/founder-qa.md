# Founder Q&A and release status

Short answers to the eight questions, each pointing at its proof. Matrix IDs (Q01.1 …) refer to [`qa-report.md`](qa-report.md); raw results and screenshots are in `docs/qa/final/` (after the fixes) and `docs/qa/baseline/` (before). All data is synthetic. Every payment check used the built-in **simulator**, not a Paytm sandbox or live account.

**Release status: working demo, not ready for real sales.** It is tested on a production build on one browser profile. It still needs a real payment account, printer, tax setup and people testing before a live café uses it.

## 1. Can I bill a walk-in right now from the first screen?

Yes. Route `#/register` (the app opens there). Shortest path: open the shift once, tap the items, **Review payment → Cash → Confirm cash**. Role: cashier. Fixture totals: subtotal ₹410.00, tax ₹20.50 (synthetic 5%), total ₹430.50, ₹500 tendered, change ₹69.50. Proof: Q02 (keyboard, screenshot `Q02-keyboard-receipt.png`), Q03 (touch reach at 1366×768, 1024×768, 768×1024 and 390×844). Timings are in the QA report and are **scripted**. No first-time person has tried it yet (Q15.4 NOT RUN).

## 2. What if the internet goes, I refresh, or I click Pay twice?

Orders, sales, receipts, kitchen tickets and the audit log are saved in the browser (IndexedDB) inside one transaction per action. Nothing syncs anywhere: there is no server in this demo. Offline, the register shows a note and cash billing continues (Q06). Pay twice and refresh mid-payment create exactly one sale and one receipt, because every action carries an operation ID and sale, refund and receipt numbers are unique (Q05, unit tests in `src/test`). A **warmed** device (the app loaded once) opens offline; a **fresh** device cannot.

If the browser refuses to save, the header now says **Needs attention: not saving** and payment is blocked until **Check storage** succeeds. Before this audit it falsely said "Saved on this device" (Q14.1: baseline FAIL → final PASS).

## 3. What do I do when UPI says pending or the customer shows a success screen?

A pending UPI payment is never counted. Press **Check payment status**: the app asks the provider again and shows the result and time of the last check. It handles success, still pending, no answer, offline, failure, expiry, a late success after cancel and a duplicate notification. A second collection is blocked while a payment is pending: the cashier can only check, cancel the attempt, or **Serve next customer** (the order is held with the payment). A success screen on the customer's phone is not proof: a manager can confirm from the merchant app, and the receipt says "staff-verified". A late or duplicate success shows up as an issue to resolve on Shift close. Proof: Q08.1–Q08.10 (Q08.2–Q08.9 were baseline FAIL, now PASS) and `engine-audit.test.ts`. This follows Paytm's documented status API (pending needs a status check; notifications arrive only on success or failure), per `benchmark.md`. Simulator only.

## 4. Can the kitchen act on edits, and can I reprint without billing twice?

Yes. Additions, cancellations and voids create linked tickets marked ADDED TO, CANCEL FROM or VOID: STOP (Q07, screenshot `Q07-kitchen-amendments.png`). The kitchen now says it only receives tickets from registers in the same browser (Q07.4). A reprint shows DUPLICATE · COPY n and creates no new sale (Q09). Printer hardware: **BLOCKED** (Q09.6), because no printer was available. The receipt now carries a one-bit logo and the order and payment references.

## 5. Can the owner reconcile a shift and trace every adjustment?

Yes, with the shift fixture (Q11): float ₹1,000, the ₹430.50 sale refunded, UPI ₹105 confirmed, ₹210 pending, counted ₹990. Expected cash ₹1,000.00, variance −₹10.00 (needs a reason), net sales ₹105.00. The refund links to its sale; the pending ₹210 is listed as unresolved. CSV exports open in Excel with correct negatives (fixed: baseline wrote `'-10.00`). Discounts, voids, refunds and shift close need a manager (the engine checks the PIN, not just the screen). An optional policy can block close while a payment is pending (Q11.2).

## 6. How do we compare to Petpooja, Restroworks and Paytm?

See [`benchmark.md`](benchmark.md) for sourced strengths and the side-by-side script. In short: Petpooja advertises offline billing, which we match for cash on a warmed device; Restroworks advertises multi-outlet and kitchen display, where we are single-device only; Paytm's status API shaped our pending and check-status flow. None of the competitors were tested hands-on, so **we cannot yet claim an advantage**. That needs the side-by-side script run with a real café.

## 7. What improved in the design and assets?

Before and after screenshots from the running app at the same sizes: `docs/qa/baseline/Q13-*.png` vs `docs/qa/final/Q13-*.png`. Changes: amounts no longer overflow on a narrow bill (Q13.2); the old mint icons are replaced by a cobalt mark, 16/32 px favicons, a maskable icon, wordmarks and a one-bit receipt mark (Q13.5, [`assets.md`](assets.md)); Hindi item names display and are searchable (Q12.2); proper minus signs (Q11.1); a price note when a line keeps an older price (Q04.5). There are no remote images, so nothing can fail to load. For a first-time cashier: the UPI panel says what to do next, and the header shows when saving fails.

## 8. What can be used today, and what still needs evidence?

**Usable today, as a demo:** billing, cash, simulated UPI, kitchen in a second tab, receipts, orders, refunds, voids, shift close, CSV, backup and restore, on one browser profile, with synthetic data.

**Blockers for a live café:**
- **Payments:** a Paytm (or other) merchant account and sandbox keys. The founder decides, and the server-side status check must move to a backend.
- **Hardware:** printer and cash drawer test (Q09.6 BLOCKED).
- **Tax:** real GST rates and invoice format confirmed by an accountant (currently a synthetic 5%).
- **Devices:** a second register or tablet needs the pilot backend (`architecture.md`).
- **Data:** restore tested on this device only; no off-device backup yet.
- **People:** first-time cashier and owner sessions (Q15.4 NOT RUN).

**Assumptions introduced:** the demo manager PIN `2468`; "expired" as a simulator state (Paytm has no such state); pending payments do not block close unless the policy is on. See [`assumptions.md`](assumptions.md).
