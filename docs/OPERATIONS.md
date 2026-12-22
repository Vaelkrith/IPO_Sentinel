# Installation and operations

## Hosted connection choices

Start with a dedicated PostgreSQL database, preferably Supabase in the same region as the application. Use the Supabase **Connect** panel for exact connection strings and CA guidance. Select a verified TLS transaction pooler for Vercel. Use the direct or session connection for migrations and a persistent worker. Never put database secrets in browser variables or paste them into chat.

1. Apply the numbered SQL files once, in order, using a migration identity, or export DATABASE_URL and run `npm run migrate`. The runner checks sentinel.migrations and uses an advisory lock. SQL needs role creation permission for sentinel_reader. A private sentinel schema is intentional. Keep it out of the exposed Data API schemas.
2. For the limited Supabase HTTPS deployment, also apply supabase/hosted.sql once. Provide only SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Leave DATABASE_URL unset on the web host. The invoker functions apply auth.uid() ownership. Only profiles with the source **Approved public summary** are visible. Never use that label to reclassify licensed data. This configuration intentionally has no worker, admin or webhook credentials.
3. For a full service use a separate staging database first. Review table permissions with the operator. The current PostgreSQL server path assumes a trusted service connection with access to the private application schema and the ability to SET LOCAL ROLE sentinel_reader. Keep the database owner credential off public-facing runtimes. Split administrative, user and worker privileges and validate grants in staging before a commercial rollout. The restricted HTTPS deployment provides a safer default until then. Disable the optional HTTPS functions before turning on paid controls to prevent alternate paths around plan limits. Revoke their EXECUTE privileges from anon and authenticated and remove unneeded grants.
4. Configure Supabase Auth URL settings. Add your final HTTPS origin and exact /api/callback redirect URL. Enable email confirmation, configure a production SMTP sender and check signup throttling. Enable Google in Supabase with the provider callback URL in Google Cloud and set GOOGLE_ENABLED=1. The private service uses SUPABASE_SECRET_KEY only for account deletion. Do not use it as the publishable key.
5. Configure APP_ORIGIN without a trailing slash, random distinct CRON_SECRET and UNSUBSCRIBE_SECRET values of at least 32 bytes, and all other applicable values from .env.example. A private backend can run on Node 24 using `npm ci`, `npm run build`, `npm start` and `npm run worker` with exported variables. The CLI scripts do not automatically read .env.local. Use the environment of the service manager or Node's --env-file option.
6. Import this repository to Vercel using the Next.js preset, Node 24, project root and the provided vercel.json. Use environment-specific sensitive variables. Deploy a staging branch, check /api/health and /api/state, and run a consented staging test. Rebuild after environment changes.

### Publish reviewed public filings

The limited board uses [reviewed issuer summaries](../supabase/filings.json). Each links to a red herring prospectus in [SEBI’s register](https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=11). Check issuer notices or final prospectuses for pricing. Market quotes and listing results need separate sources.

1. Check for amendments, withdrawals and date changes in the register. Record an original summary and the actual review time. Use a stable ID derived from the SEBI filing number. Include only publicly shareable facts. Record prices and sizes in integer paise. Leave missing prices or lots absent. A cap-based amount uses offered shares multiplied by the top of the price band. Company names omit corporate suffixes.
2. The status model uses the opening date at 10 am and the closing date at 5 pm in India unless verified terms differ. Brokers may close earlier. An elapsed bid window alone never confirms listing.
3. Run `npx tsx scripts/filings.ts > /tmp/reviewed-filings.sql` to validate and generate SQL. Review the output before applying it to the intended database with a trusted SQL editor. It records terms history and audit events for changed rows. Replaying a snapshot preserves original review dates and skips locked, archived and newer records. Removing a file entry does not delete a database record. Archive withdrawn issues explicitly.
4. Check the count returned by `select jsonb_array_length(public.sentinel_board()->'ipos');` and open `/ipos` signed out. A Git push alone does not change the hosted data.

### Scheduled jobs

Choose one independent scheduler. Run `npm run worker` on a supervised, continuously running Node 24 process. It runs immediately and waits one minute between passes. Run `npm run worker -- --once` for a single pass. Alternatively use deployment/vercel-pro.json as the Vercel configuration for a Pro deployment with the private server connection. Vercel Cron adds the CRON_SECRET authorization header automatically. The base configuration does not schedule paid jobs. Check the function timeout and feed latency before using serverless polling. For many feeds prefer a dedicated worker.

The feeder obtains a transactional per-provider lease, validates input and saves an entire response atomically. Default polling interval is ten minutes with a minimum of five. Failures open an increasing retry delay capped at six hours. Unchanged records with the same source and observed time are deduplicated. An advisory lock prevents overlapping alert scans. Each scan reads 200 rules at a time, stores latches and creates one event per transition before grouping due alerts. Claiming mail uses row locking and a five-minute lease. The worker handles 50 deliveries per pass by default. Check backlog age and increase throughput with measured quota headroom. Large scans currently share one transaction.

