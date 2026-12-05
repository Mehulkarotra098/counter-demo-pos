# Counter Demo: benchmark evidence and task scripts

**Purpose.** Record what Petpooja POSS, Restroworks and Paytm for Business / Paytm Payments say publicly, turn each into a testable product change for Counter Demo, and give one script to measure all products under the same conditions.

**Scope of this pass.** Public pages only, all accessed 5 December 2026. No sign-ins, forms, quotes, demos, trials or contact with vendors. Nothing here is a measured comparison.

## Evidence rules

- Every claim carries exactly one label:
  - **Public documentation**: the linked page said this when accessed. It is still the vendor's claim, not something we tested.
  - **Direct observation**: we used the product ourselves under the recorded conditions. There are no competitor rows with this label yet.
  - **Untested**: we lack access, or the public page does not cover it.
  - **Hypothesis**: something we expect but have not measured.
- **N/A**: the product does not address this dimension (for example, Paytm does not do kitchen tickets).
- Compare only equivalent conditions: same fixture, order mode, hardware class, network scenario and practice time. Keep simulator timings separate from real-provider or real-hardware timings.
- Quotes: at most one per source, under 15 words. Everything else is paraphrased.
- Absent means absent: if a claim from the brief was not on the page we fetched, the register says so.

---

## 1. Evidence register

Hardware means the hardware the claim is about. We did not use any hardware for these rows. "Not stated" means the page does not say.

### Petpooja POSS

| # | Product | Plan | Country | Source | Accessed | Hardware | Workflow | Claim | Label |
|---|---|---|---|---|---|---|---|---|---|
| P1 | Petpooja POSS (cloud) | Not stated | India | [pp-billing] | 5 Dec 2026 | Not stated | Offline billing | Billing page says the software "works perfectly well, even in offline mode." It does not say how KOTs, sync or multiple terminals behave offline. | Public documentation |
| P2 | Petpooja POSS | Not stated | India | [pp-billing] | 5 Dec 2026 | Station printers | KOT routing | Assign a printer to each station and send KOTs to it. Also says orders, KOT and bill take three clicks (no method or timing given). | Public documentation |
| P3 | Petpooja POSS | Not stated | India | [pp-billing] | 5 Dec 2026 | Billing counter | Payment | Says a dynamic QR code for payments can be added at the billing counter. Petpooja Pay appears only as an add-on link, with no details. Pending or failed payment handling is not described. | Public documentation |
| P4 | Petpooja POSS | Not stated | India | [pp-billing] | 5 Dec 2026 | Any hardware (feature label) | Coverage gaps | KDS appears only as an add-on link (Kitchen display service). Item modifiers, item search, menu import and shift close or cash reconciliation are **not on this page**. | Public documentation |
| P5 | Petpooja POSS | Not stated | India | [pp-qsr] | 5 Dec 2026 | Not stated | Modifiers | QSR page says combos, group offers, variations and add-ons can be managed. | Public documentation |
| P6 | Petpooja POSS | Not stated | India | [pp-qsr] | 5 Dec 2026 | Multiple terminals | Multi-terminal billing and KOT | "Create multiple billing terminals for a single outlet at no additional price." KOT can be generated on one terminal and the bill printed on another. Separate KOTs for food and beverage stations. | Public documentation |
| P7 | Petpooja POSS | Not stated | India | [pp-qsr] | 5 Dec 2026 | Not stated | KDS, coverage gaps | Says KDS can be used to simplify kitchen order management, without saying which plan includes it. KOT edits or amendments, item search, menu import, shift close and payments are **not on this page**. | Public documentation |
| P8 | Petpooja POSS | Basic, Core, Growth (marked popular), Scale | India | [pp-pricing] | 5 Dec 2026 | Not stated | Pricing | Four plan names and a monthly/annual toggle. **No price figures in the page text.** Per-plan feature cells are images and could not be read. "Local pricing may vary based on your region & currency." | Public documentation |
| P9 | Petpooja POSS | Add-on (plan not readable) | India | [pp-pricing] | 5 Dec 2026 | Not stated | Kitchen display | Kitchen display system is listed in the add-ons section (with Captain ordering app, Token Management, QR ordering and others). No price or plan inclusion in the text. | Public documentation |
| P10 | Petpooja POSS | All (FAQ) | India | [pp-pricing] | 5 Dec 2026 | iOS, Windows, Android laptops, computers, tablets, phones; WiFi, LAN, USB, Bluetooth, dot-matrix, laser, label, A4/A5 printers | Hardware | Device and printer support as listed. | Public documentation |
| P11 | Petpooja POSS | All (FAQ) | India | [pp-pricing] | 5 Dec 2026 | Not stated | Migration | Team helps migrate CRM data from a previous POS and re-install aggregator setup. No onboarding fee stated either way. Menu file import is not described. | Public documentation |
| P12 | Petpooja Offline POS (separate product) | Not stated | India | [pp-offline] | 5 Dec 2026 | Shop computer running a Bridge Server | Offline billing and sync | Data is stored on a computer in the shop. FAQ says it "keeps billing for up to 5 days" without internet, then syncs back automatically. | Public documentation |
| P13 | Petpooja Offline POS | Custom quote | India | [pp-offline] | 5 Dec 2026 | Shop computer | Setup and pricing | Described as a fresh setup, not an upgrade. Pricing is customised per outlet via a quote form. No figures. | Public documentation |
| P14 | Petpooja Offline POS | Custom quote | India | [pp-offline] | 5 Dec 2026 | Up to 25 outlets: Intel i5 8th Gen+, 8 GB RAM, 1 TB SSD. 25 to 50 outlets: i7/Ultra, 16 GB+, 1 TB+ SSD. | Hardware | Server specification as listed. Operating system not stated. | Public documentation |
| P15 | Petpooja Offline POS | Add-on | India | [pp-offline] | 5 Dec 2026 | Shop computer | KDS and day-end | KDS add-on shows live orders to kitchen staff on the local system. Bills, KOTs and day-end summaries are stored locally. Counted cash or variance is not described. | Public documentation |
| P16 | Petpooja POSS | Not stated | India | [pp-shortcut] | 5 Dec 2026 | Keyboard or touchscreen view | Item search | Glossary page (undated) says billers can assign item-wise shortcodes, e.g. "MT for masala tea". It does **not** describe search by name, partial word or initials. | Public documentation |

