# Operating notes

Short notes for whoever runs the demo at a counter. Everything here is a demo with synthetic data.

## Device and scope
- One outlet, one register (`R1`), one browser profile. The kitchen screen is a second tab or window **in the same browser** (the kitchen screen says so). A second tablet needs the pilot backend, which is not built.
- Data lives in this browser's IndexedDB. Clearing site data deletes it. Take a backup from **Settings → Backup** at the end of each day.

## Offline
- After the first load the app works offline (service worker). The register shows an offline note: cash orders keep working and are saved on the device.
- A fresh device that has never loaded the app cannot open it offline.
- UPI status checks need a connection. Offline, **Check payment status** says the provider can't be reached and the payment stays pending.

## UPI pending (simulated provider)
1. A UPI payment is **never counted** until it is confirmed.
2. If it's pending, press **Check payment status**. The app asks the provider again and shows the time of the last check.
3. If the customer shows a success screen but the status is still pending, do **not** collect again. Either wait and check again, or a manager confirms it from the merchant app (marked "staff-verified" on the receipt).
4. To serve the next customer, use **Serve next customer**: the order is held with its pending payment.
5. A success that arrives after the attempt was cancelled, or after the order was paid in cash, becomes a **late payment** or **possible duplicate collection** issue on Shift close. A manager resolves it there.
- The simulator buttons (pay, short amount, fail, expire, no answer, duplicate notification) are for testing only. A real Paytm or bank account is a separate founder decision.

## Shift close
- Manager only (demo PIN `2468`).
- Expected cash = float + cash sales − cash refunds. A variance needs a written reason.
- **Settings → Shift close policy:** turn on "Pending payments block close" to stop the shift closing while any UPI payment is pending. It's off by default; when off, pending payments are listed as open issues.

## When saving fails
- If the browser refuses to save (storage full or blocked), the header shows **Needs attention: not saving**, and Review payment and Confirm cash are disabled so no sale can be taken without being saved.
- Free some space or close other tabs, then press **Check storage**. When it clears, carry on.

## Recovery
- Refreshing the page or pressing Pay twice does not duplicate a sale: each action has an operation ID and the sale, refund and receipt numbers are unique.
- **Orders** lists every order: open one to reprint its receipt (reprints are marked DUPLICATE) or, for an order left awaiting payment, press **Recover payment**.
- **Settings → Restore** replaces all data from a backup file after a confirmation step.

## Approvals
- Discounts, voids, refunds and shift close need a manager. Cashiers enter the manager PIN; the engine checks it, not just the screen.
