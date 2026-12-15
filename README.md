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

## File structure

```
rack/
├── app/                  Next.js App Router: pages and API routes
├── components/           Client/shared UI: forms, sheets, tables, print helpers
├── lib/                  Business logic, SQL, parsing, auth
├── db/                   SQL schema and numbered migrations
├── scripts/              Command-line tools (migrate, import, reconcile, seed, SAP dry run)
├── middleware.ts         Session guard for every route
├── neon.ts, hello.ts     Neon platform config and a sample Neon Function
├── Dockerfile, cloudbuild.yaml, .dockerignore   Container build and Cloud Build pipeline
├── next.config.mjs, tsconfig.json, package.json, package-lock.json, .nvmrc   Build and tooling config
├── .env.example          Template for environment variables (copy to .env.local)
├── .gitignore            Keeps secrets, uploads, backups and build output out of git
└── .serena/              Serena (code assistant) project settings
```

### `app/` – pages
| File | What it does |
|---|---|
| `layout.tsx` | Root layout (HTML shell, global CSS, toaster, nav) |
| `globals.css` | All app styles, including print rules for the A4 builty and bill |
| `page.tsx` | Dashboard for the selected company |
| `entry/page.tsx`, `entry/[id]/page.tsx` | Data Entry: new / edit truck chit (rake section) |
| `godown/page.tsx` | P/G Godown Data Entry (creates the billty directly) |
| `godown/builties/page.tsx` | Redirects the old godown billty link to `/builties?section=GODOWN` |
| `login/page.tsx` | Login form |
| `racks/page.tsx` | Rack list: one line per rake with what came in, what went out, what is left |
| `racks/new/page.tsx` | Create a rake (date, RR no., products, RR Excel preview) |
| `racks/[id]/page.tsx` | One rake: details, edit / delete |
| `racks/[id]/wagons/page.tsx` | Wagons of one rake (RR wagon list) |
| `racks/[id]/labour/page.tsx` | Labour unloading bags, loaded bags, costs, payments and balance for one rake |
| `racks/wagons/page.tsx` | Wagon allotment: split a rake's wagons among labourers |
| `builties/page.tsx` | Billty (LR) list for Rake or P/G Godown (`?section=`) |
| `builties/[id]/page.tsx` | One billty: saved snapshot, or preview built from the truck chit |
| `bills/page.tsx`, `bills/[id]/page.tsx` | Bill list and the printable A4 bill |
| `records/page.tsx` | All entries across racks, with filters |
| `reconcile/page.tsx` | SAP upload and matching of deliveries to chits (fills invoice no.) |
| `reports/page.tsx` | Reports: Rack, Day-wise, DMO / Party, Labour, Wagon, Product, Motor Malik, with filters and Excel download |
| `settings/page.tsx` | Master Data (party, DMO, place, truck, product, labourer, DLC, owners) and company settings |

### `app/api/` – API routes (JSON, used by the pages and components)
| Route | What it does |
|---|---|
| `auth/login`, `auth/logout` | Create / clear the session cookie |
| `company/route.ts` | Switch the active company (stores it in the `co` cookie) |
| `racks/route.ts`, `racks/[id]/route.ts` | Create a rake; update it (date moves to next free seq); delete it |
| `racks/[id]/rr/route.ts` | Upload the rake RR Excel; stores SATNA wagons only |
| `racks/[id]/wagons/route.ts` | Wagons of a rake with their allotted labourer and bags used (for the wagon dropdown) |
| `rr-preview/route.ts` | Parse an RR Excel and return the SATNA rows, without saving |
| `dispatches/route.ts`, `dispatches/[id]/route.ts` | Create, update, delete truck chits (and godown entries) |
| `builties/route.ts` | Create / refresh a billty; the number never changes; copies edits back to the chit |
| `builty-preview/route.ts` | Build a billty preview from unsaved form values |
| `bill-preview/route.ts` | Build a bill preview from unsaved form values |
| `labour/[rackId]/route.ts` | Save unloading bags per labourer; add or remove a payment |
| `masters/route.ts`, `masters/[id]/route.ts` | Suggestion lists; create, rename (with merge), edit details, delete masters |
| `owners/route.ts` | Create an owner |
| `hints/route.ts` | Auto-fill hints: party → DMO/place combos, place → last distance and rate, DMO → freight rate |
| `settings/route.ts` | Save the company's default unloading rate (₹/bag) |
| `reconcile/route.ts`, `reconcile/reset/route.ts` | Upload SAP dispatch reports and match them; reset all SAP matching |
| `export/route.ts` | Excel export of records in the original rack workbook layout |
| `report-export/route.ts` | Excel export of a report |
| `transliterate/route.ts` | English → Hindi conversion for printed names |

