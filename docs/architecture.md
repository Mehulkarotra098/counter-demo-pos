# Counter Demo: architecture

## Now: Next.js and Neon Postgres, five restaurants (December 2026)

The demo was rebuilt as a web app with a server. Everything from "The original browser-only design" onwards describes the first version and is kept as history; the engine rules it describes (money in paise, ledger invariants, kitchen deltas, shift close) still hold, but where it mentions Dexie, IndexedDB, the service worker or offline billing, read "Postgres on the server" instead.

| Part | Where | What it does |
| --- | --- | --- |
| Restaurants | `src/domain/outlets.ts` | Five showcase restaurants and one hidden test restaurant (`e2e`). Each has a Postgres schema (`o_<slug>`), a lock key, a menu, an accent colour and a trading profile. |
| Engine | `src/db/repo.ts` | The only code that changes data. Runs on the server, inside one Postgres transaction per request, under `pg_advisory_xact_lock(746002, <restaurant>)`. |
| Request scope | `src/server/scope.ts`, `src/db/db.ts` | AsyncLocalStorage carries the restaurant and its database for the request, so the engine needs no restaurant argument. |
| Storage | `src/server/pgdb.ts`, `schema.ts`, `driver.ts` | Each table keeps a `doc` jsonb column plus the indexed columns the engine queries. `public.schema_meta` holds the schema version; migration runs on first use under its own lock. `pg` on Vercel (Neon), PGlite locally and in tests. |
| API | `src/app/api/o/[outlet]/rpc/[op]`, `.../sync` | One route per engine operation (arguments checked with zod) and a change feed: a revision number per restaurant, plus deletions. The first load is a window: menu and settings, the open shift, the last 36 hours, and any shift those rows belong to. |
| Browser | `src/client/` | Calls the API and keeps a copy of the window it was sent, so screens read instantly. It polls for changes every two seconds while in use and pauses after 30 idle minutes. Nothing is written on the device. |
| Demo trading | `src/sim/`, `src/server/demo.ts` | A seeded plan per restaurant per day, played through the engine with the clock set to each event. *Rebuild* plays 35 days in memory and writes them in one transaction. *Advance* (at most every 45 s, when a register or the dashboard is opened) plays from where it stopped to now and writes back only changed rows. Every event has its own instant, so a run can stop and resume anywhere with the same result. |
| Dashboard | `src/server/dashboard.ts`, `src/admin/` | SQL over every restaurant's schema (`union all` with the restaurant's slug), India-time business days ending at 4 am. One request returns the figures for the chosen period, the period before it for comparison, today's live state, the heatmap of the last four weeks, items, staff, shift closes and exceptions. Charts are hand-built SVG with tooltips, keyboard focus and a table view each. |

**Guards.** The five showcase restaurants refuse `resetDemo`, `restoreAll` and `exportAll`: a month of history would exceed a function's 4.5 MB reply, and a visitor must not be able to wipe them. *Rebuild history* has a 10-minute cooldown per restaurant. Tests strip every database address before they run, so they can never reach the live database.

---

# The original browser-only design

_Status: written 5 December 2026 against the browser-only code. "Counter Demo" is a working name; all data is synthetic._

**What exists today:** a browser-only POS demo for one café register. React 18 + strict TypeScript + Vite, a Workbox service worker (via `vite-plugin-pwa`) for the app shell, and Dexie 4 over IndexedDB for every record. There is **no backend, no account system, no real payment, no real tax setup and no direct printer control**.

**What is only designed:** the pilot additions — a local outbox, one TypeScript outlet API, managed Postgres, real authentication with enrolled devices, a verified payment-provider adapter and a printer bridge. Nothing in the "Designed (pilot, not built)" diagrams below has code behind it.

Every diagram is labelled **Implemented (demo)** or **Designed (pilot, not built)**.

Short glossary for readers new to POS: **KOT / kitchen ticket** = the slip that tells the kitchen what to make. **Tender** = how a bill was paid (cash, UPI). **Shift close / Z-report** = end-of-day count of the cash drawer against what the system expects. **Ledger** = the permanent record of sales, tenders and refunds. **Paise** = 1/100 of a rupee.

---

## 1. Module map

```
src/
  domain/   pure TypeScript, no React, no Dexie — unit-tested in src/test/
  db/       Dexie schema + transactional operations (the only code that writes data)
  ui/       React screens; they call db/repo.ts and render liveQuery results
```

