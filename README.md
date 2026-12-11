# Agrawal Transport Agency

Internal web app for rack (RR) management, dispatch entry, SAP reconciliation, builties, bills and reports.

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Database:** Neon Postgres
- **Hosting target:** Google Cloud Run (container built from the `Dockerfile`)

## Requirements

- Node.js 22 (see `.nvmrc`)
- A Neon Postgres database
- Docker (only for container builds)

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