### Restroworks

| # | Product | Plan | Country | Source | Accessed | Hardware | Workflow | Claim | Label |
|---|---|---|---|---|---|---|---|---|---|
| R1 | Restroworks POS | Not stated | Not stated (global site) | [rw-pos] | 5 Dec 2026 | Android and iOS devices | Offline operation | FAQ: staff can "keep billing, taking orders, and printing KOTs through the outage"; transactions sync to the cloud automatically. Offline time limit and conflict handling not described. | Public documentation |
| R2 | Restroworks POS | Not stated | Not stated | [rw-pos] | 5 Dec 2026 | Not stated | Order entry | Claims fast search, item images and colour cues, and 2x to 3x faster order processing. No test method or baseline given. How search matches items is not described. | Public documentation |
| R3 | Restroworks POS | Not stated | Not stated | [rw-pos] | 5 Dec 2026 | Kitchen display (Kitchen Suite) | Kitchen | Orders routed to the right station with modifiers and instructions; prep timers and order-aging alerts. Whether KDS is included or extra is not stated. Amendments after send are not described. | Public documentation |
| R4 | Restroworks POS | Not stated | Not stated | [rw-pos] | 5 Dec 2026 | Not stated | Menu control | Menu and price changes pushed to every outlet and channel from one console; multi-brand, multi-region dashboard. Menu file import is not described. | Public documentation |
| R5 | Restroworks POS | Not stated | Not stated | [rw-pos] | 5 Dec 2026 | Existing cash drawers | Shift close | Shift close, counted cash, variance and day-end process are **not described**. Cash is listed only as a payment method. | Public documentation |
| R6 | Restroworks POS | Not stated | Not stated | [rw-pos] | 5 Dec 2026 | Existing touchscreen terminals, receipt printers, cash drawers; mPOS, kiosks, customer displays | Hardware and payments | Hardware, OS and payment-provider agnostic. Payment methods listed: wallets, QR, contactless and EMV cards, gift vouchers, cash; split bills. Pending-payment handling not described. | Public documentation |
| R7 | Restroworks POS | Not stated | Not stated | [rw-pos] | 5 Dec 2026 | Not stated | Reports and go-live | 200+ reports and scheduled exports. FAQ: fastest go-live within 48 hours. | Public documentation |
| R8 | Restroworks | Quote only | Not stated | [rw-pricing] | 5 Dec 2026 | Reuses existing hardware where possible | Pricing | **No plan names, prices or currency published.** Quote depends on "the modules you switch on, how many locations you run" and hardware reuse. Get a Quote form, demo booking, 15-minute intro call. Footer says no long contracts. | Public documentation |

### Paytm for Business / Paytm Payments

