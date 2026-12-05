# Counter Demo — roadmap, pilot gates and route to the first café

_Status: planning document. Written 5 December 2026. "Counter Demo" is a working name._

This document says what the demo does today, what comes later and why, what must be true before any café uses it for real sales, and how to find and run a first pilot with a Mumbai-area café. Every timebox here is a **planning assumption**, not a promise. Every price is either linked to a page checked on 5 December 2026 or marked **quote needed**.

Short glossary: **POS** = point of sale (the billing software). **KOT** = kitchen order ticket. **KDS** = kitchen display screen. **Shadow mode** = the café keeps billing on its current POS and a staff member repeats the same orders on Counter Demo in parallel, so nothing real depends on us.

---

## 1. Scope today vs later

### Today (the browser demo)

The demo runs in one browser profile on one device. It uses synthetic data only.

| Area | What works today |
| --- | --- |
| Setup | One outlet, one billing register, synthetic café menu (30+ items), opening float, resume last shift after reload |
| Roles | Cashier and manager **as a UI simulation only** — no accounts, no passwords, no server-side permission checks |
| Register | Dine-in or takeaway; menu search by name, favorites, aliases (`cc` → cold coffee) and initials; variants, modifiers and notes; quantity changes; hold and recover a cart |
| Approvals | Manager-approved fixed or percentage discounts; voids and full cash refunds with a reason; audit trail (operator, reason, time) |
| Kitchen | KOTs routed to food and drinks stations; New / Preparing / Ready; additions and cancellations sent as separate, linked kitchen messages — on the same browser profile only |
| Payment | Cash with change due; **simulated** UPI shown as pending, then staff-confirmed against a **simulated** merchant record |
| Receipts | 58 mm and 80 mm previews, browser print dialog shown as "print requested" (never "printed"), duplicate-marked reprints |
| Shift close | Opening float, expected cash, counted cash, variance, tender totals, an issues queue for things that need follow-up |
| Data | CSV exports; menu CSV import with validation and a single all-or-nothing commit; local storage in the browser (IndexedDB); offline app shell via service worker |

**Not in the demo:** no backend server, no real payments, no real tax profile, no user accounts, no sync between devices, no direct printer control, no customer data.

### Later (only when evidence justifies it)

"Evidence" means something observed in a café or measured in a pilot, not a request in a sales call.

| Later item | The evidence that would justify building it |
| --- | --- |
| **Backend API + managed Postgres** (e.g. Neon) | A design partner agrees to shadow mode and needs data to survive a device change, browser clear or second device. This is the first pilot build, not optional. |
| **Real authentication** | Any real staff use. Needed before shadow shifts with real staff names. |
| **Enrolled devices** | The pilot venue uses a fixed counter device; we need to know which device created each record and block unknown devices. |
| **Outlet-scoped authorization** (server-enforced roles) | More than one outlet's data exists in the database, or a cashier must be stopped from approving their own discount/refund. Needed before the first real outlet's data is stored. |
| **Transactional outbox + idempotent ingest** | An internet-outage drill in the pilot venue shows sales made offline must reach the server once and only once. Needed before shadow shifts are reconciled from server data. |
| **Backups and restore** | Any real data stored. Gate: a restore rehearsed on sample data and timed. |
| **Supported printer bridge** | The pilot venue's actual printer model and connection (USB, LAN, Bluetooth) is known, and staff find the browser print dialog too slow or error-prone in a timed test. Only then can a receipt be marked "printed". |
| **Approved tax / invoice configuration** | Before any real bill is issued. The venue's tax adviser signs off GST treatment, invoice or bill-of-supply mode, fields and legends. |
| **Fiscal numbering** (invoice series, including offline) | Before any real bill is issued. Adviser confirms the series format; tests show no gaps or duplicates after outage and reload. |
| Native mobile apps (Android/iOS) | Pilot shows a browser app cannot do something the venue needs (e.g. reliable printing from the tablet, kiosk lock-down) and a web fix was tried first. |
| Multi-outlet management | At least two paying or committed owners run more than one outlet and repeatedly ask for consolidated reports or a shared menu. |
| Multi-register billing | A pilot venue genuinely needs two billing counters at once during rush; requires a designed numbering and concurrency scheme first. |
| Recipe and procurement accounting | Owners in interviews show they currently track stock/recipes in a tool or notebook and would drop that tool for ours; repeated across several venues. |
| Loyalty | Owners show an existing loyalty practice (stamp cards, WhatsApp lists) and a measurable repeat-customer goal. Also requires a privacy check because it collects customer data. |
| Online ordering | Venues show meaningful direct-order volume (phone/WhatsApp) that staff re-key, causing errors we can count. |
| Delivery aggregators (Swiggy, Zomato, etc.) | Venues show aggregator orders being re-keyed with errors, and an approved integration route exists. One partner at a time. |
| Table maps | Dine-in venues with table service (not counter service) join the pilot and table confusion appears in observed errors. |
| Split checks | Observed in pilot: staff splitting bills by hand or with workarounds, with time or error cost we can measure. |
| Automated payments (integrated UPI/card) | Shadow shifts show manual tender entry causes mismatches; a contracted payment provider, test mode and webhook verification are in place. |
| Second physical kitchen screen during internet outage | Venue's local network tested; a LAN relay or hardware adapter is chosen for their devices. |