| Layer | File | What it does |
| --- | --- | --- |
| domain | `money.ts` | `Paise` type, `assertPaise`, half-up `roundDiv`, largest-remainder `allocate`, `formatINR` (Indian grouping), `parseRupees`, `toRupeeString` for CSV |
| domain | `tax.ts` | `DEMO_TAX` (synthetic 5% exclusive), `discountAmount`, `computeTotals`, `orderTotals`, `saleLines` (sale snapshot), `changeDue` |
| domain | `order.ts` | `addLine`, `setQty`, `setNote`, `replaceLine`, `assertEditable`/`OrderLockedError`, `liveLines` |
| domain | `kitchen.ts` | `kitchenDelta`: per-station additions and cancellations not yet sent (`qty` vs `sentQty`) |
| domain | `businessDate.ts` | `OUTLET_TZ = 'Asia/Kolkata'`, `DEFAULT_CUTOFF_HOUR = 4`, `businessDate()`, IST formatters |
| domain | `ids.ts` | `newId(prefix)` (`crypto.randomUUID`), `payloadHash` (stable stringify + 64-bit FNV-style hash) |
| domain | `csv.ts` | RFC 4180 `parseCsv`, formula-safe `csvCell`/`toCsv`, menu import mapping and validation |
| domain | `search.ts` | Counter search: aliases, name start, partial words, initials, contains, category |
| domain | `types.ts` | All record types (`Order`, `KitchenTicket`, `Sale`, `Tender`, `Refund`, `Shift`, `OpRecord`, …) |
| db | `db.ts` | `CounterDB` (Dexie, database `counter-demo`, version 1), 13 tables, `LEDGER_TABLES` |
| db | `repo.ts` | Every write as a Dexie `rw` transaction: `openShift`, `sendToKitchen`, `checkoutCash`, `startUpi`, `confirmUpi`, `closeUpiAttempt`, `voidOrder`, `refundSale`, `recordPrint`, `closeShift`, `exportAll`, `restoreAll`, `resetDemo`, … |
| db | `exports.ts` | `shiftCsv`, `transactionsCsv`, `download` (adds a UTF-8 BOM for Excel) |
| db | `seed.ts` | `seedExampleDay`: builds yesterday's closed shift through the same repo functions |
| ui | `App.tsx`, `screens/*`, `components/*`, `store.ts` | Hash routes `#/register`, `#/kitchen`, `#/orders`, `#/close`, `#/menu`, `#/settings`; status pills; storage-blocked screen; role picker |
| entry | `main.tsx`, `vite.config.ts` | React root; service worker registration (production builds only) |

**Money is an integer number of paise everywhere** — menu prices, order lines, totals, tenders, refunds, float and counted cash. Rupees appear only when formatting for display (`formatINR`) or CSV (`toRupeeString`), and when parsing what a cashier types (`parseRupees`, which rejects more than two decimals).

---

## 2. System diagrams

### 2a. System — Implemented (demo)

One browser profile on one device. The register and the kitchen queue are two tabs (or windows) of the same app reading the same IndexedDB database. Dexie's `liveQuery` (via `useLiveQuery`) re-runs queries when another tab of the same origin commits a change, so new tickets appear in the kitchen tab without a server.

```mermaid
flowchart LR
  SW[Service worker<br/>Workbox precache]
  R[Register tab<br/>Register, Payment, Orders]
  L[(Local register data<br/>IndexedDB via Dexie)]
  K[Kitchen queue<br/>same profile, other tab]
  P[Receipt preview<br/>and browser print]
  C[Shift close screen]
  SW -->|Serves app shell and assets offline| R
  SW -->|Serves app shell| K
  R -->|Save orders, tickets, sales, tenders in transactions| L
  L -->|liveQuery pushes new tickets across tabs| K
  K -->|setTicketStatus new, preparing, ready| L
  L -->|Read saved sale and tenders| P
  P -->|Record print request first| L
  L -->|shiftSummary reads sales, tenders, refunds| C
  C -->|closeShift writes close snapshot| L
```

### 2b. System — Designed (pilot, not built)

Keeps the same frontend and `domain/` modules. Adds a transactional outbox, one TypeScript API, managed Postgres (Neon is a candidate), real authentication with enrolled devices and outlet-scoped permissions, a verified tender adapter for an approved payment provider, and — only if the outlet's hardware needs it — a printer bridge or small LAN relay. One active billing register per outlet until multi-register concurrency is designed and tested. **None of this is built.**

```mermaid
flowchart LR
  subgraph Outlet["Outlet devices (designed, not built)"]
    R[Register app<br/>same React + domain code]
    L[(Local IndexedDB<br/>ledger + outbox)]
    K[Kitchen screen]
    PB[Printer bridge or LAN relay<br/>later choice per outlet]
    PR[Receipt and KOT printers]
  end
  subgraph Cloud["Managed deployment (designed, not built)"]
    API[Outlet API<br/>single TypeScript service]
    AUTH[Auth, sessions,<br/>enrolled devices]
    DB[(Managed Postgres<br/>e.g. Neon)]
    TA[Verified tender adapter]
  end
  PSP[Payment provider<br/>or acquiring bank]
  R -->|Write sale and outbox event in one transaction| L
  L -->|Replay outbox with device and event IDs| API
  API -->|Ack per event ID| L
  API -->|Check token, device, outlet scope, role| AUTH
  API -->|Idempotent ingest, migrations, backups| DB
  API -->|Kitchen tickets for other devices| K
  R -->|Print job| PB
  PB -->|Status only if bridge reports it| PR
  PSP -->|Signed webhook, raw body| TA
  TA -->|Verified amount, currency, merchant, ref| API
```

