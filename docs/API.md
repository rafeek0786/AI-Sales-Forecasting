# Local browser API

The React application uses this independent FastAPI adapter around the unchanged `sales/data.py`, `sales/forecasting.py` and `sales/reporting.py`. It is a local workstation application, not a LAN service or multi-user account system. Start using the repository's supported runner on `http://127.0.0.1:8602`; never bind to `0.0.0.0`. Uvicorn must run with proxy headers disabled.

## Session and security boundary

`GET /api/state` creates an explicitly labelled synthetic demonstration in RAM and returns `csrf_token`. Send the session cookie and `X-CSRF-Token` with every mutation, including `DELETE /api/session`. The random cookie is HttpOnly, SameSite Strict, scoped to `/api`, with a 30-minute idle lifetime. HTTP is intentionally loopback-only; the cookie is not marked Secure on HTTP. At most four independent sessions are retained; a fifth receives 429 rather than silently evicting an active workspace. A running native computation finishes before that session can expire; clearing it invalidates/discards its eventual result.

The adapter checks both loopback peer and exact loopback Host, rejects forwarded headers, foreign Origin and cross-site requests, and supplies restrictive same-origin CSP, nosniff and frame protection. No wildcard CORS, authentication tokens, account passwords, telemetry or remote listeners are used. API responses use `Cache-Control: no-store`. This does not isolate mutually untrusted programs already running as the same Windows user, and resource limits are not a production authentication system.

## Data and resource limits

- Upload exactly one multipart `file`. Workspace session authorization is checked before multipart parsing. Files remain in bounded memory and are never spooled to OS temporary files.
- Maximum CSV payload 15 MiB; entire multipart request 15 MiB plus 256 KiB; 50,000 rows and 20 columns, with no silent truncation. Prepared frame memory is limited to 32 MiB per session. One upload parser/CSV operation runs globally at a time.
- Existing validation enforces ISO dates, nonnegative finite numeric data, 100 products, product names up to 100 characters, and no more than 1,095 calendar days. The literal product `All products` is reserved by the legacy aggregation function and is explicitly rejected; rename that CSV product before upload.
- Data uploads are labelled `uploaded_private`, meaning user-supplied and not independently verified, even if they resemble the demonstration. Demonstration rows use `synthetic_demo`. Nothing is saved to source or private storage by this adapter.
- Forecasting requires 90–1,095 equally spaced daily values. Horizon is 1–90 days. Exactly one native forecasting job runs globally; navigation and job polling remain responsive. No forced native cancellation or arbitrary processing-time guarantee is claimed.
- Changing dataset, date range, product, horizon, currency units or missing-day policy clears prior results. A running job snapshots its inputs and cannot commit after the workspace changes. No stale model report can be exported.

## Endpoints and exact shapes

`GET /api/health` returns `{status:"ready", mode:"loopback_only", storage:"bounded memory only"}` without session data.

`GET /api/state` returns:

```text
csrf_token
dataset: {id, source, name, rows, columns, date_start, date_end}
scope: {product, start, end, horizon, missing, currency}
summary: {revenue, mean_daily_revenue, transactions, units,
          observed_days, calendar_days, missing_days}
history: [{timestamp, revenue, observed}]
history_error: null|string
analytics:
  monthly/yearly: [{period, revenue, observed_days, calendar_days, complete}]
  products: [{product, revenue, quantity, transactions}]
  weekday: [{weekday, revenue}]  # Monday=0, Sunday=6
forecast: null|{selected_model, comparison, validation, forecast,
               notes, failures, metadata}
filters: {products, date_start, date_end}
limits, limitations
```

All aggregates describe the **current applied scope**. `units` and product `quantity` are null when the uploaded file lacks quantity. Zero is retained when actually recorded. History uses all calendar dates in the selected range: missing dates have `observed:false` and `revenue:null` under `Reject gaps`. Only the explicit zero-sales policy changes those revenues to zero; they still have `observed:false`. The daily mean is null when missing days remain unresolved. `history_error` explains gaps, an empty scope, or insufficient forecast history while actual transaction/period aggregates remain usable. Monthly/yearly `complete` compares actual observed dates with the full calendar period, so partial periods are not annualized or extrapolated. No growth percentage or certainty score is invented.

