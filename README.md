# Counter Demo

An original point-of-sale demo for Indian restaurants: five demo restaurants, each with its own register, kitchen screen and menu, and one owner dashboard that reads them all. React on the screen, Next.js on the server, Neon Postgres underneath.

- **Five restaurants, each one separate:** Counter Café (Mumbai), Udupi Tiffin Room (Bengaluru), Nawab Dum Biryani (Hyderabad), Chaat Gali (Delhi) and Thali Ghar (Ahmedabad). Each has its own menu, receipt numbers, shifts and cash drawer, stored in its own Postgres schema.
- **They trade on their own:** 35 days of history, played through the same engine the register uses. Through the day each restaurant keeps taking orders at its usual pace: breakfast rush at the tiffin room, dinner rush at the biryani house. Your own sales join theirs.
- **Owner dashboard (`/admin`):**
  - **Overview:** net sales, orders, average bill, UPI share, discounts, refunds, voids and kitchen time against the same time last week.
  - **Charts:** sales by hour or by day, stacked by restaurant; a restaurant leaderboard with trends; busy hours by weekday; best-selling dishes; the latest sales; and what needs a look.
  - **Daily report:** one row per restaurant per business day, downloadable as CSV.
  - **Other sections:** restaurant panels, live sales, menu and dish performance, shift closes, refunds, voids, discounts and open payment issues.
  - **Filters:** Today, Yesterday, 7 days or 30 days, for all restaurants or one. The filters stay in the address, so a view can be shared.
- **Register and kitchen:**
  - Search by name, alias or initials; options and notes; dine-in or takeaway; hold; manager-approved discounts and voids.
  - Kitchen tickets per station, arriving on another device within about two seconds.
  - Cash with change due, or simulated UPI that is never counted while pending.
  - Receipts, refunds, and shift close with expected vs counted cash.

All restaurants, people and sales are synthetic.

## Live

**https://counter-demo-pos-jet.vercel.app** (Vercel, U Scale team, region Singapore `sin1`; Neon Postgres in Singapore).

| Address | What it is |
|---|---|
| `/` | The five restaurants, how each one's day is going, links to every register, kitchen and dashboard |
| `/r/<restaurant>#/register` | That restaurant's register (also `#/kitchen`, `#/orders`, `#/close`, `#/menu`, `#/settings`) |
| `/admin` | Owner dashboard (`?range=today\|yesterday\|7d\|30d&outlet=<restaurant>`, sections `#overview`, `#restaurants`, `#daily`, `#live`, `#items`, `#cash`) |
| `/api/health` | Database check |

## What this is, and what it is not

| | |
|---|---|
| **What this is** | A working multi-restaurant demo. Every figure on the dashboard is computed in SQL from the registers' own saved records. |
| **Shared data** | Everyone with the link sees and changes the same data. A sale you ring at Counter Café appears for every visitor and in the dashboard. |
| **Not for real sales** | UPI is simulated. Roles and the manager PIN (`2468`) are a simulation, not a login. Tax is a labelled synthetic 5%. There is no fiscal invoice and no printer control. |
| **Needs a connection** | Every action is saved on the server before the screen confirms it. If the connection drops, saves are refused plainly; nothing is kept on the device to send later. |
| **Demo controls** | *Rebuild history* in the owner panel replaces a restaurant's 35 days of history. Anyone with the link can use it, at most once every 10 minutes per restaurant. On the five showcase restaurants, Settings has no reset, restore or full backup, so no visitor can wipe them. |
| **Quiet when idle** | Registers, kitchens and the dashboard refresh while someone is looking and pause after 30 idle minutes, so an open tab doesn't keep the database awake. |

## How it works

```
Browser (React 19)                Next.js 16 on Vercel (Node.js functions)            Neon Postgres
───────────────────               ──────────────────────────────────────────          ─────────────────────────
Register / kitchen  ── POST ──▶   /api/o/<restaurant>/rpc/<operation>        ──▶       schema o_<restaurant>:
 (keeps a copy of    ◀─ result ─  one transaction, restaurant write lock,             orders, tickets, sales,
  today's rows)      ── GET ───▶  /api/o/<restaurant>/sync?since=<rev>                 tenders, refunds, shifts,
                                   changes since the device last looked                issues, audit, menu, …
Owner dashboard     ── GET ───▶   /api/admin/dashboard?range=&outlet=        ──▶       SQL across every schema
Home page           ── GET ───▶   /api/outlets  (also server-rendered)
                                   /api/admin/demo  (rebuild history)
```

