# Verification and limitations

## Results

On 21 and 22 December 2026, Node 24.22.3 with npm 11 ran the following checks in the Cloud workspace.

| Check | Observed result |
| --- | --- |
| TypeScript and Next.js production build | Passed with Next.js 16.5.3 |
| Vitest | 15 passed, including PostgreSQL 18 integration and a local HTTP provider |
| Playwright | Six workflows passed in Chromium. Desktop and 375 px mobile checks passed. Manual screenshot review included 390, 1280 and 1440 px viewports. |
| Runtime dependencies | npm audit --omit=dev reported zero vulnerabilities at check time |
| Background processing | Separate worker produced successful passes without browser input. Two owners received separate events after crossing. Failed transport, retry and concurrent claiming produced one successful delivery per intended recipient in the test. |
| Supabase | A free Mumbai project was provisioned. The private schema had 34 tables, all RLS-enabled. The HTTPS board returned three plans, reviewed public summaries and no anonymous execute permission on the account function. |
| Vercel | Production deployment reached READY. The home page, /api/health and /api/state returned HTTP 200. Health identified the limited Supabase HTTPS connection. |

The test suite exercises local signup, verification capture, login, alert creation, disable controls, local mail capture, ownership, consent links, session isolation, watchlist, research fallback, portfolio editing, calculator arithmetic, mobile navigation, webhook validation and replay, free-plan enforcement, stale observation suppression, rolling threshold reset, missed data and look-ahead filtering. Supabase HTTPS policies were exercised with separate identities in an isolated PostgreSQL test cluster. The production board was checked anonymously after importing the reviewed summaries. A browser regression test covers an empty Open tab, mobile navigation, issuer references and missing GMP. Unit tests cover zero and negative premiums, the staleness cutoff, disputed values and obsolete provider fields. A browser fixture uses a synthetic issue and three test publishers to check timestamped quotes, disagreement and the disclosure. Mocked feed requests check failure isolation, cache sharing, malformed responses, deduplication and exclusion of credentials. No approved third-party GMP endpoint was available for a live test. No external messages, payments or synthetic production issues were used.

## What remains

- The hosted app uses the restricted Supabase HTTPS interface. It can load the public board and provides account-scoped procedures for preferences, rules, watchlists and applications. The hosted selection is a manually reviewed snapshot. Only offers with supporting documents show prices and bid lots. New issues and changes to terms require review. Hosted Auth confirmation, redirects and user delivery need staging verification. The limited deployment caps enabled rules at three. It does not run the full worker, account deletion, administration, paid billing or AI research.
- The private server and worker are implemented and tested locally. An approved private database connection, a worker deployment, licensed feed contracts and real Resend credentials are still required online. The local capture inbox is a simulation. A Resend receipt establishes acceptance only. No bounce processing or independent inbox verification is included.
- Google OAuth, production SMTP, live subscription management, invoice retrieval, Razorpay mandate changes, production monitoring and optional model ranking need provider-specific staging checks. Only the signed payment state changes and replay controls were tested locally. Do not enable payments on the limited deployment.
- Research retrieves attributed structured data and pre-cleared excerpts supplied by a feed. No autonomous document scraping, PDF parsing or unconstrained generative answers. Missing source details stay unavailable. No predictive backtest against a licensed real-world archive was possible. The illustrative score is uncalibrated. Historical strategy analysis uses one threshold with charges and a fixed allotment assumption.
- The application retains source observations, with an upper bound of 5,000 points per series in full-service responses. The table paginates on the client and the full service still builds a shared market snapshot. Large archives will need tighter database pagination, incremental responses, historical rollups and budgeted delivery throughput. The demo uses synthetic dates and price paths. Deployments need working calendar and cutoff validation. No guaranteed update or delivery latency.
- Legal pages are drafts. Accessibility, failover, restore, high-volume, production security and commercial compliance checks are still open. See [release gates](RELEASE.md).
- This package includes source and a GitHub Actions workflow. The source deployment on Vercel is independent of GitHub. The initial GitHub Actions run passed in [Vaelkrith/IPO_Sentinel](https://github.com/Vaelkrith/IPO_Sentinel). Automatic Git-triggered Vercel deployments are not configured.
