# Assumption log

These are the decisions made without a founder answer. Change any of them and the demo or docs should change with it. "Check by" says how to confirm or reject each one with a real café.

| # | Assumption | Why | Check by |
|---|---|---|---|
| 1 | **Buyer:** the owner of a single-outlet café or QSR in the Mumbai area. One counter, one kitchen (food and drinks stations), 30–80 menu items, mostly takeaway with some dine-in. | This is the smallest unit where billing, KOT and shift close all matter, and it can be piloted by one person. | 5 café visits using the `docs/benchmark.md` script |
| 2 | **Main user:** a cashier who may be new that week. They use a touchscreen during a rush and a keyboard when quiet. | Staff churn is the usual reason training time matters. | First-time cashier test (target: 4 of 5 unassisted) |
| 3 | **Scope:** one register (`R1`), one outlet, one browser profile. The kitchen screen is a second tab in the same profile. | No backend today, so a second device cannot share data honestly. | n/a. Multi-device needs the pilot API |
| 4 | **Money** is stored as integer paise. Rounding is half up. Tax is computed once per rate on the discounted amount, then allocated to lines. | This avoids floating-point drift and gives totals that reconcile. | Founder's accountant reviews the method before live use |
| 5 | **Tax is synthetic:** 5% exclusive, labelled "Synthetic tax", with no GSTIN, HSN/SAC or invoice series. | The brief forbids inventing a legal tax profile. Real GST treatment depends on the outlet. | Approved tax profile from a CA (a live-use gate) |
| 6 | **Receipts are marked "DEMO RECEIPT · NOT A TAX INVOICE".** The `R1-000001` series is only a demo series. | We should not imitate a fiscal document. | Fiscal numbering is designed and approved before live use |
| 7 | **Business date:** Asia/Kolkata with a 04:00 cutoff. Pickup tokens restart each business date. | Late-night cafés close after midnight. | Ask pilot café when its "day" ends |
| 8 | **UPI is simulated.** A pending payment never counts. Staff confirm against a simulated merchant record whose amount must match. A late success after a cash fallback is flagged, never auto-refunded. | No provider account or money movement is allowed. Mis-collections need a person to resolve them. | A real provider's webhook verification during the pilot |
| 9 | **Refunds are cash only** in the demo. They need an open shift and are linked to the original sale. | This keeps the drawer maths honest. A UPI refund needs a provider. | n/a |
| 10 | **Discounts and voids need manager approval.** The demo PIN is `2468`, and the people are "Asha (demo cashier)" and "Rohan (demo manager)". Discounts are capped at 50%. | This shows the control flow. It is **not** security, because roles are UI only. | Verified roles on the server (a live-use gate) |
| 11 | **Printing:** the browser print preview is 58 mm or 80 mm. The app stores "print requested", never "printed". | A browser cannot confirm that paper came out. | Supported printer test (a live-use gate) |
| 12 | **Offline:** the service worker caches the app shell and fonts, and all writes are local. "Offline-ready" is shown only after the service worker reports caching is complete. | We should be honest about the cache state. | n/a |
| 13 | **Menu import:** CSV with flexible headers. The whole file is validated first. Any error blocks the commit, so there are no partial writes. | A half-imported menu is worse than none. | Migrate a real café's menu export |
| 14 | **The sample menu** has 33 invented items (chai, cold coffee, sandwiches, snacks) with invented prices. "Demo Café, Mumbai" is a fictional name. | Synthetic data only. | n/a |
| 15 | **No customer phone or name** is collected by default. | Privacy by default. A loyalty feature is a later decision. | Ask owners whether they want it |
| 16 | **Competitor pricing:** Petpooja, Restroworks and Gofrugal do not publish prices, so they are marked "quote needed". Nothing is estimated. | The brief says to report only real quotes. | Request quotes as a buyer would. This is the founder's decision, and no contact has been made |
| 17 | **Hardware in the 3D preview is a concept illustration.** The screens inside it are real screenshots from this build. | We should not imply hardware that has not been tested. | n/a |
| 18 | **Stack:** React 18, strict TypeScript, Vite 5, `vite-plugin-pwa`, Dexie 4 (IndexedDB). For the pilot: one TypeScript API and managed Postgres. | This is the smallest stack that runs offline in a browser with typed money code. | Revisit at the pilot gate |
