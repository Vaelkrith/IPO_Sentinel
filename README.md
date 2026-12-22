# IPO Sentinel

A Next.js 16 and PostgreSQL application for following Indian public issues, comparing unofficial premiums with bids and recording alert crossings. Amounts are integer paise. Times are displayed in Asia/Kolkata.

[Open IPO Sentinel](https://ipo-sentinel.vercel.app) · [Browse all IPOs](https://ipo-sentinel.vercel.app/ipos)

The hosted board contains selected mainboard issues reviewed on 21 and 22 December 2026. Open an issue for its original SEBI filing and the issuer’s price notice when available. The board updates bid status using the calendar. Adding new filings currently requires editorial review. Live quotes, subscription updates and email delivery are offline in this configuration.

The GMP column opens a breakdown by publisher when quotes are available. The hosted tracker supports [up to three independent feeds](docs/API.md#hosted-gmp-comparison). No current feed with confirmed public display rights is connected. A dash means no current quote. Expand **GMP sources** for dated publisher notices. The [operating notes](docs/OPERATIONS.md) cover SEBI guidance, rights and availability.

## Run the full demonstration

Use Node 24 and npm on a supported, non-root Linux, macOS or Windows account. A local PostgreSQL binary is supplied by the embedded-postgres development package. Run from the project root.

```sh
npm ci
npm run build
npm run demo
```

Open http://localhost:3000. No data-provider, payment or email keys are needed. For hot reload use `npm run demo -- --dev`. The launcher creates a loopback-only PostgreSQL cluster in `.local/55439`, applies migrations, imports 35 synthetic examples, runs the separate worker and starts the site. The local cluster persists when stopped. Only the launcher sets the demo flag. Vercel disables this path. Do not put the local demo on the public internet.

1. Open the first company. Check offer terms, GMP and demand, risk components, input dates and the hypothetical calculator.
2. Use the account menu and choose **Sign in → Create an account**. Use test details. Copy the verification code shown in the local inbox into the form. The session before registration is an isolated guest, so sign in first to keep personal data in your registered account.
3. In Alerts enable email consent, save preferences, choose **Test email** and expand the captured message. Try an AND rule with two conditions. The first reading establishes the baseline. Crossing is also covered by the integration tests. No synthetic message leaves the machine.
4. Try comparison, the calendar, portfolio and backtesting. Dashboard, account and legal pages use regular paths. The introductory page is at `/about`. The dashboard is the home page.
5. Only provision an administrator by a verified user ID in a trusted SQL session. The demo has no shared administrator login. See [operations](docs/OPERATIONS.md).

## Run verification

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
npm audit --omit=dev
```

`npm run verify` runs type checking, Vitest, a production build and Playwright in sequence. Playwright uses the system Chromium if present, or set CHROMIUM_PATH. Its separate demo uses ports 3400 and 55440. Tests create disposable PostgreSQL directories beneath .local. Do not point them at a hosted database.

## What runs where

| Capability | Local demonstration | Supabase HTTPS configuration | Full server configuration |
| --- | --- | --- | --- |
| Data | Synthetic fixtures | Manually cleared public summaries only | Contracted feeds and administrative corrections |
| Authentication | Local password and capture code | Supabase verified session | Supabase plus revocable server session |
| User state | Local PostgreSQL | Owner-scoped HTTPS functions | PostgreSQL and private role |
| Alerts | Worker and capture inbox | Save up to three active rules, delivery disabled | Worker, digests, Resend and retries after setup |
| Billing and research | No payment, local evidence | Disabled | Explicit configuration |
| Operational access | Provision local admin by ID | No operational privileges | Separate role and admin API |

The published deployment is a **limited release**. Its HTTPS connection does not require a database administrator password. The full pipeline requires separate setup. Keep external delivery disabled until consent, sender verification and authorised data are in place. Supabase Free may pause under low activity. There is no uptime guarantee.

## Documentation

- [Architecture, sources and design decisions](docs/DESIGN.md)
- [Deployment, worker, integrations and troubleshooting](docs/OPERATIONS.md)
- [API and feed contracts](docs/API.md)
- [Security, operating costs and release gates](docs/RELEASE.md)
- [Validation record and remaining gaps](docs/VERIFICATION.md)
- [Environment template](.env.example) and [database migrations](supabase/migrations)

Next.js, React, TypeScript, Tailwind, Radix primitives, custom interface components, Recharts, Decimal.js, Zod, pg and Supabase JS are locked by npm. The scheduler uses a Node worker with PostgreSQL state, with an optional Vercel Pro Cron configuration. No Redis instance is required for initial operation.