### `components/` – UI building blocks
| File | What it does |
|---|---|
| `DispatchForm.tsx` | Truck chit / godown entry form (fields, labour, wagon, live balance) |
| `BuiltyForm.tsx` | Single definition of the billty form fields and their order |
| `BuiltyEditor.tsx` | Billty page: read-only view and Print |
| `BuiltyDetails.tsx` | On-screen billty summary (Data Entry popup, Billty page) |
| `BuiltySheet.tsx` | Printable A4 Lorry Receipt (billty) with Hindi consignee/ship-to |
| `BuiltyList.tsx` | Billty list for one section |
| `BillSheet.tsx` | Printable A4 bill (labour is stored but not printed) |
| `AutoPrint.tsx` | Opens the print dialog when `?print=1` is in the URL |
| `PrintButton.tsx` | Print button |
| `useHindi.ts` | Hook that fetches the Hindi text for the printed billty (shows English until it arrives) |
| `RackForm.tsx`, `RackEdit.tsx` | New rake form and edit rake form (RR upload, delete) |
| `RRPreview.tsx` | RR Excel preview shared by New and Edit rake |
| `RackTabs.tsx`, `RackPicker.tsx` | Rack section tabs and rake dropdown |
| `WagonMap.tsx` | Wagon → labourer allotment table with auto-allot |
| `LabourEditor.tsx` | Per-rake labour unloading, loaded bags, costs, payments, balance |
| `UnloadingSetting.tsx` | Company default unloading rate setting |
| `ProductPicker.tsx` | Type-ahead product tags for a rake |
| `OwnersPanel.tsx` | Owner list management |
| `MasterAdd.tsx`, `MasterRow.tsx`, `masterFields.ts` | Master Data add / edit / delete rows and their detail columns |
| `RecordsTable.tsx`, `ReportTable.tsx`, `RowActions.tsx`, `RowDelete.tsx` | Tables of entries and reports; row actions; delete of unbilled godown rows |
| `Filters.tsx`, `LiveFilters.tsx` | Filters and pager (plain GET form, and auto-applying version) |
| `Combo.tsx` | Free-text input with instant suggestions (any typed value is accepted) |
| `SapUpload.tsx` | SAP file upload on the reconcile page |
| `CompanySwitch.tsx` | Buttons to switch the active company (from `COMPANY_LIST`) |
| `LogoutButton.tsx` | Logout button |
| `Toaster.tsx` | Global success / error popups for saves, and converts HTML errors to JSON |
| `format.ts` | Number, MT (3 decimals) and money formatting |

### `lib/` – logic
| File | What it does |
|---|---|
| `config.ts` | Company-specific behaviour and the shared vocabulary (sale types, retired products) |
| `db.ts` | Database client `sql` and helper `q()`, master lookup (text → id), standard labourers, rack products |
| `queries.ts` | Shared SQL: current company, dispatch queries, balance and unloading formulas |
| `dispatch.ts` | Save a truck chit and its labour split in one atomic statement |
| `builty.ts` | Billty model built from a dispatch row; Markfed bill-to display |
| `bill.ts` | Bill model (bill-to, GSTINs, ship-to) |
| `calc.ts` | Recalculates only the rules affected by an edited field; full recompute for the importer |
| `rr.ts` | Parses the rake RR Excel (SATNA rows only) and syncs unloading / allotment |
| `sap.ts` | Reads SAP exports (.xlsx/.xls/.csv) and matches deliveries to chits one-to-one |
| `reports.ts` | Report definitions and shared dispatch filters |
| `section.ts` | Rake vs P/G Godown section rules and codes |
| `normalize.ts` | All input cleaning: names, truck numbers, dates, numbers |
| `mobile.ts` | Mobile number cleaning (10 digits) |
| `hindi.ts` | English → Hindi transliteration with in-memory cache |
| `merge.ts` | Merge a duplicate master into another (re-points all references) |
| `auth.ts` | Returns the logged-in user id from the session cookie |
| `session.ts` | Signed session cookie (HMAC-SHA256) create / verify |
| `password.ts` | scrypt password hashing and checking |

