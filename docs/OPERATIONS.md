# Operations, Logging & Monitoring

## Logging

- The app logs server-side errors to stdout/stderr (e.g. action failures, Redis cache issues).
- In production, run the app under a process manager (PM2/systemd/Docker) and collect logs centrally.
- Recommended minimum:
  - capture stdout/stderr to files or a log collector
  - keep logs for at least 30 days
  - include timestamps (process manager or platform default)

## Error monitoring (recommended)

For production/customer installs, add an error tracker:
- **Sentry** (Next.js supported) for server + client errors
- or your hosting platform's error/log monitoring

Minimum alerting:
- app crash/restart loop
- 5xx spikes
- DB connection failures
- failed migrations during upgrade

## Health checks

- App: `GET /login` should return 200.
- DB: `npm run setup:check` verifies DB connectivity and migrations.
- Before/after upgrades: run `npm run setup:check` and smoke-test login + reservation + payment.

## Backups

- PostgreSQL: daily automated backup + manual backup before every upgrade.
- Test restore regularly on a staging copy.
- Redis is cache-only (no backup required).

## Security operations

- Rotate `SESSION_SECRET` only during planned maintenance (sessions will be invalidated).
- Use unique DB credentials and `SESSION_SECRET` per customer.
- Use HTTPS in production.
- Review Audit Log (`/audit-log`) for sensitive changes.