| # | Product | Plan | Country | Source | Accessed | Hardware | Workflow | Claim | Label |
|---|---|---|---|---|---|---|---|---|---|
| Y1 | Paytm Dynamic QR | Not stated | India | [paytm-qr] | 5 Dec 2026 | Any POS terminal (claimed); consumer-facing screen, printed invoice or a DQR display device | Create QR | Cashier "creates an order with the bill amount in the POS system", then a QR is generated for that transaction. Customer pays with Paytm or any UPI app. | Public documentation |
| Y2 | Paytm Dynamic QR | Not stated | India | [paytm-qr] | 5 Dec 2026 | POS terminal | Reconciliation | Claims easy reconciliation with an order and payment overview on the POS terminal. How confirmation reaches the POS is not described. No fees or MDR on this page (links to a separate pricing page, not fetched). Merchant prerequisites and eligibility are **not listed**; page claims instant activation. | Public documentation |
| Y3 | Paytm Payments Dynamic QR API | Not stated | India | [paytm-dev] | 5 Dec 2026 | Merchant backend plus POS | Create QR | Merchant backend calls Create QR Code API; POS ID is mandatory. Order ID is the unique transaction reference used later to check status. Amount is sent with currency INR, and the payer cannot change it when scanning. | Public documentation |
| Y4 | Paytm Payments Dynamic QR API | Not stated | India | [paytm-dev] | 5 Dec 2026 | Merchant server | Server notification | Server-to-server (S2S) response is sent only when the transaction reaches a terminal state (success or fail). Callback URL is configured with Paytm. So a pending payment produces no S2S message. | Public documentation |
| Y5 | Paytm Payments Dynamic QR API | Not stated | India | [paytm-dev] | 5 Dec 2026 | Merchant server | Status check and polling | Status should be verified through the Transaction Status API before closing the bill. Polling is an option: a table lists 8 queries at 15, 25, 30, 35, 40, 45, 50 and 55 seconds after the transaction; the text also says 8 times per minute. **The two do not match.** | Public documentation |
| Y6 | Paytm Payments Dynamic QR API | Not stated | India | [paytm-dev] | 5 Dec 2026 | POS | Cashier recheck | For payments completed more than 1 minute after QR generation, there should be a "check status tender on the POS to help the cashier". | Public documentation |
| Y7 | Paytm Payments Dynamic QR API | Not stated | India | [paytm-dev] | 5 Dec 2026 | Merchant server | Unknown status and refunds | Checklist: if the customer was debited but the bill shows Unknown, refund through the Paytm Dashboard or Refund API. Failed refunds can be retried; pending refunds should not be. QR expiry is **not mentioned**. | Public documentation |
| Y8 | Paytm Payments Transaction Status API (v3) | Not stated | India | [paytm-status] | 5 Dec 2026 | Merchant server | Status request | `POST /v3/order/status` (staging URL shown). Body needs `mid` and `orderId`; head needs a `signature`. Response includes `orderId`, `txnId`, `bankTxnId`, `txnAmount`, `paymentMode`, `refundAmt`, `txnDate` and `resultInfo`. | Public documentation |
| Y9 | Paytm Payments Transaction Status API (v3) | Not stated | India | [paytm-status] | 5 Dec 2026 | Merchant server | Status values | `resultStatus` values: `TXN_SUCCESS` (code 01), `PENDING` (400 "Transaction status not confirmed yet."; 402 payment incomplete, being confirmed with bank), `TXN_FAILURE` (227, 235, 267, 295, 334, 335, 401, 501, 810, 820, 843), `NO_RECORD_FOUND` (331). | Public documentation |
| Y10 | Paytm Payments Transaction Status API (v3) | Not stated | India | [paytm-status] | 5 Dec 2026 | Merchant server | When to call | The status API page gives **no guidance** on when to call it, polling intervals, or what to do with `PENDING`. That guidance is only on the Dynamic QR guide (Y5, Y6). | Public documentation |

### Brief claims checked against these pages

| Brief claim | Result |
|---|---|
| Petpooja advertises billing, modifiers, offline billing and KOTs | Confirmed across [pp-billing] and [pp-qsr]. Modifiers appear on the QSR page, not the billing page. |
| Petpooja plan page places KDS in add-ons | Confirmed (P9). |
| Petpooja Offline POS is a fresh setup with a custom quote | Confirmed (P13). |
| Restroworks advertises offline order-taking, bills and KOT printing with later sync | Confirmed (R1). |
| Restroworks markets centralized menus and multi-outlet controls | Confirmed (R4). |
| Restroworks publishes a quote-based pricing flow | Confirmed (R8). |
| Paytm offers order-linked Dynamic QR and merchant payment visibility | Confirmed as a claim (Y1, Y2, Y3). |
| Paytm developer guide describes server notifications and status checks, including a cashier status action for delayed transactions | Confirmed (Y4, Y5, Y6). |
| Paytm merchant hardware and QR products have their own capabilities and prerequisites | **Not confirmed on the fetched pages.** The Dynamic QR page lists no prerequisites. Hardware product pages were not in the brief's source list and were not fetched. |

---

## 2. What each benchmark suggests for Counter Demo

Every item below is a **Hypothesis** until measured with the scripts in section 4. Measured values go in "This build: baseline and final".

### Petpooja POSS: fast first shift for a small café

What the public pages show: broad billing coverage (offline claim, station KOTs, modifiers, multi-terminal at no extra charge), KDS as an add-on, user-assigned shortcodes for speed, and quote-based or unreadable pricing.