---

## 2. Phased plan

Timeboxes are planning assumptions. A phase ends when its exit evidence exists, not when the calendar says so.

| Phase | Work | Exit evidence |
| --- | --- | --- |
| **Today** | First 45 minutes for source checks and decisions. Then the billing core and local persistence, then kitchen, receipt and shift close. Finish with real workflow testing, actual screenshots, the 3D preview and a handover. | A founder can finish the guided sample sale, see the kitchen ticket, reload and recover the sale, inspect the receipt, close the shift and export totals. |
| **Days 1–7** | Visit or screen-share with up to five venues. Observe billing during a real rush. Benchmark incumbents only where authorized. Choose one venue. Map their menu and actual hardware. Agree a shadow-mode workflow and a named support owner. | One venue agrees in writing to test. You have a measured baseline (their current billing speed), a hardware compatibility inventory, a completed menu import exercise and a written list of release blockers. |
| **Weeks 2–4** | Add managed storage and backup, real roles and device enrollment, validated receipt/invoice configuration, outlet-scoped sync and a supported printer on the chosen setup. Run shadow shifts alongside the existing POS. Switch to live billing only after the owner accepts the results and all release gates in section 3 pass. | At least three shadow shifts reconcile against the venue's actual records. Printer test and internet-outage drill pass. A restore is demonstrated. The tax setup is approved by the venue's adviser. Staff know how to fall back. |
| **Months 2–3** | Convert a small cohort to paid plans after testing willingness to pay. Improve switching, outage handling and staff onboarding. Expand hardware and features based on repeated requests and unit economics. | Repeated usage, conversion, retention, support cost and measured gains justify scaling. Pursue one payment or delivery partner at a time, under approved access. |

---

## 3. Release gates before any real billing

**All** of these must pass before a café issues a single real bill from Counter. Shadow mode can start earlier because the café's existing POS remains the record.

