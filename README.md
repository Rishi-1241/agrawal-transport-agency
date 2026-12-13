# Agrawal Transport Agency

Internal web app for rack (RR) management, dispatch entry, SAP reconciliation, builties, bills and reports.

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Database:** Neon Postgres
- **Hosting target:** Google Cloud Run (container built from the `Dockerfile`)

## Requirements

- Node.js 22 (see `.nvmrc`)
- A Neon Postgres database
- Docker (only for container builds)

## How the app works

### Two sections
| Section | Flow | Billty series |
|---|---|---|
| **Rake** (`section = RACK`) | Rake arrives → RR Excel uploaded → (optional) wagon allotment → **Truck Chit** → optional **Billty** | own number, shown as `<company>-LR-00001` |
| **P/G Godown** (`section = GODOWN`) | Direct entry → **Billty** (no rake, no truck chit) | own number, shown as `<godown code>-LR-00001` |

Section codes (e.g. HV83 rake, FV89 godown) live in the `section_codes` table, not in code.

### Rake flow
1. **New rake** (`/racks/new`): date, RR no., products, RR Excel (parsed by `lib/rr.ts`, only SATNA wagons kept). Creates a `racks` row with a permanent `rake_uid` (`RK-00001`) and its `rr_wagons` (RR no., wagon no., bags, MT).
2. **Wagon allotment** (`/racks/wagons`): wagons are assigned to labourers (`rr_wagons.labourer_id`). `racks.is_allotted` becomes true when any wagon is allotted (kept in step by `syncUnloading`).
   - Allotted rake: the wagon dropdown on a truck chit lists only that labourer's wagons.
   - Not allotted: it lists every wagon of the rake. A wagon typed by hand is accepted if it is on the rake's RR list.
3. **Truck chit** (`/` Data Entry → `lib/dispatch.ts saveDispatch`): chit no., consignor, party, product, qty, freight, unloading, labour + wagon. One row in `dispatches`, labour split in `dispatch_labour`.
4. **Billty** (`/builties/[id]`): built from the chit, editable, then saved to `builties`. On **Update**, every edited field that also exists on the chit is copied back to `dispatches` (`syncChit` in `app/api/builties/route.ts`). Billty-only fields (DO no., party mobile) stay on the billty.
5. **Bill** (`/bills/[id]`), **SAP reconcile** (`/reconcile`, matches SAP deliveries to chits and fills invoice no.), **Reports** (`/reports`), **Export**.

### Data model (core tables)
```
companies ─┬─ racks (rake_uid, is_allotted) ─┬─ rr_wagons (labourer_id → masters)
           │                                 ├─ rack_products, rack_labour, labour_payments
           │                                 └─ dispatches (section, rack_id nullable for GODOWN)
           ├─ masters (party, dmo, place, truck, product, labourer, dlc)  ← all names are linked by id
           ├─ section_codes, builty_counters (per company + section), lr_counters
           └─ dispatches ─┬─ dispatch_labour (labourer, bags, wagon_no)
                          ├─ builties (1:1, own number, section, rack_id)
                          ├─ bills (1:1)
                          └─ sap_deliveries (match by delivery/invoice)
```
Rules enforced in the database: GODOWN rows have no rake and no chit no.; RACK rows always have a rake; billty numbers are unique per company + section; rake ids are unique.

### Code layout
- `app/` pages and API routes (`app/api/*`): racks, dispatches, builties, masters, labour, reconcile, reports, export, settings, auth.
- `components/` forms and sheets: `DispatchForm` (truck chit / godown entry), `BuiltyEditor` + `BuiltyForm` + `BuiltySheet` (billty), `WagonMap` (allotment), `RackForm`/`RackEdit`, `RecordsTable`, `BuiltyList`.
- `lib/` logic: `config.ts` (company fields, terms), `dispatch.ts` (save chit), `builty.ts` (billty model), `queries.ts` (shared SQL), `rr.ts` (RR parsing, unloading sync), `sap.ts`, `reports.ts`, `section.ts`, `session.ts` (login cookie; `middleware.ts` guards every route).
- `db/` numbered migrations (`schema.sql`, `002`...`016`) applied in order by `scripts/migrate.mjs`; `hierarchy.sql` re-seeds DMO / product mappings after each run.

### Adding a database change
Add `db/0NN_name.sql` (idempotent, statements separated by `-- ;;`), register it in `scripts/migrate.mjs`, run `npm run db:migrate`.

## Local setup

```bash
npm install
cp .env.example .env.local   # then fill in real values
npm run db:migrate           # apply SQL migrations in db/
npm run seed:user            # create the login user from USER_ID / PASSWORD
npm run dev                  # http://localhost:3000
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build (standalone output) |
| `npm run typecheck` | TypeScript check without emitting files |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:reset` | Reset the database (destructive, local only) |
| `npm run import` | One-off Excel import script |
| `npm run seed:user` | Create or update the login user |

## Configuration

All configuration is through environment variables. See `.env.example` for the full list.
Secrets must never be committed. `.env*` files are gitignored.

## Docker and Cloud Run

Build and run locally:

```bash
docker build -t rack-app .
docker run --rm -p 8080:8080 --env-file .env.local rack-app
```

Deploy to Google Cloud Run (set the environment variables in Cloud Run, not in the image):

```bash
gcloud run deploy rack-app --source . --region asia-south1 \
  --memory 1Gi --min-instances 0 --max-instances 2 --allow-unauthenticated
```

## Data and security

- Company spreadsheets, SAP exports and database backups are **not** stored in this repository (see `.gitignore`).
- Pages and API routes require a valid session cookie (`middleware.ts`).
