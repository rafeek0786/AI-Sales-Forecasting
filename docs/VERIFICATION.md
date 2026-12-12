# MarketMind branding verification — 12 December 2026

Display title: **MarketMind AI – Small Business Sales Intelligence Platform**.
The original repository/folder/startup command, midnight-blue/amber design, data pipeline and forecasting models remain unchanged.

- Backend: **70 passed**, one upstream deprecation warning, isolated fixtures.
- Frontend: **9 passed**; TypeScript and production build passed.
- Actual API/browser audit: passed. Exact header and browser title, complete title reflow at 1440/720/390/320px, genuine native chronological forecasting, three candidates, 30-day horizon and authenticated export bytes verified. Five actual screenshots refreshed. No fake forecast responses or model changes.
- Application, browser tab, README, banner/logo, report headings and profile branding updated. Repository description is queued for the same title. Generic descriptions of sales forecasting remain where they describe functionality.

Earlier release evidence follows.

---

# Premium financial terminal verification

Executed on Windows, Python 3.11.9, Node 24.22.0, npm 11.19.1. Hosted CI targets Node 22 LTS. All datasets/fixtures in this audit were generated synthetic records; no private business data was used.

## Final local results

- Complete Python suite: **42 passed in 22.29 seconds**, comprising 14 preserved model/legacy checks and 28 API cases. One upstream Starlette/httpx test-client deprecation warning remained; it was not hidden.
- Frontend: **8 Vitest tests passed in 5.64 seconds**. Controlled API fixtures cover source labels, no invented forecasts, applied/pending scope and CSRF, initial API failure, keyboard/focus restoration, bounded transaction loading, valid growth prerequisites, UTC date interpretation and visible import errors inside the focus-contained dialog.
- TypeScript passed (`tsc -b`) and production build passed: **4.14 seconds**, 1,704 modules; JS 272.76 kB (85.29 kB gzip), CSS 29.72 kB (6.94 kB gzip). Measurements describe this run, not universal performance.
- `pip check`: no broken requirements. npm audited 165 packages and reported zero known vulnerabilities at installation; not a security certification.
- `sales/data.py`, `forecasting.py`, `reporting.py`, `storage.py` and legacy `app.py`: unchanged against the prior release, verified by Git diff. Model definitions, chronological splits, missing-day rules and native interval semantics were preserved.

## Actual browser workflow

`python scripts/check_premium.py` passed against the production UI and owned loopback API. It actually fitted all **three** native candidate methods using **240 daily observations / 960 generated transactions**, selected by training-only rolling MAE, retained the chronological holdout and returned a **30-day** forecast. Model responses were not mocked.

Verified all five navigation workspaces; historical/forecast separation; keyboard End inspection of an actual future chart point; product evidence; measured model comparison; transaction pagination and literal product search; actual JSON download event/filename; authenticated JSON/forecast/comparison/HTML/history/transaction response contents; invalid CSV errors visible inside the import dialog while the active forecast/data remain intact; pending horizon edits disabling evaluation; applying scope clearing the previous forecast and rejecting its export; valid uploaded-gap data labelled private/unverified; missing daily revenue/mean remaining null; and explicit zero filling retaining observed=false. No browser page errors occurred.

Desktop captures are 1440px wide. Mobile 390×844 checks included all five pages, page overflow and panel bounds; equivalent 200% reflow used a 720×450 CSS viewport. Actual browser zoom/OS scaling and physical phones were not exercised. Import keyboard focus containment was checked in-browser.

Five genuine public screenshots use labelled synthetic data only: premium overview, forecast terminal, products, model evidence and mobile overview. Earlier Streamlit captures remain for comparison. Branding SVGs are original artwork, not app screenshots.

Computed text contrast using actual page styles/backgrounds: description **9.86:1**, eyebrow **11.28:1**, panel kicker **8.06:1**, footer **7.75:1**. These sampled pairs pass AA normal-text contrast; this is not a comprehensive accessibility certification.

**File-saving limitation:** actual UI download event/name and authenticated export bytes passed. Native Save As was not tested; no native file-save claim is made.

## Corrections and execution limits

The frontend handoff contained mixed encoding in labels. Original artifacts were retained, reversible UTF-8/CP1252 sequences were repaired without replacement decoding, and final sources were saved as valid UTF-8. Modal focus/import-error placement, brand button styling, scope-row grid placement and accurate product-only search wording were corrected during integration. A unit test's synthetic file did not trigger browser constraint submission in jsdom; it now submits the form event to test the intended error-rendering branch, while the real browser verifies native file selection/submission.