| # | Gate | How it is proven |
| --- | --- | --- |
| 1 | **No lost or duplicate financial record.** One failure fails the gate. | Automated tests for double-click, two tabs, reload mid-commit, offline/online replay and duplicate acknowledgments; plus shadow-shift reconciliation: every sale, tender, refund and void count and total matches. |
| 2 | **Restore evidence** | A backup restored onto a clean environment from sample data, then from pilot data; time taken and records compared before/after are written down. |
| 3 | **Supported printer test** | The venue's actual printer model and connection tested: receipt and KOT, paper-out, cable unplugged, cancelled dialog. Result recorded with model and firmware/driver. |
| 4 | **Tenant isolation** | Tests show a user or device from outlet A cannot read or write outlet B's data, including through exports and the sync endpoint. |
| 5 | **Verified roles** | Permissions enforced on the server (not just hidden buttons). Tests show a cashier cannot approve a discount, void or refund. |
| 6 | **Tax adviser-approved setup** | The venue's own tax adviser signs off, in writing: applicable GST treatment; tax invoice vs bill of supply; required invoice fields and legends; numbering series (including offline); items taxed differently; inclusive/exclusive calculation and rounding; credit notes; e-invoicing applicability; aggregator obligations if relevant; **FSSAI licence/registration number on the bill**. Unsupported cases stay out of the pilot. Sources to read with the adviser: [CBIC invoice rules](https://cbic-gst.gov.in/gst-invoice-rules.html), [CBIC rates](https://cbic-gst.gov.in/hindi/gst-goods-services-rates.html), [GSTN e-invoicing overview](https://tutorial.gst.gov.in/downloads/news/e_invoice_overview.pdf), [FSSAI order on printing licence number on bills](https://www.fssai.gov.in/docs/whatsnew/advisories-orders/6156936ac80bbOrder_License_Number_Print_01_10_2021.pdf). |
| 7 | **Payment reconciliation procedure** | A written procedure: a UPI or card tender is entered as confirmed only after staff check the outlet's merchant app or statement — never from a customer screenshot or a QR shown on screen. End-of-shift check of every non-cash tender against the provider statement. Pending tenders appear in the issues queue and never in confirmed totals. |
| 8 | **Documented fallback** | One-page procedure (section 8) tested in a drill: staff move back to the old POS mid-shift and the owner can account for every bill on both systems. |
| 9 | **Privacy / DPDP applicability check** | A check of the Digital Personal Data Protection rules ([MeitY Gazette](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)) for applicability and commencement dates, with written data export, access, deletion and retention procedures (financial records have their own retention limits). |
| 10 | **No customer phone collection by default** | The sale flow has no phone/name field unless a later, justified feature adds it with consent. Verified by inspecting the sale screen and the database schema. |

---

## 4. Founder checklist: finding and working with a Mumbai-area design partner

A **design partner** is one café that lets you watch their real work, tests the product in shadow mode and tells you honestly what fails. They are not a customer yet.

### Step by step

1. **List 15–20 candidates** near you: independent cafés and quick-service counters, one outlet, one billing counter, dine-in or takeaway, a separate drinks counter or station if possible. Note what POS they use (often visible on the receipt).
2. **Approach in person at a quiet hour** (mid-afternoon on a weekday is usually quieter than lunch or evening — confirm locally). Use the invitation in section 5. Never pitch during a rush.
3. **Book the 15-minute review** with the owner or shift manager, plus permission to watch one rush hour from a corner without interrupting.
4. **Run the review** (see "what to observe"). Take notes on paper or in a notes app; no photos of screens, receipts or people without explicit permission.
5. **Within 24 hours, send a written summary** of what you saw and ask "did I get this right?"
6. **Repeat for up to five venues** in Days 1–7. Then choose one, using: owner is reachable, staff turnover is normal, hardware is ordinary (a laptop/tablet and a standard thermal printer), menu under ~150 items, and a real problem you can measure.
7. **Agree the pilot in writing** (section 6) before installing anything.
8. **Do the menu migration together** (section 7) and get sign-off.
9. **Run shadow shifts**, reconcile each one the same day, and share the reconciliation with the owner.
10. **Decide with the owner** whether to continue, change, or stop. Stopping is a valid outcome.

### What to bring

- Your own laptop with the demo already loaded and warmed (opened once online so it works offline), charger, and a phone hotspot.
- A printed one-page summary of the pilot offer (section 6) and of what the demo does not do.
- A printed copy of the menu migration checklist (section 7).
- A stopwatch app; the task script from section 10 printed.
- A notebook. An anonymized note template: venue code (e.g. "V1"), date, time, observation — no names or phone numbers of staff or customers.

### What to observe

