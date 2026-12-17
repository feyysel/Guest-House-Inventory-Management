# Fresh Install & QA Checklist

Use this before handing a build to a customer.

## A. Fresh-install test (clean machine / clean DB)

1. Copy release files to a clean folder (no `.env.local`, no `.next`, no `node_modules`).
2. Create `.env.local` from `.env.example`.
3. Set a fresh `DATABASE_URL` (empty/new database) and a new `SESSION_SECRET`.
4. Run:
   ```bash
   npm install
   npx prisma migrate deploy
   npm run seed:clean
   npm run setup:check
   npm run build
   npm run start
   ```
5. Open the app:
   - Confirm redirect to `/setup` when no users exist.
   - Create the first Admin account.
   - Sign in.

## B. Critical flow smoke test (manual)

- [ ] Login/logout (admin)
- [ ] Create room
- [ ] Create reservation (normal)
- [ ] Create reservation (open-ended)
- [ ] Record payment
- [ ] Check-in / check-out reservation
- [ ] Add/edit/delete expense
- [ ] Expenses page shows net profit (monthly/yearly/custom)
- [ ] Export CSV (payments/expenses/reservations)
- [ ] Print payment receipt
- [ ] Settings save (name/logo/currency)
- [ ] Audit log shows actions (admin)
- [ ] Role access: receptionist cannot access admin/settings/expenses as restricted

## C. Automated checks

```bash
npm run lint
npx tsc --noEmit
npm test
npm run setup:check
```

Optional browser E2E (requires Playwright installed and a running app):
```bash
npm install -D @playwright/test
npx playwright install
npm run test:e2e
```

Set for E2E if needed:
- `E2E_BASE_URL`
- `E2E_ADMIN_EMAIL`
- `E2E_ADMIN_PASSWORD`