| ID | Opportunity | Product change | Measure | Label |
|---|---|---|---|---|
| H-P1 | Shortcodes need someone to set them up. Search that works without setup may help a new cashier on day one. | Search by name, alias (`cc` for Cold Coffee), partial word and initials (`ps` for Paneer Sandwich), with exact alias matches ranked first and full keyboard navigation. | Script (a): time to find each item, wrong-item adds, help requests. | Hypothesis |
| H-P2 | Repeat items dominate café orders. | A favourites strip on the register. | Script (a): taps or keys per order with and without favourites. | Hypothesis |
| H-P3 | Migration help is offered by the vendor team (P11), but a self-serve file import is not described publicly. | 30-item CSV import with row-level errors, fix in place, atomic commit. | Script (b): rows corrected, time to a clean import, help requests. | Hypothesis |
| H-P4 | KDS is an add-on on the plan page (P9). | Local kitchen queue included in the demo, plus a plain setup summary of what the register, kitchen and printer need. | Script (a): KOT accuracy. Cost template: compare only with published prices or comparable quotes. | Hypothesis |

### Restroworks: resilient operations and owner controls

What the public pages show: strong offline and kitchen claims, centralized multi-outlet menus, 200+ reports, and no public description of a shift close with counted cash and variance (R5).

| ID | Opportunity | Product change | Measure | Label |
|---|---|---|---|---|
| H-R1 | A single-outlet owner needs one answer at close, not 200 reports. | One shift-close view: float, expected cash, counted cash, signed variance, refunds, confirmed totals by tender, and open exceptions. | Script (c): time to explain the −₹10.00 shortfall and find the pending ₹210.00. Target under 2 minutes. | Hypothesis |
| H-R2 | Exceptions are only useful if they lead back to the cause. | Every exception links to its original order, tender or print job. | Script (c): clicks from exception to original order. | Hypothesis |
| H-R3 | Offline is advertised by all; the trust question is whether anything was lost or doubled. | Show "Saved on this device", "Waiting to sync", "Synced" or "Needs attention" on the register; recovery actions beside the affected order. | Script (a) offline variant: lost and duplicate sales after reconnect (target zero). | Hypothesis |

### Paytm for Business / Paytm Payments: payment acceptance and reconciliation

Counter Demo has **no Paytm integration** and no merchant access. Everything below shapes the simulator and a future adapter. Paytm stays an integration candidate, subject to merchant access and sandbox testing.

**Order-linked dynamic QR.** Paytm ties each QR to an order ID and a fixed INR amount that the payer cannot change (Y1, Y3). Change: each payment attempt has its own stable reference (the future `orderId`), the exact amount in paise, and belongs to one restaurant order. *Hypothesis.*

**Server notification plus status check.** The S2S callback arrives only at a terminal state (Y4). A payment that stays pending sends nothing, so the POS must ask. The guide recommends verifying through the Transaction Status API before closing the bill and a cashier-facing status check for late payments (Y5, Y6). Its polling schedule is internally inconsistent (Y5), so any production schedule must be confirmed with Paytm. Change: a **Check payment status** action beside the order, a visible "last checked" time, and automatic rechecks in the simulator. *Hypothesis.*

**Statuses the status API documents** (Y9, and nothing more): `TXN_SUCCESS`, `PENDING`, `TXN_FAILURE`, `NO_RECORD_FOUND`. The Dynamic QR guide also mentions an Unknown bill status (Y7). Neither page mentions QR expiry, so Counter Demo's "Expired" state is a simulator state, not a Paytm state.

Proposed mapping for a future adapter (*Hypothesis*, untested against a sandbox):

| Paytm `resultStatus` | Counter Demo tender state | Condition |
|---|---|---|
| `TXN_SUCCESS` | Confirmed | Only if `orderId`, `mid` and `txnAmount` match the attempt exactly. Otherwise Needs attention. |
| `PENDING` (400, 402) | Pending | Keep actionable; no second collection. |
| `TXN_FAILURE` | Failed | Cashier may start a new attempt. |
| `NO_RECORD_FOUND` (331) | Pending, flagged | Do not treat as failed; recheck before any new collection. |

**Reconciliation implications** (*Hypothesis*, to be verified by script (d)):

| Rule | Why |
|---|---|
| Show the reference, exact amount, latest verified state and last checked time beside the order. | The cashier must act on verified state, not a displayed QR or a customer's screenshot. |
| Keep one actionable attempt per unsettled tender; block a second collection while one is pending. | A pending attempt can still succeed (Y4, Y9). |
| If an approved fallback (for example cash) is used and the first attempt later succeeds, keep both records and flag a possible duplicate collection. Do not create a second sale. | The guide's refund path for debited-but-unknown payments (Y7) shows this case happens. |
| Pending amounts stay outside confirmed totals and appear in shift exceptions. | Matches the shift fixture: ₹210.00 pending is not a sale yet. |
| Refunds link to the original order and change confirmed tender totals only when the refund succeeds. | The guide treats pending refunds as not-yet-done (Y7). |
| A production adapter needs server-held keys, signature checks, and status verification against order, merchant, amount and currency. | Required by the request format (Y8) and the brief. Out of scope for this demo. |

---

## 3. Comparison matrix