---

## 3. Cashier-to-kitchen sequence — Implemented (demo)

`sendToKitchen(ctx, orderId, opId)` runs in one Dexie transaction over `orders`, `tickets`, `meta`, `audit`, `ops`. It:

1. Returns the tickets already created for this `opId` if the operation was seen before (`priorOp`).
2. Computes `kitchenDelta(o.lines)` — per station, units added since the last send become **additions**, units removed after sending become **cancellations**. Nothing already sent is dropped silently: `setQty` keeps a sent line at `qty: 0` until the cancellation goes out.
3. Assigns a pickup token if the order has none (`assignToken`, sequence `tokenSeq:<businessDate>`).
4. Creates one ticket per station. The first ticket for an order and station is `kind: 'new'`; later ones are `addition` or `cancellation` with `linkedTo`/`linkedCode` pointing at that first ticket. Codes come from the global `ticketSeq`: `R1-K0001`, `R1-K0002`, …
5. Sets every live line's `sentQty = qty`, drops zero-quantity lines, moves `draft → sent`, writes an `ops` record and an audit event `kitchen.send`.

```mermaid
sequenceDiagram
  actor Cashier
  participant UI as Register screen
  participant Repo as repo.ts
  participant DB as Dexie (IndexedDB)
  participant KT as Kitchen tab
  actor Cook
  Cashier->>UI: Tap items, variants, modifiers, notes
  UI->>Repo: addItem / changeQty (mutateOrder)
  Repo->>DB: Put updated draft order
  Cashier->>UI: Send to kitchen
  UI->>Repo: sendToKitchen(orderId, new opId)
  Note over Repo,DB: One rw transaction on orders, tickets, meta, audit, ops
  Repo->>DB: priorOp check on ops table
  Repo->>Repo: kitchenDelta per station
  Repo->>DB: assignToken via tokenSeq for business date
  Repo->>DB: Add ticket per station (new, or addition and cancellation linkedTo first ticket)
  Repo->>DB: Set sentQty to qty, status draft to sent
  Repo->>DB: recordOp and audit kitchen.send
  DB-->>KT: liveQuery re-runs in other tab
  KT->>Cook: Ticket R1-K0001 shows as New
  Cook->>KT: Start, then Ready
  KT->>Repo: setTicketStatus preparing, then ready
  Repo->>DB: Update ticket status and statusAt, audit ticket.status
```

`voidOrder` uses the same pattern: for each station that has sent lines it adds a `kind: 'void'` ticket linked to the first ticket, so the kitchen is told to stop.

---

## 4. Checkout and idempotency — Implemented (demo)

The payment dialog (`PaymentDialog` in `ui/screens/Payment.tsx`) creates **one operation ID per attempt** (`opRef = useRef(newId('op'))`). A double-click or retry sends the same `opId`. If the attempt fails with an error, the dialog generates a fresh `opId` for the next try.

`checkoutCash` runs in one `rw` transaction over `orders`, `sales`, `tenders`, `meta`, `audit`, `ops`, `shifts`:

- **`ops` table check** (`priorOp`): same `opId` + same `kind` + same `payloadHash` → return the saved sale (`alreadySaved: true`). Same `opId` with a different payload or kind → `OpReusedError`, nothing saved.
- **Existing-sale check**: `sales.where('orderId')` — if this order already has a sale (from another tab, or a new `opId` after reload), return it with `alreadySaved: true`. The `&orderId` unique index is the database-level backstop: a second `sales.add` for the order would fail and abort the whole transaction.
- **Guards**: order exists, not `voided`, not `awaiting_payment` (a UPI attempt is pending), not empty, a shift is open, cash received ≥ total.
- **Atomic write**: sale snapshot (`finalizeSale`: next `receiptSeq`, token if missing, line and tax snapshot), order → `completed` with `saleId`, tender `status: 'confirmed'` with `tendered` and `change`, `ops` record, audit `sale.complete`. All or nothing.

`confirmUpi` follows the same structure (ops check, existing-sale check, then sale + tender confirmation + merchant record match in one transaction).

**Reload after commit.** If the browser reloads after the transaction commits but before "Sale saved" shows, the sale is already stored. `finalizeSale` cleared `activeOrderId` inside the same transaction, so the register opens a fresh cart, and the Register screen shows a **"Last sale R1-00000N"** link to `#/orders/<orderId>`; the Orders screen lists the sale with its receipt, tenders, tickets and audit trail. The browser test suite exercises this with a test-only pause after commit (`testHooks.pauseAfterCommit`); see `docs/evidence/08-recovered-after-interrupt.png`. Unit test `ledger.test.ts` runs two calls with the same `opId` and one with a new `opId` in parallel and asserts exactly one sale and one confirmed tender.