`POST /api/config` accepts partial or full scope fields. `start/end` are ISO dates within dataset bounds, inclusive; `product` is one of `filters.products`. `missing` is exactly `Reject gaps` (default) or `Explicitly treat missing days as zero sales`. `currency` is a printable 1–32-character units label, **not a currency conversion**. Unknown fields/nulls/invalid ranges are rejected without replacing the current scope. Returns the complete state.

`POST /api/dataset` accepts `{ "mode": "demo" }` and resets that session to deterministic synthetic history. `POST /api/upload` accepts multipart `file` only; validated uploads replace that session's dataset. Both return state and invalidate previous forecasts.

`GET /api/transactions?search=&product=&start=&end=&page=1&page_size=10` returns `{items,total,page,pages,page_size,scope,source}`. Optional product/dates override applied scope for this **preview only**; exports continue using applied scope. Search is a literal case-insensitive product substring, up to 100 characters, never a regular expression. Page size is 1–100; no total record is silently dropped. Items contain `{record_id,date,product,revenue,quantity?}`. Generated `SI-00001` IDs are local row pointers, not verified business transaction identities. Date timestamps are normalized UTC calendar observations, with no claim of an original transaction time.

`POST /api/forecast` (no body) starts actual three-method computation and returns `{status:"running",id,dataset_id,started_at}`. `GET /api/job` returns `idle`, `running`, `completed`, `failed` or `discarded`; terminal jobs add `finished_at` and errors/discards add `detail`. Concurrent forecasts receive 409. Native methods are weekly seasonal naive, calendar ridge and ARIMA(1,1,1), unchanged from the original pipeline. Selection uses rolling windows inside training, independently evaluated chronological holdout, and a final full-history refit. Candidate failures remain in `failures`; unsupported confidence intervals are not invented. Forecast rows contain `{timestamp,forecast_revenue,lower_95?,upper_95?}`; holdout `validation` rows contain `{timestamp,actual,forecast}`. Notes disclose statistical limitations and any nonnegative clipping. Metadata includes versions, times, history lengths, selection rules, dataset source, applied scope and explicitly zero-filled count.

`GET /api/export/{kind}` supports:

| Kind | Contents / prerequisite |
|---|---|
| `sample.csv` | Explicit deterministic synthetic sample, independent of current upload |
| `transactions.csv` | Current scope's actual validated transactions and source/scope/units metadata |
| `historical.csv` | Current daily history, observed flags, missing-day assumption and source/scope/units metadata |
| `forecast.csv` | Actual current forecast with provenance, selected model and generation time; requires completed current forecast |
| `comparison.csv` | Actual model evaluation and provenance; same prerequisite |
| `evaluation.json` | Existing JSON reporting function, including actual forecast, evaluation, assumptions and metadata |
| `report.html` | Existing escaped self-contained report; same prerequisite |

Downloads use `sales_<kind>` filenames. CSV formula-like text is escaped using the existing safe CSV function. HTML escapes supplied labels; the same-origin policy disables scripts in reports. Empty/no-forecast prerequisites return actionable errors rather than fabricated data.

`DELETE /api/session` clears RAM state and cookie; an already running native fit finishes and is discarded. No source data, account, database or file is deleted.

## Verification

`tests/test_api.py` covers local-boundary protections, private memory uploads, CSRF/session isolation, expiry/capacity, data/setting validation, gap honesty, quantity unavailability, actual aggregation/pagination, real saved-result forecasting/exports, single-worker exclusion, stale-job invalidation and safe error handling. Run the repository's complete tests and production build before publication; final measured counts belong in `docs/VERIFICATION.md`, not implied here.