Competitor cells: what the public source says, with its label and register row. No competitor cell is a measured result.

| Dimension | Petpooja POSS | Restroworks | Paytm for Business / Payments | Counter Demo |
|---|---|---|---|---|
| First bill on an open register | Claims orders, KOT and bill in three clicks (P2). Timing: Untested. | Claims 2x to 3x faster order processing, no method (R2). Timing: Untested. | N/A (payments only) | See 'This build' section |
| Alias / initials search | User-assigned shortcodes (P16), Public documentation. Name, partial-word and initials search: Untested. | Fast search claimed (R2), Public documentation. Matching method: Untested. | N/A | See 'This build' section |
| Favourites | Not on fetched pages. Untested. | Not on fetched pages. Untested. | N/A | See 'This build' section |
| Menu import with row-level corrections | Vendor-assisted migration (P11), Public documentation. File import and row errors: Untested. | Central menu push (R4), Public documentation. File import: Untested. | N/A | See 'This build' section |
| KOT and amendments | Station KOTs, KOT on one terminal and bill on another (P2, P6), Public documentation. Amendments: Untested. | KOT printing incl. offline, station routing with modifiers (R1, R3), Public documentation. Amendments: Untested. | N/A | See 'This build' section |
| Offline billing | Cloud POS offline claim (P1); separate Offline POS with shop server, up to 5 days (P12). Public documentation. | Billing, orders and KOT printing offline, auto sync (R1). Public documentation. | N/A for billing. Dynamic QR offline behaviour not described: Untested. | See 'This build' section |
| Kitchen display | Listed as add-on; plan inclusion and price not readable (P9). Public documentation. | Station routing, prep timers, aging alerts; inclusion not stated (R3). Public documentation. | N/A | See 'This build' section |
| Shift close: variance and exceptions | Day-end summaries on Offline POS (P15). Counted cash and variance: Untested. | Not described (R5). Untested. | Payment-side reconciliation overview claimed (Y2), Public documentation. Cash variance: N/A. | See 'This build' section |
| Payment pending / recheck | Dynamic QR at counter (P3). Pending handling: Untested. | QR and wallets listed (R6). Pending handling: Untested. | `PENDING` status and a cashier status-check action documented (Y6, Y9). Public documentation. Behaviour: Untested. | See 'This build' section |
| Late payment after fallback | Untested. | Untested. | Refund path for debited-but-Unknown bills (Y7), Public documentation. Duplicate flagging: Untested. | See 'This build' section |
| Published pricing | Plan names only, no figures in text; Offline POS custom quote (P8, P13). Public documentation. | No prices; quote flow (R8). Public documentation. | Dynamic QR page states no fees; separate pricing page not fetched. Untested. | See 'This build' section |

---

## 4. Task scripts

Use the same fixture for every product. Run only products you are authorised to use (own trial, vendor-run demo with permission, or a venue's live system with the owner's consent). Never use credentials you were not given. Never use real money.

### 4.1 Setup to keep equal (record once per session)

| Item | Value to record |
|---|---|
| Date, time, tester initials | |
| Fixture | The fixture in each script below, unchanged. If a product rounds (e.g. to ₹431), record the rule; do not change the fixture. |
| Order mode | Takeaway for every script. |
| Hardware class | Same laptop for all products: model, OS, screen size and resolution (target 1366 × 768). Tablet run: model, OS, 1024 × 768 or nearest. Printer model, width (58/80 mm) and connection, or "none, print dialog only". |
| Browser / app | Name and version. |
| Network | Same Wi-Fi or hotspot; speed test before starting. For offline runs, cut by turning Wi-Fi off on the device. |
| Practice time | Equal for every product: none for first-use runs, then 5 minutes of familiarisation for practised runs. |
| Product plan | Exact plan, add-ons on, and how access was obtained. |
| Participant | Role (owner / new cashier / experienced cashier), prior POS experience. |
| Mode | Simulator, provider sandbox or real provider. Report each separately. |
| Recording | Screen recording (with consent) and a stopwatch. |

### 4.2 What to record in every run

| Measure | How |
|---|---|
| Completion | Completed / completed with help / not completed. |
| Elapsed time | Seconds, from the defined start to the defined end. |
| Mistakes | Wrong item, quantity, modifier, note, total or status; caught before payment or not. |
| Retries | Repeated actions to recover from a mistake or a failed step. |
| Assistance | Each time the participant asks or looks to the observer. |
| Recovery time | From a failure appearing to the cashier being able to continue. |
| On-screen text | Exact wording shown at each failure or pending state. |

**Rotation.** For human tests, rotate product order so each product is first equally often (for three products: ABC, BCA, CAB). Report the median per script; report p90 only with enough runs to mean something. Small samples guide iteration, not marketing.

### 4.3 Script (a): first bill