| Observe | Why |
| --- | --- |
| How long a typical three-item takeaway takes from first tap to payment | Baseline for section 10 |
| How staff find items (scroll, search, shortcut codes, memory) | Tests our search/alias/initials idea |
| How changes after the KOT are handled (extra item, cancellation, sold out) | Kitchen-ticket design |
| How UPI is confirmed (sound box, merchant app, customer screenshot) | Payment reconciliation risk |
| What happens when the printer or internet fails | Fallback design |
| How the shift is closed, how long it takes, who does it, what doesn't match | Shift close design |
| How a new cashier was trained and how long it took | Onboarding target |
| Hardware: device make/model, OS, browser, printer model and connection, network | Compatibility inventory |
| What makes switching POS feel risky to the owner | Pilot terms |

### What to agree in writing (before any install)

- It is a free pilot in shadow mode; their existing POS stays the official record.
- Duration, start date, and the number of shadow shifts.
- Who does what (section 6), including a named contact on both sides.
- What data is collected, where it is stored, who can see it, how it is deleted at the end.
- That either side can stop at any time, and how.
- That no real bill is issued from Counter until every release gate in section 3 passes and the owner says yes in writing.
- Permission (or not) to mention the venue by name later. Default: anonymous.

---

## 5. Draft invitation to a 15-minute workflow review

Plain, specific, no feature pitch. Replace the brackets. **Do not send until you have decided to start outreach.**

### WhatsApp version

> Hi [Name], I'm [Your name]. I'm building billing software for cafés in Mumbai and I'm trying to learn how counters actually work during a rush.
>
> Could I take 15 minutes of your time this week? I'd like to understand three things: how fast billing goes when it's busy, how hard it would be to move your menu to another system, and one real problem you had during a rush recently.
>
> Nothing is sold during the call. If it turns out useful, I'd later offer a free pilot test that runs alongside your current billing — your current system stays as it is.
>
> Would [day] at [time] work, or is another time better?

### Email version

> **Subject:** 15 minutes on your café's billing rush?
>
> Hi [Name],
>
> I'm [Your name], and I'm building a simple billing system for independent cafés and quick-service counters in Mumbai. Before building further, I want to learn from people who run a counter every day.
>
> I'd like 15 minutes with you — at the café, or on a call — to understand:
>
> 1. How long a typical order takes at the counter when it's busy.
> 2. What it would take to move your current menu (items, sizes, add-ons) into another system.
> 3. One real problem from a recent rush hour — a printer, internet, UPI or kitchen mix-up — and how your team handled it.
>
> Nothing is sold during this conversation. If it seems useful afterwards, I may offer a free pilot test that runs alongside your current billing system without replacing it. You can say no at any point.
>
> Would [day] at [time] suit you? I can also come at a quieter hour that works better.
>
> Thanks,
> [Your name]
> [Phone]

---

## 6. Draft pilot offer (transparent)

> **Counter pilot — what we are proposing**
>
> **What it is.** A free test of Counter alongside your current POS ("shadow mode"). Your current POS stays your official billing system throughout. A staff member (or I) repeats some real orders on Counter so we can compare speed, accuracy and the end-of-shift totals.
>
> **Duration.** [4] weeks, or [3–6] shadow shifts, whichever comes first. Either side can stop earlier.
>
> **What we provide**
> - The Counter software set up with your menu, at no charge during the pilot.
> - The menu migration, done with you and signed off by you.
> - A named contact: [name, phone], reachable during your opening hours on pilot days (see section 8 for response targets — these are targets we are testing, not guarantees).
> - Same-day reconciliation of each shadow shift: we compare Counter's totals with your POS's totals and show you any difference.
> - If we need extra hardware for the test (for example a second tablet), we will say so before the pilot and discuss who provides it. [Decide before offering.]
>
> **What you provide**
> - Your current menu (a POS export or a printed menu with prices).
> - Access to the counter during [agreed shifts], and a staff member willing to try it.
> - Your current POS's end-of-shift totals for the shadow shifts, so we can compare.
> - 15 minutes at the end of each shadow week for feedback.
>
> **How your data is handled**
> - We store only menu data and the shadow orders entered into Counter. No customer names or phone numbers.
> - Data is kept [in the browser on the pilot device / on our managed database in India region — fill in once decided] and is visible only to you and the named pilot team.
> - At the end you get an export (CSV) of everything, and we delete the pilot data within [14] days unless you ask us in writing to keep it.
>
> **How to stop**
> - Tell [name] by WhatsApp or phone. We stop the same day. Your current POS was never switched off, so nothing changes for your customers.
>
> **Real billing.** Counter will not be used for real bills during this pilot. Moving to real billing would be a separate decision, only after your tax adviser approves the invoice setup and our release checks pass.
>
> **Pricing.** There is no price yet and nothing to pay during the pilot. As part of the test we will ask your view on a few pricing options — for example:
> - **A.** One plan per outlet that includes the first billing register and the kitchen queue.
> - **B.** A lower base price with the kitchen screen and extra registers as add-ons.
> - **C.** A one-time setup fee plus a lower monthly fee.
>
> These are questions, not offers. Any future price would be written down and agreed separately.