```mermaid
sequenceDiagram
  actor Cashier
  participant PD as PaymentDialog
  participant Repo as checkoutCash
  participant DB as Dexie (IndexedDB)
  Note over PD: opRef holds one opId for this attempt
  Cashier->>PD: Enter cash, tap Complete (maybe twice)
  PD->>Repo: checkoutCash(orderId, tendered, opId)
  Note over Repo,DB: One rw transaction on orders, sales, tenders, meta, audit, ops, shifts
  Repo->>DB: ops.get(opId)
  alt Same opId and same payload hash
    DB-->>Repo: Saved sale ID
    Repo-->>PD: Saved sale, alreadySaved true
  else Same opId, different payload
    Repo-->>PD: Throw OpReusedError, nothing written
  else New opId
    Repo->>DB: sales where orderId (unique &orderId)
    alt Sale already exists for order
      Repo-->>PD: Existing sale, alreadySaved true
    else No sale yet
      Repo->>DB: Add sale snapshot with receiptNo R1-000001
      Repo->>DB: Order status completed, add tender confirmed
      Repo->>DB: recordOp and audit sale.complete
      Repo-->>PD: New sale, alreadySaved false
    end
  end
  PD->>Cashier: Sale saved, change due
  Note over Cashier,DB: Reload after commit but before confirmation: the sale is already stored. Register shows the Last sale link and Orders lists it.
```

---

## 5. Outage and replay

### 5a. Offline — Implemented (demo)

There is no server, so an internet outage changes nothing about saving: every write already goes to IndexedDB. The service worker serves the precached shell. The "Online/Offline" pill is only a browser hint (`navigator.onLine`).

```mermaid
sequenceDiagram
  participant B as Browser
  participant SW as Service worker
  participant App as Register app
  participant DB as IndexedDB
  Note over B,DB: Implemented (demo)
  B->>SW: Load app while offline
  SW-->>B: index.html and bundled assets from precache
  App->>DB: All orders, tickets, sales, shifts written locally
  App-->>B: Online/Offline pill is only a browser hint
  Note over App,DB: There is no server, so nothing queues and nothing replays
```

### 5b. Outbox and replay — Designed (pilot, not built)

Each ledger write would add an outbox event in the **same local transaction**. Each event carries device ID, event ID, entity version, payload version, attempt state and last acknowledgment. The server validates tenant, outlet and permissions per event, deduplicates repeated event IDs, rejects a reused ID with a different payload (the same rule `priorOp` applies locally today), and the client trims an event only after recording the server's acknowledgment. Merge rules are chosen per entity; completed financial records are never merged, only appended. Catch-up after stale credentials or a long outage must be tested before the pilot.

```mermaid
sequenceDiagram
  participant App as Register app
  participant OB as Local outbox
  participant API as Outlet API
  participant PG as Postgres
  Note over App,PG: Designed (pilot, not built)
  App->>OB: Ledger write plus outbox event in one transaction
  Note over OB: deviceId, eventId, entityVersion, payloadVersion, attemptState, lastAck
  loop Retry with backoff until acknowledged
    OB->>API: POST batch of events
    API->>API: Check credentials, outlet scope, role
    API->>PG: Look up eventId
    alt New eventId
      API->>PG: Apply event in a transaction
      API-->>OB: Ack eventId
    else Same eventId and same payload hash
      API-->>OB: Ack again, no second write
    else Same eventId, different payload
      API-->>OB: Reject and raise a conflict to resolve
    end
  end
  OB->>OB: Record ack, then trim acknowledged events
```

---

## 6. Entity diagram — Implemented (demo)

These are the actual Dexie tables in `CounterDB` (`src/db/db.ts`, schema version 1). Indexes marked `&` are unique: `tickets.&code`, `sales.&orderId`, `sales.&receiptNo`, `merchant.&ref`, `refunds.&saleId`. Order lines live inside the `orders` row (`lines: OrderLine[]`), not in a separate table. The diagram shows key fields only.

```mermaid
erDiagram
  shifts ||--o{ orders : "shiftId"
  orders ||--o{ tickets : "orderId"
  tickets ||--o{ tickets : "linkedTo first ticket"
  orders ||--o| sales : "orderId unique"
  orders ||--o{ tenders : "orderId"
  sales ||--|{ tenders : "tenderIds and saleId"
  sales ||--o| refunds : "saleId unique"
  sales ||--o{ prints : "saleId"
  tenders ||--o| merchant : "matchedTenderId"
  shifts ||--o{ sales : "shiftId"
  shifts ||--o{ refunds : "shiftId"
  shifts ||--o{ issues : "shiftId"
  menu ||..o{ orders : "copied into lines"
  orders {
    string id PK
    string status
    string shiftId
    number token
    string businessDate
    json lines "OrderLine with sentQty"
    bool held
    string saleId
  }
  tickets {
    string id PK
    string code UK
    string orderId
    string station
    string kind
    string status
    string opId
  }
  sales {
    string id PK
    string orderId UK
    string receiptNo UK
    string shiftId
    json lines "SaleLine snapshot"
    json totals
    json tax "TaxProfile snapshot"
    string opId
  }
  tenders {
    string id PK
    string orderId
    string method "cash or upi_sim"
    string status
    number amount
    string saleId
  }
  refunds {
    string id PK
    string saleId UK
    string shiftId
    number amount
  }
  merchant {
    string id PK
    string ref UK
    string forTenderId
    string matchedTenderId
  }
  shifts {
    string id PK
    string status
    number openingFloat
    json close "ShiftCloseSnapshot"
  }
  menu {
    string id PK
    string name
    number price
    string station
  }
  issues {
    string id PK
    string kind
    string status
    string orderId
  }
  prints {
    string id PK
    string saleId
    number copy
    bool duplicate
  }
  audit {
    string id PK
    string at
    string entity
    string entityId
  }
  ops {
    string opId PK
    string kind
    string payloadHash
    string resultId
  }
  meta {
    string key PK
    json value
  }
```