The first small browser harness advanced before the UI reported native job completion; it was changed to wait for the actual completion status, followed by successful result/data assertions. The expanded final workflow passed without changing the forecasting engine.

A silent default npm invocation was canceled. Explicit Node/npm with a process-local writable public-package cache completed successfully; installation reported real registry progress and took about three minutes. The default-cache delay was not conclusively diagnosed. No ACL or private-storage validation was weakened. Native dependencies remain pinned; setup was tested using the existing isolated environment, not a clean Windows machine's private-storage bootstrap.

The new local API has bounded RAM sessions, one native forecast worker, early session/CSRF validation, Host/Origin/forwarded-header restrictions and memory-only bounded multipart uploads. A valid CSV over 1 MiB with 18,000 records passed while disk rollover was forbidden. Sessions/restart are not persistent database storage. The reserved aggregate product name All products is explicitly rejected in uploads with a correction message. No rows are silently truncated, no unsupported interval is invented and no business action executes.

Publication and hosted CI must be verified independently after the commit is pushed; local checks alone do not establish either. Real-business accuracy, forecast calibration under regime change and production multi-user security are not claimed.

---

## Preserved previous-release evidence

# Executed verification

11 December 2026, Windows, Python 3.11.9. New rebuilt implementation, no imported original model/history.

## Application checks

- `python -m pytest -q`: **14 passed in 17.63 seconds, no warnings**, final full run.
- Actual forecasting, three training-only rolling windows, independent final chronological holdout, unchanged model selection when only holdout values change, actual supported ARIMA interval ordering, explicit missing-day assumptions, invalid values/dates/history/horizon bounds, safe report exports and defined zero-sales metrics.
- Real Streamlit AppTest: compute forecast, invalidate when horizon changes, empty upload state.
- ISO timestamp/UTC normalization checked; ambiguous month/day strings rejected. The initial run's date-parser warning and incompatible invalid-input fixture assignment were corrected, then the complete suite reran successfully.
- `python -m pip check`: passed.
- `python -m compileall -q app.py sales scripts tests`: passed.
- Separate environment; exact resolved dependencies in `requirements-lock.txt`. Clean-machine installation is not claimed.

## Measured synthetic evaluation

Executed `python scripts/evaluate_demo.py --output docs/demo_evaluation.json`. Synthetic generator seed 42, 240 days × four fictional products, trend/weekday inputs, 212 training days and 28 untouched holdout days. Measured evaluation wall time: **0.567 seconds** for this run, not a hardware-independent benchmark.

| Model | Training rolling MAE | Holdout MAE | Holdout RMSE | Holdout sMAPE |
|---|---:|---:|---:|---:|
| Weekly seasonal naive | 98.667 | 94.750 | 121.207 | 12.163% |
| Calendar ridge (selected by training MAE) | 76.729 | 72.858 | 88.897 | 8.898% |
| ARIMA (1,1,1) | 164.653 | 221.178 | 257.872 | 24.953% |

All candidates completed. Selected Calendar Ridge has **no calibrated confidence interval**, disclosed rather than invented. ARIMA intervals were separately tested from actual fitted outputs. [Full measured report](demo_evaluation.json).

These results demonstrate execution on synthetic patterns, not real business accuracy. Promotion/holiday effects, stockouts, structural changes and interval calibration need independent domain validation. Revenue units are arbitrary demo units.

## Browser verification

**Seven browser check groups passed** against the real loopback application: synthetic label/history chart, actual forecast evaluation, holdout chart, product evidence, three export events/actual HTTP contents, mobile horizontal reflow and absence of JavaScript page errors. Desktop width 1440px, narrow viewport 390×844px. Three actual screenshots were visually inspected; they show synthetic data only:

- [Desktop overview](screenshots/overview-desktop.png)
- [Computed forecast and measured errors](screenshots/forecast-desktop.png)
- [Narrow-screen overview](screenshots/overview-mobile.png)

Native file-save limitation from this automation host: the browser tests assert download events and actual HTTP response bytes without relying on native temporary-download renaming. Ordinary browser Save As remains a manual check. The server/browser runner owns its test process and stops it after checks; no LAN or service installation.

GitHub Actions is included; its hosted execution is not claimed until independently observed. Publication status is maintained in the parent portfolio progress document.