### Data and delivery

The [23 November warning](https://www.sebi.gov.in/sebi_data/attachdocs/nov-2026/1795441481174.pdf) cautions against using pre-listing premiums. SEBI’s [16 December 2026 advisory](https://www.sebi.gov.in/legal/advisory-guidance/dec-2026/advisory-on-publication-and-dissemination-of-information-relating-to-grey-market-premium_106308.html) addresses market infrastructure institutions, registered intermediaries, other regulated entities and people acting for them. Assess applicability, publication rights and data provenance before enabling any external quote source. The production release has no approved current GMP feed. The simulated prices in the local demo are synthetic.

The public tracker reads observations with the existing board request. When checking missing GMP, verify the issue ID, source, timestamp and conflict flag. The filings view treats a missing quote as unavailable, excludes disputed or future observations and suppresses quotes older than 60 minutes. A verified issue price, a subscription multiple or a suggested listing price cannot substitute for GMP.

The disclosure describes uncertainty. It grants no publication rights and does not change SEBI’s guidance for covered entities. Before using [hosted comparison feeds](API.md#hosted-gmp-comparison), confirm that operation is permitted, suppliers are independent, and each agreement covers automated access, caching, attribution, anonymous display and the first-party JSON response. Verify observation times and issue mapping in staging. Configure `GMP_DISPLAY_FEEDS` only on the server and redeploy. Set it to `[]` and redeploy to disable these feeds. Check any separately stored observations as well.

The dated notices in `components/Premium.tsx` document the 22 December 2026 review of [IPO Guru](https://www.ipoguru.in/llms.txt), [ipoalerts](https://ipoalerts.in/pricing) and [IPO Ji](https://www.ipoji.com/ipo-gmp). These are static references. Update them and review the exclusion list in `lib/filings.ts` if those publishers change their policies. A successful connection in **GMP sources** confirms a valid feed response only. It cannot establish that the provider has a current quote for a particular IPO.

Only enable IPOALERTS_KEY on a plan with authorised paging and usage. The provider has stopped updating GMP. The adapter no longer requests or imports those figures. Five status partitions at ten-minute intervals, one page each, use up to 21,600 calls in 30 days. Obtain a custom quota or lower the cadence first. Additional sources must comply with the [feed contract](API.md).

For Resend verify the sender domain, SPF, DKIM and DMARC, set MAIL_FROM and RESEND_KEY and use a controlled staging recipient. Verify consent, quiet hours and both unsubscribe methods. The immutable message and delivery ID are reused for up to six attempts, expiring before the provider's 24-hour deduplication window. The application stores the submission receipt. Sent means provider acceptance. Delivery, bounce and complaint webhooks require additional integration. In the demonstration, captured means no external request.

### Razorpay

Use test mode and distinct monthly and annual plans per tier in INR. Store their IDs in Admin. Verify the price in paise, monthly or yearly interval and account eligibility for subscriptions. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET and configure the endpoint at /api/webhook for subscription lifecycle events including charged, pending, halted, activated, updated, cancelled and completed. Keep BILLING_ENABLED=0 until real test-mode validation. Checkout goes to a provider link. Use raw signed events for access. The grace window for pending or halted payments is three days. Plan changes request the next cycle. UPI mandates may need cancellation and reauthorisation. Reconcile status, taxes, receipts, invoices, failed authorisations and renewals before sales. Do not capture payment credentials directly.

### Administration

Verify the email and user identity in a trusted administrative session before promoting anyone. In a full installation insert the verified UUID and admin role into sentinel.user_roles, or update the role for that UUID in a transaction. Audit that grant out of band. The HTTPS-only account functions cannot grant roles. /admin provides a JSON correction editor, plan IDs and prices, weights, account activity, job and provider summaries and an operational JSON download. Corrections lock profile changes until released. For a local administrator, connect to the loopback PostgreSQL instance on 55439 as sentinel, database postgres. The generated secret stays in .local/55439/secret. Never ship that directory.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| Empty dashboard | Verify category, provider health, source rights and mode. Newly provisioned production databases are empty by design. |
| Repeated confirmation error | Check the Supabase redirect allowlist, verified sender and PKCE cookie in the original browser. |
| No mail | Check consent, pause, frequency, quiet hours, data age, crossing baseline, configuration, last job and delivery status. HTTPS-only mode has no email worker. |
| Provider failures | Inspect schema paths, HTTP status and retry time. Stop the provider at source if rights or quota are uncertain. |
| Stale database connection | Verify the correct project and pooler hostname, TLS configuration, pool limit, migrations and paused-project status. |
| Demo startup fails | Use a non-root account, install optional dependencies, check port availability and directory ownership. Stop the previous process cleanly. |
| Billing mismatch | Compare webhook event ID, raw bytes, configured plan IDs and prices with the provider dashboard. Never manually trust client checkout success. |