| Table | Primary key and indexes (exact Dexie schema) | Notes |
| --- | --- | --- |
| `menu` | `id, category, sort, name` | Seeded from `src/data/sample-menu.csv` |
| `orders` | `id, status, shiftId, token, businessDate, updatedAt, saleId` | Lines embedded, with `sentQty` |
| `tickets` | `id, &code, orderId, station, status, createdAt` | Kitchen tickets; amendments `linkedTo` the first |
| `sales` | `id, &orderId, &receiptNo, shiftId, businessDate, createdAt` | Append-only snapshot |
| `tenders` | `id, orderId, shiftId, status, method, saleId, createdAt` | `cash` or `upi_sim` |
| `merchant` | `id, &ref, forTenderId, matchedTenderId, receivedAt` | **Simulated** merchant-app records |
| `refunds` | `id, &saleId, shiftId, createdAt` | Full cash refunds only, linked to the sale |
| `shifts` | `id, status, registerId, openedAt, businessDate` | `close` holds the close snapshot |
| `issues` | `id, status, kind, orderId, createdAt` | `upi_superseded`, `possible_duplicate_collection`, `unmatched_merchant_record` |
| `prints` | `id, saleId, requestedAt` | Print requests, with `copy` and `duplicate` |
| `audit` | `id, at, entity, entityId` | Actor, role, action, reason, detail |
| `ops` | `opId, kind` | Idempotency records: `payloadHash`, `resultId` |
| `meta` | `key` | `register`, `settings`, `activeOrderId`, `receiptSeq`, `ticketSeq`, `tokenSeq:<date>`, `menuCleared` |

---

## 7. State diagrams

### 7a. Order — Implemented (demo)

`editable()` allows changes only in `draft` and `sent`. A cash sale can complete straight from `draft` (no kitchen send needed). `voidOrder` refuses `completed` orders ("corrected with a refund, not a void") and refuses while a UPI attempt is pending.

```mermaid
stateDiagram-v2
  [*] --> draft: newOrder
  draft --> sent: sendToKitchen
  sent --> sent: sendToKitchen again (additions, cancellations)
  draft --> awaiting_payment: startUpi
  sent --> awaiting_payment: startUpi
  awaiting_payment --> sent: closeUpiAttempt, lines were sent
  awaiting_payment --> draft: closeUpiAttempt, nothing sent
  draft --> completed: checkoutCash
  sent --> completed: checkoutCash
  awaiting_payment --> completed: confirmUpi
  draft --> voided: voidOrder
  sent --> voided: voidOrder
  completed --> [*]
  voided --> [*]
  note right of draft
    held is a flag, not a state.
    holdOrder and resumeOrder toggle it
    on draft or sent orders.
  end note
```

### 7b. Kitchen ticket — Implemented (demo)

Statuses are `new`, `preparing`, `ready` (`TicketStatus`), changed by `setTicketStatus` from the kitchen screen. Tickets progress independently of the order and of payment. Cancellation and void tickets skip `preparing`: the cook taps "Got it" and the UI labels the `ready` status "Seen". The kitchen view hides `ready` tickets after 15 minutes.

```mermaid
stateDiagram-v2
  state "Food or drink ticket (kind new or addition)" as Work {
    [*] --> new
    new --> preparing: Start
    preparing --> ready: Ready
    ready --> preparing: Undo
  }
  state "Change ticket (kind cancellation or void)" as Change {
    [*] --> new2
    new2 --> ready2: Got it
    ready2 --> new2: Undo
  }
  state "new" as new2
  state "ready, shown as Seen" as ready2
```

### 7c. Payment attempt / tender — Implemented (demo)

Payment state lives on `tenders`, separate from the order's fulfilment. Cash tenders are written `confirmed` inside `checkoutCash`. Simulated UPI starts `pending` (`startUpi`, which also moves the order to `awaiting_payment` and locks it) and ends `confirmed` only when staff match a simulated merchant record with the exact amount (`confirmUpi`), or `cancelled` / `superseded` via `closeUpiAttempt`. A merchant record that arrives after the attempt was closed, or for an order paid another way, raises an `issues` row instead of a second sale. Refunds are separate `refunds` rows, never a tender status.