**Pricing experiment notes (internal, not for the venue):** ask each owner what they pay today (software, add-ons, onboarding, support, hardware servicing), which option they would pick and why, and what would make them switch. Record answers verbatim. Do not anchor on a number. Count a preference as evidence only if it is repeated across several owners.

---

## 7. Menu migration checklist

Target CSV columns used by the demo importer:

| Column | Meaning | Rules to check |
| --- | --- | --- |
| `name` | Item name as staff call it | Required; no duplicates within a category; trimmed spaces |
| `category` | Menu section (e.g. Hot drinks) | Required; consistent spelling |
| `price` | Base price in rupees | Required; number ≥ 0; max two decimals; matches the printed menu |
| `station` | `food` or `drinks` | Required; every item routes to a real station |
| `variants` | Sizes or types with price | Format as documented by the importer; each variant has a price |
| `modifiers` | Add-ons/options (e.g. Less ice, Extra cheese) | Price 0 for no-charge options; consistent naming |
| `aliases` | Short names staff use (`cc`) | No alias used by two items |
| `available` | `true`/`false` | Sold-out items set to `false`, not deleted |
| `favorite` | `true`/`false` | Pick the 8–12 most-ordered items with the owner |

### Steps

1. **Get the source.** Preferred: an export from their current POS (CSV/Excel). Otherwise: a clear photo or printed copy of the menu, plus the price list the counter actually uses (these sometimes differ — ask).
2. **Record the source** with date and who gave it.
3. **Map columns.** Match their columns to ours. Write down anything that doesn't fit (combos, time-based prices, happy hour, items taxed differently) — these go on the "unsupported in pilot" list, not into a workaround.
4. **Ask staff for nicknames and initials** they use for items; add them as aliases.
5. **Assign stations** with the kitchen: which items go to food, which to drinks.
6. **Fill the CSV** using the demo's sample file as a template.
7. **Validate in the importer preview.** It must reject bad headers, non-numeric prices and duplicates without saving anything. Fix and retry until the preview is clean.
8. **Commit once** (the import saves all rows or none).
9. **Spot-check 10 items** on screen against the printed menu: name, price, variants, modifiers, station.
10. **Ring three test orders** the owner chooses, including one with a size and one with a note, and check the kitchen ticket.
11. **Owner sign-off** in writing: "Menu checked on [date], [N] items, [list of known differences]."
12. **Record the time taken** from source received to first test receipt, and the number of corrections — this is a benchmark measure.

Note: tax rates per item are **not** part of the demo CSV. Tax configuration comes from the adviser-approved setup (section 3, gate 6).

---

## 8. Support and rollback summary

### Who to call

| Situation | Who | How |
| --- | --- | --- |
| Anything during a pilot shift | Named pilot contact: [name] | WhatsApp/phone [number] |
| No answer within the response target | Backup contact: [name] | Phone [number] |
| Tax / invoice questions | The venue's own tax adviser | Their usual channel — we do not give tax advice |
| Payment disputes | The venue's payment provider or bank | Their merchant helpline |

