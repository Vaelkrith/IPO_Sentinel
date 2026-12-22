# API and ingest reference

## Web endpoints

The React client uses same-origin, private JSON requests. Mutations require an Origin matching the application, JSON Content-Type, and the header `X-Sentinel: 1`. Authentication uses HTTP-only cookies. Responses containing private data are never CDN-cached. Errors carry an error string and a 4xx or 5xx status. The dashboard refreshes once a minute. The full service maintains a separate 30-second market cache. These are periodic readings.

| Method and path | Purpose and payload |
| --- | --- |
| GET /api/health | Check database readiness. HTTPS mode calls the board function. |
| GET /api/state | First-party interface state, source and observation metadata and owner-filtered data. No redistribution rights. |
| POST /api/auth | action register or login, email and password of 10–128 characters. Demo verification adds action verify and the captured code. |
| GET /api/google and /api/callback | Optional OAuth and PKCE exchange. |
| POST /api/logout | Clear the current session. |
| POST /api/guest | Local synthetic guest only. |
| POST /api/watch | ipo and Boolean on. |
| POST /api/prefs | data containing category, theme, mode, consent, paused, frequency, quietStart, quietEnd, digestHour and research. Hours are whole IST hours. |
| POST /api/rule | Optional id for edit, enabled, consent and data. See example below. |
| POST /api/removeRule | id of the user's own rule. |
| POST /api/test | Queue an explicitly requested email for a consenting user. Private service only. |
| POST /api/position or /api/removePosition | Optional id with data for save. Removal takes id. See Position in lib/model.ts. |
| POST /api/export or /api/deleteAccount | Download owned records or send confirm equal to DELETE. Deletion requires Auth administration and a resolved mandate. |
| POST /api/research | ipo, question and optional other issue ID. Returns fact, interpretation and citation tuples. |
| POST /api/checkout | plan and period, monthly or annual. Free cancels. No local entitlement from a redirect. |
| POST /api/invoice | invoice ID owned by the current account. |
| POST /api/admin | Restricted operational report. |
| POST /api/correct, /api/unlock, /api/archive | Admin import with data, release a profile lock with ipo, or set archive status with ipo and on. |
| POST /api/config, /api/plan | Admin data object validated against lib/schema.ts. |
| GET /api/cron | Bearer CRON_SECRET. Executes one ingestion, evaluation and dispatch pass. |
| POST /api/webhook | Raw signed Razorpay request with X-Razorpay-Signature and X-Razorpay-Event-Id. |
| GET or POST /api/unsubscribe?t=… | GET displays a confirmation form. Signed POST supports RFC 8058 one-click operation. |

### Hosted GMP comparison

In the Supabase HTTPS deployment, the server reads `GMP_DISPLAY_FEEDS` as a JSON array, empty by default. Before configuration, review [publication and access requirements](OPERATIONS.md). Use up to three independently sourced feeds with distinct publisher names and HTTPS hosts. Only the name is public. Keep credentials in server environment variables. The following endpoint and data are synthetic fixtures.

```json
[{"name":"Example publisher","url":"https://data.example.invalid/premiums","key":"example-only"}]
```

Each endpoint receives a GET with optional bearer authentication and returns a JSON array with at most 1,000 records and a 512 KiB response limit. Redirects are rejected. Map `ipoId` to the exact issue identifier in the board response or [reviewed filings](../supabase/filings.json). Use the original observation timestamp with UTC offset, signed integer paise per share and an optional Boolean dispute flag. A provider using a different format requires an authorised adapter.

```json
[{"ipoId":"test","at":"2026-12-21T16:59:00+05:30","gmpPaise":1550,"disputed":false}]
```

At board request time the server reads providers concurrently. Each warm instance shares a pending request and caches results for ten minutes, including failures. Cold starts and concurrent instances can increase upstream call counts. Each request times out after 3.5 seconds. A failed or malformed feed drops out independently. Invalid configuration disables the batch. The board still loads.

`GET /api/state` includes public `quoteSources` with check times and success flags and optional per-issue `displayQuotes` with source, observation time and amount in paise. No historical storage, alert evaluation or emails use these display feeds. The board shows up to three latest valid sources. Percentages use the price band cap. Different quotes produce a spread and require a manual change in the calculator. Matching amounts are still unofficial.

### Example alert

```json
{
  "enabled": true,
  "consent": true,
  "data": {
    "name": "Demand with time to apply",
    "category": "Mainboard",
    "join": "AND",
    "conditions": [
      {"field":"gmp","op":"above","value":25,"minutes":60},
      {"field":"qib","op":"above","value":5,"minutes":60},
      {"field":"total","op":"above","value":10,"minutes":60},
      {"field":"amount","op":"below","value":20000,"minutes":60},
      {"field":"remaining","op":"above","value":1,"minutes":60}
    ],
    "hysteresis": 0.25,
    "cooldown": 60
  }
}
```

The optional data.ipo narrows scope to one company. Thresholds use displayed units including rupees for rupees and amount. The remaining condition above one hour is strict. Up to ten predicates share one AND or OR group. For a rising threshold the old latch must clear at or below threshold minus reset margin. The opposite applies to falling thresholds. A crossing within cooldown is suppressed until a subsequent reset. Rapid movement compares the latest with the oldest available reading inside the requested window. Non-price calendar events use the provider's explicit status and schedule. Allotment is based on an actual result flag. Do not infer it from the scheduled date.

## Authorised feeds

Set AUTHORISED_FEEDS to a secret JSON array with one object per trusted publisher. Each object has name, url and optional key. The server issues an HTTPS GET with an optional bearer key, no redirects and a nine-second timeout. Do not accept user-selected hosts. The response must be a JSON array matching recordSchema in lib/schema.ts. A provider sends complete profile revisions. Map the same issue to the same ID across providers. Avoid sparse revisions that drop previously verified values. Arrays append historical observations. Omit missing fields. Do not set unknowns to zero.

Development-only synthetic shape, with no URLs or personal information:

```json
[
  {
    "at": "2026-07-10T10:00:00+05:30",
    "profile": {
      "id": "fixture-only",
      "name": "Synthetic example",
      "category": "Mainboard",
      "sector": "Testing",
      "high": 12500,
      "low": 12000,
      "lot": 100,
      "open": "2026-07-10T10:00:00+05:30",
      "close": "2026-07-14T17:00:00+05:30"
    },
    "g": [{"at":"2026-07-10T10:00:00+05:30","gmp":2500}],
    "s": [{"at":"2026-07-10T10:00:00+05:30","qib":2.5,"retail":1.1,"nii":2.3,"total":1.9}]
  }
]
```

Profile and snapshot amounts, including issue size, profits, listing price and EPS, use paise. Margins, listing gains and ROE use percent units, subscription uses multiples. ISO timestamps require offsets. The configured provider name is attached on write. Optional arrays fin and docs accept dated accounts and authorised excerpts. The listing object uses at with price or gain. An external market object contains an attributed 0–100 reading. Never put synthetic examples in production.

The ipoalerts adapter uses their documented EQ and SME mapping, API key header, page size three and latest total subscription. Their date-only fields use 10 am and 5 pm assumptions in IST. A collection timestamp labels the profile. The subscription timestamp is retained. The vendor has discontinued GMP updates. Legacy GMP fields are ignored even if they appear in a response. Review per-issue times, paging and plan capacity with the provider. The adapter is not a live exchange feed.
