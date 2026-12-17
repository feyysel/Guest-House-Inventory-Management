# Deployment Guide (Reusable Product / One Customer per Install)

This app is designed for **one guesthouse per installation** (one app instance + one PostgreSQL database).

## Option A — Windows server / PC (simple)

1. Install Node.js 22+ and PostgreSQL.
2. Copy the release folder to the machine.
3. Create `.env.local` from `.env.example` and set:
   - `DATABASE_URL`
   - `SESSION_SECRET` (32+ chars, unique)
4. Install and prepare:
   ```powershell
   npm install
   npx prisma migrate deploy
   npm run seed:clean
   npm run build
   ```
5. Start:
   ```powershell
   npm run start
   ```
6. Open `http://localhost:3000` (or server IP/port) and complete `/setup`.
7. Put behind HTTPS (IIS reverse proxy / Caddy / Nginx) for production.

## Option B — Linux VPS (recommended)

1. Install Node.js 22+, PostgreSQL (or use managed Postgres), and a reverse proxy (Caddy/Nginx).
2. Copy release files and create `.env.local`.
3. Run:
   ```bash
   npm install
   npx prisma migrate deploy
   npm run seed:clean
   npm run build
   npm run start
   ```
4. Run as a service (systemd/PM2/Docker). Example PM2:
   ```bash
   npm i -g pm2
   pm2 start npm --name guesthouse -- start
   pm2 save
   ```
5. Configure HTTPS reverse proxy to the app port (default 3000).

## Option C — Docker (app) + managed PostgreSQL

A Dockerfile can be added for your release pipeline. Minimum runtime env vars:
- `DATABASE_URL`
- `SESSION_SECRET`
- `NODE_ENV=production`

Run migrations on deploy:
```bash
npx prisma migrate deploy
```

## Per-customer checklist

- New DB + new `DATABASE_URL`
- New `SESSION_SECRET`
- Run migrations
- Clean seed / first-run setup
- Set guesthouse name/currency in Settings
- Replace logo files if needed:
  - `public/guesthouse-logo.jpg` (UI logo)
  - `src/app/icon.jpg` (browser icon)
- Configure backups
- Enable HTTPS