### `db/` – database
Applied in this order by `scripts/migrate.mjs`:

| File | What it does |
|---|---|
| `schema.sql` | Base schema: companies, racks, dispatches, masters, labour, counters |
| `002_reports_sap.sql` | LR auto-number, DMO freight rates, labour cost, owners, SAP reconciliation |
| `003_rr_wagons_parties.sql` | RR wagon lines, party hierarchy (DMO → society), contacts, DLC master, bill fields |
| `005_entry_wagon_products.sql` | Wagon number per labourer on a chit; KKN45 products replace UREA variants |
| `006_builties.sql` | Billty (LR) table with its own per-company number series |
| `007_auto_masters.sql` | Truck master remembers its last driver |
| `008_rack_products_auth.sql` | Products per rake; login users table |
| `009_sale_type_nullable.sql` | Blank sale type stored as NULL |
| `010_ship_gstin.sql` | Ship-to GSTIN on billty and bill |
| `011_product_hsn_map.sql` | Product code → print name and HSN |
| `012_sections.sql` | RACK and GODOWN sections, each with its own code and billty series |
| `013_party_contact.sql` | Optional party contact on billty; driver mobile must be 10 digits |
| `014_rake_id_allotment.sql` | Permanent rake id (`RK-00001`), wagon-allotment flag, stricter section rules |
| `015_indexes.sql` | Indexes for filters, joins and search (no data change) |
| `016_pg_sale_type.sql` | P/G becomes its own sale type (PG); restores entries overwritten earlier |
| `hierarchy.sql` | Re-seeds DMO, society/private types, bill-to links and DLC list. Run after every migrate and import |
| `reset.sql` | **Destructive.** Clears rack, dispatch, bill, labour and SAP data; run only with `npm run db:reset -- --yes` |
| `004_dlc_tag.sql` | Not used and not in the migration list; safe to delete |

### `scripts/` – command-line tools
| File | What it does |
|---|---|
| `migrate.mjs` | Applies `schema.sql` then `db/0NN_*.sql` in order; `--reset` runs `reset.sql` |
| `import.mts` | One-off import of existing Excel racks (idempotent; skips racks already present) |
| `reconcile.mts` | One-off master-data clean-up: backs up masters to `db/backups`, merges duplicates, re-applies `hierarchy.sql` |
| `sap-dryrun.mts` | Read-only check of SAP files: how many would match, writes nothing |
| `seed-user.mts` | Creates or updates the login user from `USER_ID` and `PASSWORD` in `.env.local` |

### Root config files
| File | What it does |
|---|---|
| `middleware.ts` | Redirects to login unless the session cookie is valid (all pages except login and its API) |
| `neon.ts` | Neon platform config: auth off, the `hello` function, a private `uploads` bucket |
| `hello.ts` | Sample Neon Function that returns a greeting |
| `next.config.mjs` | Next.js config (standalone output for Docker) |
| `tsconfig.json` | TypeScript settings and the `@/` path alias |
| `package.json` | Dependencies and the `npm run` scripts |
| `Dockerfile` | Multi-stage build: install dependencies, build Next.js, then the runtime image |
| `cloudbuild.yaml` | Google Cloud Build steps: pull previous image for cache, build, push |
| `.dockerignore` | Keeps Excel files out of the image |
| `.env.example` | List of environment variables to fill in |
| `.gitignore` | Ignores secrets (`.env*`), Excel files, `db/backups/`, `.claude/`, build output and OS/editor noise |
| `.nvmrc` | Node.js version (22) |
| `.serena/project.yml`, `.serena/.gitignore` | Serena project settings and its ignore rules |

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
