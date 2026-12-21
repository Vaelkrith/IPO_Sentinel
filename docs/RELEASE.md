# Security, costs and commercial launch

## Trust boundaries

The browser receives presentation data and its owner's records. Cookie tokens stay HTTP-only. Production uses secure, same-site cookies. Demo passwords use Node scrypt with individual salts. Demo verification codes are captured locally and cannot establish ownership of an actual email address. Supabase Auth checks confirmed identities on the hosted path. The private server path issues a random seven-day session and stores a digest. The limited HTTPS path keeps the short-lived Supabase token and validates it against Auth. Sign in again after expiry.

PostgreSQL applies RLS throughout the sentinel schema. The restricted reader uses a transaction-local user ID. In the optional HTTPS configuration, functions run with caller permissions and use auth.uid(). The public board is restricted to explicitly approved summaries. The operational tables have no public policies. A server operator with database ownership can bypass RLS. Never expose a database credential to a browser.

State-changing web requests require a matching origin and a custom header. Provider webhooks use raw-body signatures and unique event IDs. Unsubscribe POST uses a per-account version and HMAC. Queue IDs double as provider idempotency keys. External URLs in feed records must use HTTPS. Database statements bind values, and React displays excerpts as text. Optional AI ranks a finite list of cited facts using only permitted, pre-extracted snippets. Output is restricted to valid indexes. The AI cannot call tools or author a financial number. Do not send confidential filings or personal data to an external inference service.

Use the private service's transactional rate counters with a trusted reverse proxy. Set stricter edge throttles for login, public reads, mutation size and the HTTPS fallback. This release allows inline scripts for Next.js. Deploy a nonce-based CSP and stricter trusted image hosts during hardening. Configure SENTRY_DSN only after checking the vendor's data-processing agreement. API errors pass route and error class, and the Sentry hook removes requests and breadcrumbs. Keep raw tokens, email addresses, signed links and payment details out of logs.

### Retention and recovery

The worker clears expired limits and sessions, inactive temporary guests after seven days, unverified local registrations after one day, recent job records after 30 days, provider health and event history after 90 days, deliveries after 91 days and cached research after a day. Account deletion cascades to user data in the full installation. Payment records and admin audit entries survive with a null user reference. The HTTPS deployment needs a separate support process for identity erasure. Set an approved schedule for statutory payment retention, audit retention, snapshots, AI-use counters and backups before accepting customers. Confirm provider rights before indefinite historical retention.

Use encrypted database backups under separate access control. Supabase Pro includes seven days of daily backups at the cited rate. If retaining the free plan, run a separately secured scheduled logical export and store it offsite. Example for an operator-managed backup destination:

```sh
umask 077
pg_dump --format=custom --no-owner --schema=sentinel --file=sentinel.dump
pg_restore --list sentinel.dump
```

Supply connection credentials via the environment or a protected service file. The example assumes encrypted storage. Encrypt before transmission and verify integrity. The application schema dump excludes hosted Auth, storage, ownership, roles and secrets. Include those in a separate provider recovery plan. Restore into an isolated project with mail, billing and jobs disabled. Recreate roles, grants and Auth identity mappings, compare counts and replay ownership, alert and signature tests. Only release after a timed restore drill. No production backup job or restore drill was run here.

## Monthly operating model

Public list prices checked 21 December 2026. Figures are USD before tax, excluding discounts, licensed market feeds, incremental compute, egress, domains, AI inference and payment fees. Recheck checkout terms in your region. This is an infrastructure budget, not a capacity benchmark.

| Monthly active accounts | Emails at 20 per account | Supabase Pro | Vercel Pro | Resend | Base total | INR at assumed ₹85/USD |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 2,000 | $25 | $20 | $0 | $45 | ₹3,825 |
| 1,000 | 20,000 | $25 | $20 | $20 | $65 | ₹5,525 |
| 10,000 | 200,000 | $25 | $20 | $155 | $200 | ₹17,000 |

- [Supabase pricing](https://supabase.com/pricing) lists $25 per month, 100,000 MAU and 8 GB of disk. One Micro instance is covered by the included credit. Connection and IO demand can force an earlier upgrade. Supabase separately quoted $0 for the initial free Mumbai project. Free projects may pause. Budget for production separately.
- [Vercel pricing](https://vercel.com/pricing) lists a $20 developer seat and usage credits. Budget one seat using the standard hosting plan. Promotional bundles can renew at another price. Assume Vercel Pro Cron and web use fit included credit. A one-minute schedule invokes 43,200 functions per 30 days. Measure CPU and duration. A separate worker host would be an additional charge. [Cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing) make Hobby unsuitable for frequent polling.
- [Resend transactional pricing](https://resend.com/pricing) lists 3,000 emails per month and 100 per day for Free. The smallest scenario assumes no day exceeds that cap, including verification. Budget Pro for bursts. Pro lists $20 for 50,000 emails. Enabling overages adds $0.90 per thousand, so 150 additional thousands cost $135. [Rate limits](https://resend.com/docs/api-reference/rate-limit) are team-wide. Confirm actual quota. The initial 50-per-minute worker needs batching or parallel dispatch for a 10,000-person morning digest.
- [Razorpay pricing](https://razorpay.com/pricing/) lists standard domestic charges of 2% plus GST. Confirm subscription-specific charges and applicable taxes. [IPO data pricing](https://ipoalerts.in/pricing) shows ₹499–1,499 plus GST per month for 1,000–5,000 requests. The optional GMP entitlement is additional. A ten-minute five-partition poll needs a higher, negotiated quota. No unverified enterprise price is included.

## Launch checklist

- [ ] Obtain written data rights for timestamps, delays, caching, historical analysis, derived scores, AI processing and email distribution. Review unofficial GMP use separately.
- [ ] Have Indian counsel review SEBI research analyst and investment adviser requirements, marketing, scoring, publications, disclosures and conflicts. No personalised advice, trading or guaranteed returns. A disclaimer alone cannot authorise regulated activity.
- [ ] Review applicable DPDP rules and commencement dates, lawful processing, consent withdrawal, age controls, access, correction, erasure, incident response and processor contracts. Publish legal entity and grievance contacts, consumer cancellation and refund policies, pricing, GST, invoice and recurring-mandate terms.
- [ ] Check live source schemas, contracted rate caps and freshness SLAs. Resolve health errors, establish signed correction procedures and reconcile official filing references. Validate dates against broker cutoffs.
- [ ] Benchmark the scoring hypotheses on a sufficiently broad pre-deadline dataset. Account for delistings, withdrawn and failed issues, missing observations and sector imbalance. Gate publication of unvalidated analytics.
- [ ] Configure domain, HTTPS, callback allowlists, SMTP, secret rotation, edge rate controls, protected admin identities and audit review. Test access isolation in staging. Avoid running the public API with an owner credential.
- [ ] Complete a paid-provider sandbox exercise covering sign-up, one-click unsubscribe, retries after timeout, duplicate events, delayed payment events, invoice retrieval, grace and cancellation. Confirm that a rejected payment never grants new access.
- [ ] Perform backup restoration, accessibility review, load and queue-lag tests, security review, dependency audit and incident exercises. Enable uptime, error, data-age, job-stall and billing reconciliation alerts. Set hard spending caps before increasing traffic.
- [ ] Roll out gradually. Retain the previous Vercel deployment, use backward-compatible migrations and switch off polling, billing or notifications independently if problems occur. Restore the previous working build before rolling back data.