### Response expectations (hypotheses to test, not promises)

| Severity | Example | Target to test |
| --- | --- | --- |
| Blocking | Can't take orders in Counter | Acknowledge within [15] minutes during pilot hours; venue continues on its existing POS immediately |
| Degraded | Printer not working, kitchen ticket missing | Acknowledge within [30] minutes; workaround the same shift |
| Minor | Wrong item name, report question | Next working day |

Record every support contact (time, issue, time to acknowledge, time to resolve). Support cost is a Months 2–3 decision input.

### Falling back to the old POS mid-shift

During shadow mode the old POS is already the record, so "fallback" just means stopping entry in Counter. Once real billing is ever approved:

1. Cashier says "switching to old POS" to the manager; manager notes the time and the last Counter receipt number.
2. Open orders in Counter: finish payment in Counter if the tender is already taken; otherwise re-enter the order on the old POS and **void it in Counter with reason "moved to old POS"**.
3. Pending UPI in Counter: check the merchant app. If received, confirm in Counter; if not, leave it in the issues queue — do not take a second payment.
4. Kitchen: tell the kitchen verbally which tickets are moved, to avoid duplicate cooking.
5. At close: owner reconciles both systems; the Counter issues queue must be empty or explained.

### Restoring data

- **Demo:** data lives in one browser profile. Before any reset or device change, use CSV export. A cleared browser or new device needs setup again; the demo cannot restore a full database from CSV.
- **Pilot (once a backend exists):** managed Postgres backups; a restore procedure written and **rehearsed on sample data before go-live** (gate 2), with the time it took. A restore is never done on live data without the owner informed and a fresh export taken first.

---

## 9. First-year cost model

### Formula

```
First-year cost =
    software (12 months, incl. GST if charged)
  + add-ons (KDS, extra terminals, captain app, etc.)
  + onboarding / setup (one-time fee, or hours beyond what is included)
  + hardware (billing device, kitchen screen/tablet, receipt printer, cash drawer)
  + hardware servicing / AMC / replacement
  + support (if charged separately, e.g. paid phone support)
  + hosting (only where the venue or we pay for it separately)
  + payment fees (provider charges on UPI/card volume, terminal or sound-box rental)
  + venue staff time for setup and training (hours × cost per hour — measure, don't guess)
```

Compare products **only for the same setup**: one outlet, one billing register, one kitchen queue (food + drinks), one 80 mm printer, same menu size, same support level.

### What was published on 5 December 2026

None of the three benchmarks publish a usable price on the pages checked. All three need a written quote for the same setup before any comparison.

