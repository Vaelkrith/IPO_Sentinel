# IPO Sentinel · implementation decision record

## Preflight

The main risks are data rights, clocks and revisions, duplicated alerts, personal data exposure, unvalidated signals and paid features granted before confirmation. No provider secrets are present. Node 24 meets Next 16, React 19, Supabase JS and Vitest engine requirements. Use a single TypeScript application with Node route handlers, a PostgreSQL job runner and no shared Redis dependency. Use CSS variables, accessible native controls and Lucide with lazily loaded Recharts. No brokerage integration.

- [NSE terms](https://www.nseindia.com/nse-terms-of-use) prohibit systematic collection. [BSE](https://www.bseindia.com/) denied the public product request. [SEBI filings](https://www.sebi.gov.in/filings/public-issues.html) provide a public document index, without establishing ingestion or redistribution rights. Use only separately cleared links, excerpts and licensed data. No exchange scraping.
- [ipoalerts terms §6](https://ipoalerts.in/terms-of-service) allow product display, internal processing, alerts and reasonable caching. They prohibit raw feeds and redistributable files. Keep provider payloads internal. [Their documentation](https://ipoalerts.in/docs/api-reference/ipo-object) covers EQ and SME. [Their pricing FAQ](https://ipoalerts.in/pricing) confirms GMP updates have stopped. The adapter ignores archived GMP fields. [Limits](https://ipoalerts.in/pricing) include only 25 requests/day on free, one open result per request. Pro supports three per page. Confirm entitlement, quota, upstream rights and timestamps before enabling it. Additional authorised JSON adapters cover REITs, InvITs, filings, financials and demand. Missing fields stay unknown.
- [Vercel Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) requires Pro for one-minute scheduling. [Resend](https://resend.com/docs/api-reference/rate-limit) lists 10 requests/s per team and [24h idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys). Bound retries and use immutable outbox payloads. [Razorpay](https://razorpay.com/docs/api/payments/subscriptions/update-subscription/) disallows updates for UPI mandates. Provide cancellation and fresh checkout in that case.

## Intended data flow
```mermaid
flowchart LR
  Cron --> Worker
  LicensedFeeds --> Validation --> Postgres
  Worker --> Validation
  Postgres --> Scores --> Rules --> Outbox --> Resend
  Web --> NextAPI --> Postgres
  NextAPI --> SupabaseAuth
  NextAPI --> Razorpay --> SignedWebhook --> Postgres
```

The clock is UTC in storage and IST in the interface. Keep posted observation times distinct from collection time. Unverified gaps cannot trigger value alerts. Gate production imports on explicit configuration. Use separate databases for demonstrations and production.

## Schema before implementation

- UUID users own sessions, preferences, roles, watchlists, rules, alerts, deliveries, applications, transactions, usage, subscriptions and payments. Enforce ownership in SQL and by transaction-local RLS identity. No browser database key with privileged access.
- IPO keys join attributed terms, dated financials, documents, GMP and subscription time series, actual listings, market context and versioned risk outputs. Use integer paise, integer counts, decimal percentages and exact decimal arithmetic. Key observations by IPO, timestamp and source. Index by descending time.
- Each rule and IPO pair stores durable hysteresis state. A transition creates a unique event. Digest batches link events to one leased delivery ID. Payment event IDs and provider payment IDs have independent uniqueness constraints.
- Plans, audit records, job runs, provider health, rate counters and feature configuration are server-managed. Sensitive mutations and their audit rows commit together.

## Delivery order

1. Migrations, fixtures, identity, ingestion and alert delivery, then the dashboard and detail workflow.
2. Transparent scoring, comparisons, calculators, learning and historical cohorts. Keep pre-deadline inputs and report missing observations.
3. Server-enforced plans, signed billing events, operational controls.
4. Research with attributed evidence, personal applications, strategy analysis and digest delivery.
5. Regression, responsive and security checks, monitoring, deployment and cost guidance.

Deployment needs a Supabase PostgreSQL connection, Auth URL, publishable and server keys, Google OAuth configuration, approved data feed credentials, verified Resend domain and key, worker and unsubscribe secrets. Billing needs Razorpay API keys, plan IDs and a separate webhook secret. Optional AI and monitoring credentials must stay server-side. External deliveries, charges, data rights, backup restoration and compliance approval require independent staging or legal checks.