```mermaid
stateDiagram-v2
  state "Cash tender" as Cash {
    [*] --> confirmed_cash: checkoutCash writes it confirmed
    confirmed_cash --> [*]
  }
  state "Simulated UPI tender" as Upi {
    [*] --> pending: startUpi
    pending --> confirmed: confirmUpi, merchant record amount matches
    pending --> cancelled: closeUpiAttempt, customer did not pay
    pending --> superseded: closeUpiAttempt, switching to cash
    confirmed --> [*]
    cancelled --> [*]
    superseded --> [*]
  }
  state "confirmed" as confirmed_cash
  note right of Upi
    Only confirmed tenders count in shiftSummary.
    A refund is a separate refunds row linked by saleId.
  end note
```

### 7d. Sync event — Designed (pilot, not built)

```mermaid
stateDiagram-v2
  [*] --> queued: Written with the ledger change
  queued --> sending: Device online, credentials valid
  sending --> acknowledged: Server ack for eventId
  sending --> retry_wait: Network error or 5xx
  retry_wait --> sending: Backoff elapsed
  sending --> rejected: Reused eventId with different payload, or permission denied
  rejected --> action_required: Shown to manager to resolve
  action_required --> queued: Resolved and re-queued
  acknowledged --> trimmed: Ack recorded, then removed from outbox
  trimmed --> [*]
```

---

## 8. Money and tax rules (as implemented)

All in `src/domain/money.ts` and `src/domain/tax.ts`.

1. **Integer paise.** `assertPaise` rejects anything that is not a safe integer.
2. **Line gross** = (`unitPrice` + sum of modifier prices) × `qty`. `unitPrice` is the variant price snapshotted on the order line when it was added.
3. **Discount.** Percent discounts are in basis points: `roundDiv(subtotal × bp, 10000)` (half-up). Fixed discounts are capped at the subtotal. The discount is split across lines with `allocate(discount, gross)` — **largest remainder; ties go to the earlier line**, so the split is deterministic and always sums to the discount.
4. **Tax, once per rate.** For each distinct rate, tax is computed once on the group's discounted (net) amount, rounded half-up, then split across that group's lines with `allocate`. Line taxes therefore always add up to the bill tax.
   - **Exclusive:** `tax = roundDiv(net × rateBp, 10000)`; `total = taxable + tax`.
   - **Inclusive:** `taxable = roundDiv(net × 10000, 10000 + rateBp)`; `tax = net − taxable`; total equals the price.
5. **Half-up rounding** is `roundDiv(n, d) = floor((2n + d) / 2d)` for non-negative integers.
6. **The demo tax is synthetic:** `DEMO_TAX` = "Synthetic tax 5% (demo only)", `mode: 'exclusive'`, `rateBp: 500`, `synthetic: true`. It is not a GST setup and receipts say **DEMO RECEIPT · NOT A TAX INVOICE**.

**Canonical fixture** (`money-tax.test.ts` and `ledger.test.ts`): 2 × Chai ₹30 + Cold Coffee ₹160 (Less ice, ₹0) + Paneer Sandwich ₹190 →
subtotal **₹410.00** (41000 paise), synthetic 5% tax **₹20.50** (2050), total **₹430.50** (43050); cash ₹500 → change **₹69.50** (6950).

**Golden cases in `src/test/money-tax.test.ts`:**

| Case | Input | Expected |
| --- | --- | --- |
| Half-up | `roundDiv(5, 2)`, `roundDiv(4, 2)` | 3, 2 |
| Allocation | `allocate(100, [1,1,1])`; `allocate(1, [1,1])`; `allocate(0, [5,5])` | `[34,33,33]`; `[1,0]`; `[0,0]`; and `allocate(997, [3,7,11,13])` sums to 997 |
| Exclusive, fractional | ₹33.33 × 3 = 9999 paise at 5% (499.95) | tax 500, total 10499 |
| Inclusive | ₹100 inclusive of 5% (10000/1.05 = 9523.81) | taxable 9524, tax 476, total 10000 |
| 10% discount on fixture | lines 6000 / 16000 / 19000 | discount 4100 split `[600,1600,1900]`; taxable 36900; tax 1845; total 38745 |
| Fixed ₹10 over three ₹10 lines | 1000 over `[1000,1000,1000]` | `[334,333,333]` (tie → earlier line); total 2100 |
| Cap | fixed ₹90 on ₹50 subtotal | 5000 |
| Mixed rates | ₹100 at 5% + ₹100 at 18% | tax 500 + 1800 |
| Parsing | `parseRupees('₹1,000.5')`, `'12.345'`, `'-5'` | 100050, null, null |