- **One engine, one place.** The rules (orders, kitchen tickets, payments, refunds, shift close) live in `src/db/repo.ts` and run only on the server, inside a Postgres transaction. Each restaurant has its own advisory lock, so restaurants never wait for each other.
- **Fast screens.** A device keeps a copy of the open shift and the last 36 hours, and pulls only what changed every couple of seconds while in use. Older history stays in the database, where the dashboard reads it.
- **The demo trades.** `src/sim/` plans each restaurant's day from its profile (opening hours, rush hours, order volume, UPI share, cashiers, kitchen times) with a seeded random generator. It plays the plan through the real engine, so every demo sale has a receipt, a ticket, a tender and an audit trail. When anyone opens a register or the dashboard, the restaurants are played forward to the present. History older than 42 days is pruned.
- **Business days** run to 4 am, India time.

## Run it locally

You need Node 22 or newer and npm.

```bash
npm install
npm run build
npm start            # http://localhost:4173
```

The database is chosen by `DATABASE_URL`:

- **Unset or empty:** a real Postgres compiled to WebAssembly (PGlite), stored in `.data/pglite`. Nothing leaves your machine. Open `/` and choose *Build demo history* (about a minute).
- **Set:** that database. `vercel env pull` writes the **production** Neon address into `.env.local`, so `npm run dev` or `npm start` will then read and write live data. To stay local, run with `DATABASE_URL=` (empty).

## Checks

```bash
npm run typecheck
npm test             # unit, ledger and demo-generator tests (in-memory)
npm run test:pg      # the same ledger, API and dashboard tests against Postgres (PGlite)
npm run e2e          # browser checks on the production build with a throwaway database
E2E_URL=https://counter-demo-pos-jet.vercel.app npm run e2e   # the same checks against the live site
npm run verify       # typecheck → tests → contrast → build → browser checks
```

The browser checks run in a hidden test restaurant (`/r/e2e`), so they never touch the five showcase restaurants. Results go to `docs/evidence/`.

## Deploy

The project is `counter-demo-pos` on the U Scale Vercel team (`uscale1`). The Neon database is connected through the Vercel Marketplace, which sets `DATABASE_URL`. The schema is created and upgraded automatically on first use.

```bash
vercel --global-config D:/vercel-uscale --scope uscale1 deploy --prod --yes
```

After a first deploy, open the home page and choose *Build demo history*, or `POST /api/admin/demo` with `{"action":"rebuild","outlet":"all"}`.

## A first order at Counter Café

Counter Café uses the sample menu. During trading hours (8 am to 10 pm) its shift is already open. Open `/r/counter-cafe#/register` and ring:

| Item | Price |
|---|---|
| 2 × Chai | ₹30 each |
| 1 × Cold Coffee (Regular) with **Less ice** | ₹160 |
| 1 × Paneer Sandwich with the note **"Cut in half"** | ₹190 |

Subtotal **₹410.00**, synthetic tax **₹20.50**, total **₹430.50**. Take ₹500 cash and the change is ₹69.50.

1. Open the same restaurant's kitchen (`#/kitchen`) on a second device, and the tickets arrive within about two seconds.
2. Open `/admin?outlet=counter-cafe#live`, and your sale is in the latest sales.

Keyboard: `/` search · `↑ ↓` move · `Enter` add · `Shift+Enter` options and note · `Ctrl+Enter` send to kitchen · `F8` review payment.

## Project layout

```
src/app       Next.js routes: pages (/, /admin, /r/<restaurant>) and API route handlers
src/server    server only: database driver (pg / PGlite), schema per restaurant, sync, dashboard SQL, demo trading
src/db        the engine (repo.ts): every rule for orders, kitchen, payments, refunds and shift close
src/domain    pure logic (money, tax, search, CSV) and the restaurant list with trading profiles (outlets.ts)
src/sim       the demo generator: day plans and the player
src/client    the browser side: API calls and the local copy of today's rows
src/ui        register, kitchen, orders, close, menu and settings screens
src/admin     owner dashboard: sections and charts
src/home      the restaurant directory
src/test      unit, ledger, API, generator and dashboard tests
scripts       e2e.mjs (browser checks), shots.mjs (screenshots), contrast.mjs (colour contrast)
docs          architecture, QA, assumptions, roadmap, evidence
```

## Docs

- [`docs/architecture.md`](docs/architecture.md): the current server architecture first, then the original browser-only design it grew from
- [`docs/qa-report.md`](docs/qa-report.md), [`docs/verification.md`](docs/verification.md): QA of the register (first written for the browser-only version)
- [`docs/operating-notes.md`](docs/operating-notes.md), [`docs/assumptions.md`](docs/assumptions.md), [`docs/roadmap.md`](docs/roadmap.md), [`docs/benchmark.md`](docs/benchmark.md), [`docs/assets.md`](docs/assets.md)

Designed by U Scale.