| Cost line | Petpooja | Restroworks | Gofrugal | Counter pilot |
| --- | --- | --- | --- | --- |
| Software | **Quote needed.** Plans Basic/Core/Growth/Scale shown without amounts; page says "Contact us for accurate, localized rates." ([pricing](https://www.petpooja.com/poss/pricing), checked 5 Dec 2026) | **Quote needed.** Page says pricing depends on modules, locations and reusable hardware; quote via form. ([pricing](https://www.restroworks.com/pricing/), checked 5 Dec 2026) | **Quote needed.** Price fields show placeholders; page says pricing page is "undergoing maintenance". Page mentions annual billing "Pay for 10 months and use for a year" and a 20% annual license renewal fee on the one-time model, but no base price. ([plans](https://www.gofrugal.com/plans-pricing.html?business=16&type=foodtruck&vertical=28), checked 5 Dec 2026) | ₹0 during the free pilot (our offer). Post-pilot price: **not set — pricing experiment** |
| KDS / add-ons | **Quote needed.** KDS listed as an add-on, no price | **Quote needed** | **Quote needed.** KDS and "Additional user" listed, no price | Kitchen queue included in the demo; post-pilot packaging is a pricing experiment |
| Onboarding | **Quote needed** (not mentioned) | **Quote needed** | Included service hours on some plans (e.g. Starter 4 h, Standard 6 h, Professional 9 h); Basic/Elite "On-boarding services extra" — fee **quote needed** | Founder time (record hours) |
| Hardware | **Quote needed** | **Quote needed.** Page says existing terminals, printers and tablets can be reused | **Quote needed** (not mentioned) | Venue's existing devices where compatible; extra items: see hardware table below |
| Servicing / AMC | **Quote needed** | **Quote needed** | **Quote needed** | Not offered; hardware warranty is the seller's |
| Support | **Quote needed** | **Quote needed** | Email and 24×7 chat stated; "paid phone support" price **quote needed** | Founder-run during pilot; cost recorded |
| Hosting | Included in vendor plan (assumed cloud) — **confirm in quote** | **Confirm in quote** | Cloud vs on-premise options shown — **confirm in quote** | See Neon line below |
| Payment fees | Depends on the venue's payment provider, not the POS — **quote needed from provider** | Same | Same | Same — Counter does not process payments |

**Counter pilot hosting (published, 5 Dec 2026, [Neon pricing](https://neon.com/pricing)):** Free plan $0/month (not a trial; limits listed on the page include 1 GB storage per project and 100 CU-hours per project). Launch plan is usage-based with no monthly minimum: $0.106 per compute-unit-hour and $0.35 per GB-month storage. A monthly rupee figure for one outlet is **not estimated** — measure actual usage during the pilot. Application hosting (the API server) cost: **quote needed**, not yet checked.

### Indicative hardware prices (Indian online listings, checked 5 Dec 2026)

These are single listings for orientation only. Prices on marketplaces change, may exclude GST or delivery, and are not a quote. Get a quote for the venue's chosen model.

| Item | Listing | Listed price | Source |
| --- | --- | --- | --- |
| 80 mm thermal receipt printer, USB + Bluetooth | Shreyans SRS-KP307 3-inch with autocutter (seller in Mumbai) | ₹5,000 | [IndiaMART category page](https://m.indiamart.com/impcat/thermal-printer.html), 5 Dec 2026 |
| 80 mm thermal receipt printer | Utkarsh 2.0 80 mm with auto cutter | ₹6,999 | [IndiaMART category page](https://m.indiamart.com/impcat/thermal-printer.html), 5 Dec 2026 |
| 80 mm thermal receipt printer, USB | Citizen CTS-150 | ₹10,030 | [IndiaMART category page](https://m.indiamart.com/impcat/thermal-printer.html), 5 Dec 2026 |
| 58 mm thermal printer | — | **Quote needed** (not checked) | — |
| Android tablet (11-inch) | Samsung Galaxy Tab A9+ Wi-Fi 4 GB/64 GB | ₹18,999 — **stale:** the page dates this price to 27 Apr 2024; treat as **quote needed** | [Smartprix](https://www.smartprix.com/tablets/samsung-galaxy-tab-a9-plus-tablet-wi-fi-4gb-ppd1hpqd4gll), viewed 5 Dec 2026 |
| Cash drawer, stand, paper rolls | — | **Quote needed** | — |

Flipkart printer listings checked on 5 Dec 2026 did not show a price in the fetched page, so they are not used.

### Before comparing

Ask each vendor for a **written quote for the identical setup** above, itemized by the lines in the formula, with GST shown separately and the renewal price for year two. Until those quotes exist, any "Counter is cheaper" claim is unsupported and must not be made.

---

## 10. Pilot metrics and how to measure them honestly

### Targets (from the brief; report actual numbers only when measured)

| Metric | Target |
| --- | --- |
| First-time cashiers completing the common bill **unassisted** | At least 4 of 5 |
| Median time for the defined three-line order, after 5 minutes of onboarding | ≤ 30 seconds |
| Owner explains the sample shift variance **and** locates the unresolved tender | Under 2 minutes |

### The fixed task: the three-line takeaway order

Two chai at ₹30 each; one cold coffee at ₹160 with "Less ice" (no charge); one paneer sandwich at ₹190 with the note "Cut in half". Subtotal ₹410; with the **synthetic** 5% demo tax, total ₹430.50; customer pays ₹500 cash; change ₹69.50.

### Definitions

| Item | Definition |
| --- | --- |
| **Start** | Tester says "go" with the register on an empty takeaway cart and hands off; timer starts on "go". |
| **End** | The sale is saved and the change due (₹69.50) is shown on screen. Printing is **not** part of the timed task (record print separately). |
| **Unassisted** | No verbal or physical help from anyone after "go". Reading on-screen text is allowed. Any hint = assisted. |
| **Error** | Wrong item, quantity, modifier, note, order type or tender at the end; or a correction during the task (count both separately). |
| **Onboarding** | Exactly 5 minutes, same script for everyone: what the screen shows, how to search, how to add a note, how to take cash. Not the fixed task itself. |
| **Owner task start/end** | Start: owner is on the shift close screen of the prepared sample shift and is asked "Why is cash off, and which payment is still unresolved?" End: owner states the variance reason and points to the unresolved tender. Correct answer required. |

### How to run it

- **Sample size:** 5 first-time cashiers per round (people who have never used Counter). Report each person's result, not just the median. **Do not report p90** with 5 people — it is not meaningful. Small samples guide iteration; they do not prove claims.
- **Hardware:** record device make/model, screen size, OS, browser and version, input method (touch or keyboard), network state. Run the same script on touch (1024 × 768 tablet) and keyboard (1366 × 768 laptop); report them separately.
- **Software:** record the Counter build/version and date.
- **Comparison with the incumbent:** only with permission, same fixture, same device where possible, equal practice time on both, and alternate which system goes first.
- **Recording:** one observer with a stopwatch and the sheet below; video only with written consent, never of customers.
- **Honesty rules:** count every attempt, including failures and abandoned ones. If a test is blocked or skipped, write down why. Don't coach between attempts. Don't drop "outliers".

### Record sheet (one row per attempt)

| Date | Venue code | Tester code | Device / input | Build | Onboarding done (Y/N) | Time (s) | Unassisted (Y/N) | Errors | Corrections | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | | |

### Pilot operations metrics (also track)

- Shadow shifts completed and **reconciled** (count and total match with the venue's POS): target at least 3 before any go-live discussion.
- Lost or duplicate financial records: must be **0**.
- Menu migration: time from source received to first test receipt; number of corrections.
- Outage drill: time to recover; any lost/duplicated bill.
- Support contacts per shift; time to acknowledge; time to resolve.
- Owner's willingness-to-pay answers (verbatim) for the pricing options in section 6.

---

## Sources checked on 5 December 2026

- Petpooja pricing: https://www.petpooja.com/poss/pricing and https://petpooja.com/pricing (no amounts published)
- Restroworks pricing: https://www.restroworks.com/pricing/ (quote-only)
- Gofrugal plans and pricing: https://www.gofrugal.com/plans-pricing.html?business=16&type=foodtruck&vertical=28 (placeholders; page under maintenance)
- Neon pricing: https://neon.com/pricing
- IndiaMART thermal printers: https://m.indiamart.com/impcat/thermal-printer.html
- Smartprix Galaxy Tab A9+: https://www.smartprix.com/tablets/samsung-galaxy-tab-a9-plus-tablet-wi-fi-4gb-ppd1hpqd4gll (price dated 27 Apr 2024)
- Flipkart printer listings (no price in fetched page): https://www.flipkart.com/shreyans-80mm-thermal-billing-printer-autocutter-receipt/p/itm0b2960231e655, https://www.flipkart.com/posbox-80mm-3-inch-usb-lan-desktop-thermal-printer-auto-cutter/p/itm7868d9ac8289e
- Compliance references from the brief: CBIC invoice rules, CBIC rates, GSTN e-invoicing overview, FSSAI bill order, MeitY Gazette (linked in section 3)