**Snapshots on finalisation.** `finalizeSale` writes `Sale.lines` (`SaleLine`: name, variant, modifiers, note, qty, unit price incl. modifiers, gross, discount, taxable, tax, total), `Sale.totals`, a copy of the tax profile (`tax: { ...DEMO_TAX }`) and a copy of the discount (reason, approver, time). Order lines already snapshot names and prices when added. Editing or re-importing the menu (`updateItem`, `commitMenuImport`) therefore never changes an old sale, receipt or export.

---

## 9. Ledger invariants and how each is enforced

| Invariant | Enforcement in code |
| --- | --- |
| At most one completed sale per order | `sales` unique index `&orderId`; plus an explicit `sales.where('orderId')` check inside `checkoutCash`/`confirmUpi` that returns the existing sale |
| Receipt numbers never repeat | `sales` unique index `&receiptNo`; numbers come from `meta.receiptSeq` incremented inside the sale transaction |
| A sale is refunded at most once | `refunds` unique index `&saleId`; `refundSale` returns the existing refund if present |
| Retries, double-clicks and second tabs do not duplicate | `ops` table: `priorOp` / `recordOp` in `openShift`, `sendToKitchen`, `checkoutCash`, `startUpi`, `confirmUpi`, `voidOrder`, `refundSale`, `closeShift`. Same `opId` + payload → saved result; different payload → `OpReusedError` |
| Sale, tender, order status, op record and audit commit together | One Dexie `rw` transaction per operation; any thrown error (including a unique-index violation) rolls back everything |
| Sale records are immutable | `sales` and `refunds` rows are only ever `add`ed. Tenders change status only while `pending` (then gain `saleId`). Corrections are linked `refunds`, never edits |
| Pending UPI never counts as money | `shiftSummary` sums only `status === 'confirmed'` tenders; pending is reported separately as `pendingUpiCount` / `pendingUpiValue` and listed as an open issue on close |
| Paid orders cannot be changed or voided | `assertEditable` (only `draft`/`sent`); `voidOrder` rejects `completed`; `startUpi` locks the order as `awaiting_payment` |
| A refund links to the original sale and needs an open shift | `Refund.saleId` + `receiptNo`; `refundSale` throws if no shift is open, records cash leaving the **current** shift, and notes in the audit if the sale was in an earlier shift. Demo refunds are full and cash-only |
| Close shift happens once | `closeShift` checks `ops`, then returns the shift unchanged if already `closed`; a variance needs an explanation; the close snapshot (`ShiftCloseSnapshot`) stores summary, counted cash, variance, open-issue count and `opId` |
| Late or duplicate UPI is flagged, not booked | `simulateMerchantPayment` and `closeUpiAttempt` raise `issues` (`possible_duplicate_collection`, `unmatched_merchant_record`, `upi_superseded`); a merchant record can match only one tender (`matchedTenderId`) and only at the exact amount |
| Every money event is traceable | `audit` rows for shift, kitchen, sale, tender, refund, void, discount, print, menu, issue actions; the Orders detail shows the trail across order, sale, tenders, tickets and prints |

**Exceptions, stated plainly:** `restoreAll` and `resetDemo` (Settings, behind confirmation) clear and replace every table, including the ledger. They exist so the demo can be restored or restarted; a pilot must not offer them to staff.

---

## 10. Identity and numbering

| Identifier | Format | Source |
| --- | --- | --- |
| Register internal ID | `reg_<UUID>` | `ensureSetup`, `newId('reg')`, stored in `meta.register` |
| Visible register label | `R1` | Fixed in the demo |
| Outlet | `outlet_demo`, "Demo Café, Mumbai" | Fixed in the demo |
| Record IDs | `ord_`, `kt_`, `sale_`, `td_`, `rf_`, `sh_`, `mr_`, `is_`, `pr_`, `au_`, `op_` + UUID | `newId(prefix)` |
| Receipt number | `R1-000001` | `meta.receiptSeq`, one running series per register; **demo only, not a fiscal invoice series** |
| Kitchen ticket code | `R1-K0001` | `meta.ticketSeq`, unique index `&code` |
| Pickup token | 1, 2, 3 … per business date | `meta['tokenSeq:<businessDate>']`, assigned on first kitchen send, UPI start or sale |
| Timestamps | UTC ISO strings | `new Date().toISOString()` everywhere |
| Business date | `YYYY-MM-DD` in `Asia/Kolkata`, cutoff hour (default 4) | `businessDate(at, cutoffHour)`: a sale at 01:30 IST belongs to the previous day |

Tokens and kitchen codes are deliberately separate from receipt numbers. `resetDemo` clears `meta` (keeping the register identity), so sequences restart after a reset; `restoreAll` brings them back with the backup.

**Before live use:** the fiscal invoice or bill-of-supply numbering — including how it behaves offline — must be designed and approved with the outlet's tax adviser. A multi-register series (non-overlapping per register, or another approved allocation) is future work and must be tested for collisions and gaps.

---

## 11. Printing

