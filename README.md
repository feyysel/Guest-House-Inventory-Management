# Guesthouse Management System

A reusable guesthouse management app (single property per installation) built with Next.js, Prisma, and PostgreSQL.

It includes rooms, reservations, guests, payments, expenses, reports/dashboard, role-based staff accounts, and guesthouse settings.

## What this product is (and is not)

- **Reusable product, one customer per installation**: deploy one app + one database per guesthouse.
- **Not SaaS / not multi-tenant**: data is isolated by deployment (separate DB), not by tenant IDs inside one shared database.

## Requirements

- Node.js 22+
- PostgreSQL 14+ (local or hosted, e.g. Neon/Supabase/RDS)
- npm
- Docker (optional, only for local Redis cache)

## 1) Fresh installation (new customer)

1. **Get the release**
   - Use a tagged release/zip (recommended) or a clean copy of the project folder.
   - Do not copy `.env.local`, `.next/`, `node_modules/`, or any customer database.

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Create environment file**
   ```bash
   copy .env.example .env.local
   ```
   (macOS/Linux: `cp .env.example .env.local`)

   Set at least:
   - `DATABASE_URL` = the customer's PostgreSQL connection string
   - `SESSION_SECRET` = a long random secret (32+ chars)

   Generate a secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

4. **Apply database migrations**
   ```bash
   npx prisma migrate deploy
   ```

5. **(Optional) Seed defaults**
   - **Recommended for real customers (clean install):**
     ```bash
     npm run seed:clean
     ```
     This creates default guesthouse settings only (no demo users/rooms). Then open the app and complete the first-run setup.
   - **Demo/evaluation install only:**
     ```bash
     npm run seed:demo
     ```
     This creates sample rooms and demo staff accounts (see "Demo accounts" below). Do **not** use demo seed for a real customer.

6. **Start the app**
   - Development: `npm run dev`
   - Production:
     ```bash
     npm run build
     npm run start
     ```

7. **Complete first-run setup (clean install)**
   - Open the app URL (e.g. `http://localhost:3000`).
   - If no users exist, you will be redirected to `/setup`.
   - Create the first **Administrator** account.
   - Then sign in and add staff from the **Users** page.

## Demo accounts (demo seed only)

These are created only by `npm run seed:demo` (local evaluation). They are **not** created by clean setup.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@havenstay.test` | `Admin@123` |
| Manager | `manager@havenstay.test` | `Manager@123` |
| Receptionist | `receptionist@havenstay.test` | `Staff@123` |

If you used demo seed for testing, delete/disable demo users and change passwords before handing over to a customer.

## Roles & access

- **Administrator** — full access, including staff accounts and deletions.
- **Manager** — daily operations, payments, expenses, reports, and settings.
- **Receptionist** — rooms, reservations, guests, and payments.

## Environment variables

See `.env.example` for the full list.

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (per-customer DB). |
| `SESSION_SECRET` | Yes in production | Random 32+ chars. Use a unique value per customer. |
| `REDIS_URL` | No | Optional cache. App works without it. |
| `GUESTHOUSE_NAME` | No | Used by clean seed for initial settings name. |
| `GUESTHOUSE_CURRENCY` | No | Used by clean seed (default `ETB`). |
| `SEED_MODE` | No | `clean` or `demo` (default `demo`). |
| `SEED_*` | No | Demo seed account overrides (local/demo only). |

## Updates / upgrades (existing customer)

Use this process for every customer installation:

1. **Back up the database first** (required).
2. Put the app in maintenance (stop the app or show a maintenance window).
3. Deploy the new release files (replace code, keep the customer's `.env.local`).
4. Install dependencies:
   ```bash
   npm install
   ```
5. Apply migrations (safe, forward-only):
   ```bash
   npx prisma migrate deploy
   ```
6. Build and restart:
   ```bash
   npm run build
   npm run start
   ```
7. Smoke test: login, create reservation, record payment, add expense, check dashboard.

**Rules:**
- Never run `prisma migrate dev` on a customer production database.
- Never change or delete existing migration files that have already been applied.
- Keep one release version per deployment and record which version each customer runs.

## Backup & restore (minimum)

- Back up PostgreSQL regularly (daily recommended) and before every update.
- Test restore on a staging copy.
- Redis is cache-only; it does not need backup.

Example PostgreSQL backup/restore (adjust for your host):
```bash
pg_dump "$DATABASE_URL" > backup.sql
psql "$DATABASE_URL" < backup.sql
```

## Production checklist

- Unique `DATABASE_URL` and `SESSION_SECRET` per customer.
- HTTPS enabled (secure session cookies).
- Demo accounts removed/disabled (if demo seed was used).
- `npx prisma migrate deploy` run successfully.
- Database backups configured and tested.
- Staff accounts created with strong passwords.
- Logo/branding set (Settings page; logo file can be replaced per deployment).

## Docs

- `docs/FRESH_INSTALL_AND_QA.md` — fresh install + QA checklist
- `docs/OPERATIONS.md` — logging, monitoring, backups
- `DEPLOYMENT.md` — deployment guide

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run start` | Run production build |
| `npm run lint` | Lint |
| `npm test` | Unit tests |
| `npx tsc --noEmit` | Type check |
| `npm run setup:check` | Fresh-install / DB / migration smoke check |
| `npm run test:e2e` | Browser E2E tests (Playwright; install separately) |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run seed:clean` | Create default settings only (real install) |
| `npm run seed:demo` | Create demo rooms + demo users (evaluation only) |
| `npm run redis:up` / `npm run redis:down` | Optional local Redis |

---

� 2026 Guest House Management System. Powered by **BFORA CREATIVE**.

