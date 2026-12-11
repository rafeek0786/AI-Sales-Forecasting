# AI-Powered Sales Forecasting

**Small-business sales forecasting and revenue intelligence.** A professional local dashboard built with Python, Pandas, Scikit-learn, Statsmodels, Plotly and Streamlit. CPU only, no paid API.

> Rebuilt portfolio edition. This is a new implementation, not a claim that the lost original repository/history was recovered. Included sales are explicitly synthetic; measured demo results do not validate real business forecasts.

![Actual application running on synthetic sales](docs/screenshots/overview-desktop.png)

## Features

- Local CSV upload, validation and revenue/product analysis.
- Interactive daily/monthly charts, equal-length 28-day growth comparison and actual revenue shares.
- Weekly seasonal naive, calendar-feature Ridge and ARIMA (1,1,1).
- Three rolling training windows choose the method; separate chronological holdout measures MAE, RMSE and sMAPE. No shuffled time split.
- Forecasts 1–90 days, separately labelled from historical observations.
- Actual model-based ARIMA 95% intervals where fitted; explicit unavailability for uncalibrated baseline/regression intervals.
- Explicit missing-day policy, convergence/error handling, resource bounds and model/version metadata.
- CSV, JSON and standalone HTML reports with provenance and assumptions.
- Advisory business recommendations; no purchasing, pricing or account changes.

## Windows setup

Python 3.11+, terminal in this folder:

```powershell
py -3.11 scripts/install.py --dev
& "$env:USERPROFILE/Documents/PortfolioRebuild-Private/envs/AI-Sales-Forecasting/Scripts/python.exe" -m streamlit run app.py --server.address 127.0.0.1 --server.port 8502
```

The separate environment is outside OneDrive/source control. Optional override before installation and every run: `$env:PORTFOLIO_PRIVATE_ROOT = Join-Path $env:LOCALAPPDATA 'PortfolioRebuild-Private'`. The installer verifies private directory permissions and rejects cloud locations/unexpected ACL principals. Do not bypass a storage error. No uploaded data or saved model is included in Git. Stop with **Ctrl+C**. No service or LAN listener is installed.

The application needs no persistent database; uploaded rows and fitted results remain in the local session. Downloads are saved only when you choose them. This is a local single-user application, not a multi-tenant public service.

## Data contract

CSV headers: `date,revenue`; optional `product,quantity`. UTF-8, at most 15 MB, 50,000 rows, 20 columns, 100 products and 1,095 calendar days. Revenue/quantity must be finite and nonnegative. Dates must be ISO 8601 (`YYYY-MM-DD` or ISO timestamps), parsed to UTC calendar days; ambiguous month/day strings are rejected. Multiple rows on a date are summed as transactions; duplicates are not silently deleted because identical transactions may be legitimate. Currency is a user-selected label, never inferred or converted.

Forecasting requires at least 90 equally spaced daily totals. Missing days are rejected by default. Explicit zero filling means an assumption of zero sales and is disclosed in UI/reports; it is not observed data. Supply complete data if a missing date actually means unavailable records. Monthly chart edges can be partial months.

## Validation and interpretation

```powershell
python -m pytest -q
python scripts/evaluate_demo.py --output docs/demo_evaluation.json
```

Use the installed environment's Python. Direct installation into your own isolated environment: `python -m pip install -r requirements-dev.txt -c requirements-lock.txt`.

ARIMA may be unavailable if it does not converge. No fake fallback metrics are substituted; usable baselines remain explicit. If the selected model fails the final full-history fit, the app reports failure instead of silently choosing another model. Negative revenue forecasts/bounds are clipped at zero with a disclosure. Intervals depend on statistical assumptions and cannot account for unknown promotions, disruptions or regime changes.

Actual executed results and limitations: [verification](docs/VERIFICATION.md). Optional browser tooling: `npm install`, `npx playwright install chromium`, then `python scripts/check_browser.py`.

[Architecture](docs/ARCHITECTURE.md) · [Workflow](docs/WORKFLOW.md) · [Data card](docs/DATA_CARD.md) · [Interview preparation](docs/INTERVIEW_PREP.md)

MIT source; third-party dependencies keep their respective licenses. See [notices](THIRD_PARTY_NOTICES.md).