- `printReceipt` (`ui/components/Receipt.tsx`) first calls `recordPrint`, which writes a `prints` row and an audit event `print.requested` in one transaction, **then** renders the receipt into the print host and calls `window.print()`.
- The browser cannot report whether paper came out, so the UI says **"Print requested at …"**, never "printed". Cancelling the dialog changes nothing else; the sale is saved regardless.
- `copy` counts prior print requests for the sale; any copy after the first has `duplicate: true` and the receipt prints **DUPLICATE · COPY n**. The Orders screen lists every request (width, copy, who, when).
- Widths: 58 mm and 80 mm, via print CSS.
- Kitchen tickets are on screen only in the demo. A "printed" state belongs to a future printer bridge that reports credible status.

---

## 12. Offline and storage

- **What the service worker caches:** the Workbox precache built by `vite-plugin-pwa` from `globPatterns: ['**/*.{js,css,html,svg,png,woff2,csv,webmanifest}']` — the app shell, JS/CSS bundles, bundled fonts, icons, the manifest and `sample-menu.csv`. `navigateFallback: 'index.html'`, `cleanupOutdatedCaches: true`, `registerType: 'prompt'` (an update shows a refresh prompt rather than reloading mid-sale). No ledger data goes through the cache.
- **Registration:** only in production builds (`import.meta.env.PROD`), so offline testing uses `vite preview` on localhost/HTTPS. In dev the status is `unsupported`.
- **"Offline-ready"** appears only when `swState === 'ready'`, set by `onOfflineReady` (precache finished) or by `onRegisteredSW` when an active worker already controls the page. It is never inferred from `navigator.onLine`.
- **Persistent storage:** on start the app reads `navigator.storage.persisted()`; Settings offers "Ask the browser to keep this data" (`navigator.storage.persist()`) and shows Granted / Not granted / Not requested.
- **Backup and restore:** `exportAll` reads all 13 tables in one read transaction into a JSON file (`format: 'counter-demo-backup', version: 1`); the last export time is shown. `restoreAll` validates format, version and every table, then clears and bulk-adds in one `rw` transaction.
- **Blocked storage:** if `ensureSetup` fails, the app shows "Counter can't save on this device" instead of the register (private window, blocked site data, embedded preview, or quota — `isQuotaError`). A quota error during checkout says plainly that the sale was **not** saved.
- **Scope:** one initialized browser profile. A different browser, device or cleared site data starts empty until a backup is restored.

---

## 13. Security and privacy notes for the pilot

| Topic | Demo today | Pilot requirement |
| --- | --- | --- |
| Permissions | Roles are a UI simulation (`setRole`, demo PIN in `store.ts`); `repo.ts` records the actor but checks no role | Every permission checked on the server; real authentication, session handling, enrolled devices |
| Outlet scoping | Single hard-coded outlet | Every API request and report scoped to tenant and outlet; audit and reports restricted by outlet and role |
| Customer data | None collected; fixtures are synthetic | No customer phone number by default; defined export, access, deletion and retention procedures |
| CSV formula injection | **Implemented:** `csvCell(value, userText)` prefixes `'` to user-typed text starting with `=`, `+`, `-`, `@`, tab or CR; `shiftCsv` and `transactionsCsv` mark the user-text columns; tested in `search-csv.test.ts` | Same rule on every export |
| Payment credentials | None stored; UPI is simulated | Store only provider references needed for reconciliation; never card/UPI credentials |
| Provider confirmation | Staff match a **simulated** merchant record at the exact amount | Designed: verify webhook signatures server-side on the raw body, deduplicate provider event IDs, handle out-of-order events, check status, amount, currency and merchant account before confirming; flag a late success after a cash fallback as a possible duplicate collection |
| Logs and caching | Ledger never in the SW cache | Structured logs without customer or payment data; menus, receipts and exports kept out of public caches |

---

## 14. Known limits of the demo

- **Roles are UI simulation only.** Anyone using the browser can switch to Manager; the repo layer does not enforce roles.
- **Single register.** One register (`R1`), one open shift, one receipt series. No multi-register concurrency.
- **No backend.** No sync, no cloud backup, no multi-device data; nothing to replay after an outage.
- **Same-profile kitchen only.** The kitchen queue must be another tab or window of the same browser profile on the same device. A separate kitchen tablet needs the pilot API or a LAN relay.
- **Browser print only.** No ESC/POS, no printer status, no cash-drawer kick; "print requested" is the strongest claim.
- **Synthetic tax.** One 5% exclusive profile; no GST, HSN/SAC, invoice fields, B2B or e-invoicing.
- **Simulated UPI.** No money moves; the "merchant app" is a table in the same database. Only cash sales can be refunded in-app, and only in full.
- **Last write wins on draft carts across tabs.** Edits are read-modify-write of the whole `orders` row in a transaction, with no version check or conflict prompt; both tabs share one `activeOrderId`. Financial steps (checkout, refund, close) are protected by unique indexes and `ops`, carts are not.
- **Reset and restore replace the ledger.** Useful for a demo, unacceptable for a live outlet.
- **Browser storage can be evicted** unless persistence is granted; export backups regularly.