| Line | Item | Qty | Price | Modifier / note | Line total |
|---|---|---|---|---|---|
| 1 | Chai | 2 | ₹30 | none | ₹60.00 |
| 2 | Cold Coffee | 1 | ₹160 | Modifier "Less ice" (free) | ₹160.00 |
| 3 | Paneer Sandwich | 1 | ₹190 | Note "Cut in half" | ₹190.00 |
| | **Subtotal** | | | | **₹410.00** |
| | Synthetic tax 5% (fixture only, not a GST decision) | | | | ₹20.50 |
| | **Amount due** | | | | **₹430.50** |
| | Cash tendered | | | | ₹500.00 |
| | **Change** | | | | **₹69.50** |

- **Start:** register open, empty cart, order read aloud from a card.
- **Steps:** choose takeaway, add the three lines, send KOT, take ₹500 cash, give change.
- **End:** saved receipt visible with ₹430.50 and ₹69.50 change.
- **Variants:** touch only; keyboard only (where supported); offline (Wi-Fi off before payment, reload, reconnect; count lost and duplicate sales); amendment (after KOT, add 1 Chai and cancel the sandwich; check what the kitchen sees).
- **Applies to:** Counter Demo, Petpooja, Restroworks. Paytm: N/A.

| Measure | Counter Demo | Petpooja | Restroworks |
|---|---|---|---|
| Completed unassisted (first use) | See 'This build' section | Untested | Untested |
| Elapsed time, touch / keyboard | See 'This build' section | Untested | Untested |
| Mistakes / retries / help requests | See 'This build' section | Untested | Untested |
| Search method used (name / alias / initials / code / favourite) | See 'This build' section | Untested | Untested |
| Totals exact (₹430.50, ₹69.50) | See 'This build' section | Untested | Untested |
| KOT correct, incl. note and modifier | See 'This build' section | Untested | Untested |
| Amendment visible to kitchen as a change | See 'This build' section | Untested | Untested |
| Offline: lost / duplicate sales after reconnect | See 'This build' section | Untested | Untested |

### 4.4 Script (b): 30-item menu import with deliberate errors

Build the file from rows 1 to 30 of `src/data/sample-menu.csv` (Chai to Misal Pav). Keep its header. Apply these edits:

| Row | Item | Edit | Expected result |
|---|---|---|---|
| 4 | Filter Coffee | Price `6O` (letter O) | Row error: invalid price |
| 10 | Iced Lemon Tea | Rename to `Chai` | Row error: duplicate name |
| 12 | Mango Lassi | Price `-130` | Row error: negative price |
| 16 | Veg Grilled Sandwich | Category blank | Row error: missing category |
| 22 | Samosa (2 pcs) | Name `Samosa, 2 pcs` without quotes | Row error: wrong column count |
| 25 | Paneer Tikka Roll | Modifier `Extra cheese:abc` | Row error: invalid modifier price |
| 21 | Vada Pav | Name `वड़ा पाव` | Control: imports with characters intact |
| 23 | Veg Puff | Name `"Veg Puff, Jain"` (quoted) | Control: imports with the comma intact |

Expected: 6 rows rejected with row-level messages, 24 accepted; after fixing in place, 30 items imported, nothing half-applied. Second file: same content with header `nam` instead of `name` (expected: whole-file rejection with a clear header message). If a product needs its own template, convert headers only and record the conversion time.

- **Start:** empty outlet or fresh demo, file on the desktop.
- **End:** 30 correct items on the register.
- **Applies to:** Counter Demo, Petpooja, Restroworks. Paytm: N/A.

| Measure | Counter Demo | Petpooja | Restroworks |
|---|---|---|---|
| Errors reported per row (of 6) | See 'This build' section | Untested | Untested |
| Controls intact (of 2) | See 'This build' section | Untested | Untested |
| Header error message clear (Y/N) | See 'This build' section | Untested | Untested |
| Time to clean import | See 'This build' section | Untested | Untested |
| Vendor help needed (Y/N, minutes) | See 'This build' section | Untested | Untested |

### 4.5 Script (c): owner shift close

| Event | Amount |
|---|---|
| Opening float | ₹1,000.00 |
| Cash sale (script (a) fixture) | ₹430.50 |
| Refund of that cash sale, same shift | −₹430.50 |
| Simulated UPI order, confirmed | ₹105.00 |
| Different digital payment, left pending | ₹210.00 |
| Counted cash | ₹990.00 |
| **Expected cash** | **₹1,000.00** |
| **Variance** | **−₹10.00** |
| **Net confirmed sales** | **₹105.00** |
| Pending ₹210.00 | Exceptions only, outside confirmed totals |

- **Start:** owner told "close the shift and explain any differences".
- **End:** owner states the −₹10.00 variance, names the pending ₹210.00 payment and what to do next, and closes (or is correctly blocked if pending-blocks-close is configured).
- **Applies to:** Counter Demo, Petpooja, Restroworks. Paytm: N/A (cash variance), though Paytm's order overview may help find the pending payment.

| Measure | Counter Demo | Petpooja | Restroworks |
|---|---|---|---|
| Time to explain shortfall and find pending payment | See 'This build' section | Untested | Untested |
| Screens or reports opened | See 'This build' section | Untested | Untested |
| Expected, counted and variance shown together (Y/N) | See 'This build' section | Untested | Untested |
| Refund linked to original sale (Y/N) | See 'This build' section | Untested | Untested |
| Pending kept out of confirmed totals (Y/N) | See 'This build' section | Untested | Untested |
| Export reconciles to ledger (Y/N, format) | See 'This build' section | Untested | Untested |

### 4.6 Script (d): payment flow

Run in a fresh shift so it does not change script (c) totals.

1. **Create:** start a ₹105.00 UPI order; record time to show the QR or tender screen.
2. **Confirm:** confirm the payment; record time until the order shows confirmed.
3. **Recheck pending:** start a ₹210.00 UPI order and leave it pending; use the product's status check; record the state shown and whether a second collection is possible.
4. **Find the record:** from a clean register, find the ₹210.00 attempt by reference or order; record time.
5. **Late confirmation after fallback:** with the ₹210.00 still pending, take an approved cash fallback; then let the UPI attempt succeed. Record whether both records are kept, whether a possible duplicate collection is flagged, and time to notice it.

- **Applies to:** Counter Demo (simulator), Paytm (sandbox only, needs merchant access: Untested), Petpooja and Restroworks payment flows (only if authorised).

| Measure | Counter Demo (simulator) | Paytm (sandbox) | Petpooja | Restroworks |
|---|---|---|---|---|
| Time: create QR / tender | See 'This build' section | Untested | Untested | Untested |
| Time: confirm | See 'This build' section | Untested | Untested | Untested |
| Status shown while pending (exact text) | See 'This build' section | Untested | Untested | Untested |
| Second collection blocked while pending (Y/N) | See 'This build' section | Untested | Untested | Untested |
| Time to find the pending record | See 'This build' section | Untested | Untested | Untested |
| Late success flagged as possible duplicate (Y/N, time) | See 'This build' section | Untested | Untested | Untested |
| False paid states / pending in confirmed totals | See 'This build' section | Untested | Untested | Untested |

### 4.7 First-year cost template

Same setup for every product: one outlet, one register, one kitchen screen, one 80 mm printer, Mumbai, 12 months. Enter only published figures or written quotes for the same setup.

| Cost line | Counter Demo (pilot) | Petpooja POSS | Restroworks |
|---|---|---|---|
| Software plan | Founder to set | Quote needed (plan names only, P8) | Quote needed (R8) |
| Extra billing terminal | Not offered (single register) | ₹0 per QSR page (P6); plan conditions: quote needed | Quote needed |
| Kitchen display | Included in demo | Quote needed (add-on, P9) | Quote needed (inclusion not stated, R3) |
| Onboarding | Founder to set | Quote needed (no fee stated, P11) | Quote needed |
| Shop server (offline product only) | Not required | Quote needed (spec in P14) | Not stated |
| Register, kitchen device, printer | Quote needed | Quote needed | Quote needed (hardware reuse offered, R8) |
| Payment fees | Provider quote needed (Paytm fees not on the fetched page) | Quote needed | Quote needed |
| Staff training time | Measure in script (a) | Measure in script (a) | Measure in script (a) |
| **First-year total** | Quote needed | Quote needed | Quote needed |

When a quote arrives, record date, source, plan, inclusions, GST status, contract length and one-time charges.

### 4.8 Owner interview guide (five pilot venues)

**Rules:** observe, don't pitch. Ask before notes or photos. Never photograph customers, card machines, UPI QR codes, staff faces or screens with customer data. Anonymise (Venue A to E, roles not names). Leave during a rush if asked.

**Opening (read aloud):** "Thanks for your time. I'm researching how cafés handle billing and the kitchen. I'm not selling anything today. Could I watch an order go from counter to kitchen and ask a few questions for about 15 minutes? I'll take notes without names. You can skip any question or stop at any time."

Record consent: notes Y/N, photos Y/N.

1. **Rush hour:** "Show me a typical takeaway order at your busiest time." Watch how items are found, notes added and the KOT reaches the kitchen.
2. **Kitchen:** "How does the kitchen know an item was added or cancelled after the first ticket?"
3. **Training:** "How long before a new cashier bills alone? What do they get wrong first?"
4. **Failures:** "Tell me about the last time the printer, internet or billing stopped. How long until normal?"
5. **Payments:** "How do you check a UPI payment actually arrived? What happens when a customer says they paid but it isn't showing?"
6. **Refunds:** "Who can cancel or refund a bill? How do you check it later?"
7. **Support:** "When something breaks, who do you call, how fast do they respond, and do you pay for it?"
8. **Shift close:** "Show me how you close the day and match cash and UPI. What do you do when cash is short?"
9. **Switching:** "If you changed billing software, what would worry you most?"
10. **Costs:** "Roughly what do you pay per year for software, add-ons, support and hardware?" (Accept "prefer not to say".)
11. **Close:** "Would you try a test version in shadow mode alongside your current system?"

| Field | Notes |
|---|---|
| Venue code / date / duration | |
| Consent (notes / photos) | |
| Type, seats, staff on shift | |
| Current POS, plan, add-ons (as owner states) | |
| Hardware seen | |
| Rush-hour workflow and search method | |
| Kitchen change handling | |
| Training time and common errors | |
| Failures in last month | |
| Shift close and UPI reconciliation steps | |
| Switching risks named | |
| Willing to shadow-test (Y/N/maybe) | |
| Top 3 takeaways | |

---

## This build: baseline and final

Measured on the production build in headless Chromium (scripted, not a person). Full matrix in [`qa-report.md`](qa-report.md).

| Measure | Baseline (`7c52243`) | Final (audit commit) |
|---|---|---|
| QA matrix | 56 PASS, 20 FAIL | 75 PASS, 1 FAIL (Q03.3, intermittent) |
| First bill, keyboard / touch | 1824 / 2006 ms | 1665 / 1969 ms |
| Add-item latency p95 | 21.5 ms | 21.3 ms (gate ≤ 150 ms) |
| UPI pending: check status, failure, expiry, late and duplicate success | not available | handled (Q08.2–Q08.9 PASS, simulator) |
| Offline note and offline status check | missing | present (Q06.2, Q06.3) |
| False "saved" after a failed save | yes | fixed: "Needs attention", payment blocked (Q14.1) |

---

## What we can and cannot claim today

**Can say:**
- What each vendor's public page said on 5 December 2026, citing the row in section 1.
- That none of the fetched Petpooja or Restroworks pages publishes a price figure (P8, P13, R8).
- That Paytm's documented status values are `TXN_SUCCESS`, `PENDING`, `TXN_FAILURE` and `NO_RECORD_FOUND`, and that its S2S callback fires only at terminal states (Y4, Y9).
- What Counter Demo does, once measured values are in "This build: baseline and final", stated as our own results under the recorded conditions.

**Cannot say:**
- That Counter Demo is faster, easier, more reliable or cheaper than any benchmark. No competitor has been measured under equal conditions.
- That any competitor lacks a feature. "Not on the fetched page" is not "not in the product".
- That Counter Demo works with Paytm. There is no integration and no sandbox test.
- Anything about market share or total cost of ownership.

**Open checks (need authorised access or a written quote):** same-setup quotes from Petpooja and Restroworks; Petpooja search matching beyond shortcodes and whether KDS is extra on every plan; whether a single café needs Petpooja's shop-server product; Restroworks KDS inclusion, offline limits and single-site shift close; Paytm sandbox behaviour for pending, late success and the correct polling schedule; Paytm fees and merchant prerequisites; scripts (a) to (d) on every authorised product.

**Changes from the previous version of this file:** Gofrugal removed (not one of the brief's three benchmarks); third-party review rows removed (not vendor documentation and not re-checked in this pass, sources were Capterra pages for Petpooja and Restroworks); Petpooja billing source changed to the brief's URL; Petpooja plan list now includes Basic; sample menu path corrected to `src/data/sample-menu.csv`; shift fixture replaced with the brief's.

---

## Sources

All accessed 5 December 2026. All loaded successfully via a page reader; direct downloads were blocked by the network proxy, so wording was checked through a second targeted read of the key pages.

- [pp-billing]: https://www.petpooja.com/poss/restaurant-billing-software
- [pp-qsr]: https://www.petpooja.com/poss/quick-service-restaurant-software
- [pp-pricing]: https://www.petpooja.com/poss/pricing
- [pp-offline]: https://www.petpooja.com/offline-pos
- [pp-shortcut]: https://blog.petpooja.com/glossary/quick-billing-shortcut/ (not in the brief's list; kept from the previous version and re-checked)
- [rw-pos]: https://www.restroworks.com/restaurant-pos-system/
- [rw-pricing]: https://www.restroworks.com/pricing/
- [paytm-qr]: https://business.paytm.com/dynamic-qr
- [paytm-dev]: https://www.paytmpayments.com/docs/dynamic-qr-code-payments/
- [paytm-status]: https://www.paytmpayments.com/docs/api/v3/transaction-status-api

[pp-billing]: https://www.petpooja.com/poss/restaurant-billing-software
[pp-qsr]: https://www.petpooja.com/poss/quick-service-restaurant-software
[pp-pricing]: https://www.petpooja.com/poss/pricing
[pp-offline]: https://www.petpooja.com/offline-pos
[pp-shortcut]: https://blog.petpooja.com/glossary/quick-billing-shortcut/
[rw-pos]: https://www.restroworks.com/restaurant-pos-system/
[rw-pricing]: https://www.restroworks.com/pricing/
[paytm-qr]: https://business.paytm.com/dynamic-qr
[paytm-dev]: https://www.paytmpayments.com/docs/dynamic-qr-code-payments/
[paytm-status]: https://www.paytmpayments.com/docs/api/v3/transaction-status-api
