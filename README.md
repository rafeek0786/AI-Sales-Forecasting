<p align="center"><img src="docs/logo.svg" width="76" alt="MarketMind AI – Small Business Sales Intelligence Platform original logo" /></p>

# MarketMind AI – Small Business Sales Intelligence Platform

**Know the history. Measure the outlook.**

![Original midnight-blue and amber branding, not an application screenshot](docs/banner.svg)

[![Functional checks](https://github.com/rafeek0786/AI-Sales-Forecasting/actions/workflows/tests.yml/badge.svg)](https://github.com/rafeek0786/AI-Sales-Forecasting/actions/workflows/tests.yml)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
[![MIT](https://img.shields.io/badge/License-MIT-F59E0B)](LICENSE)

A local financial analytics terminal with a custom **React/TypeScript interface, FastAPI adapter and preserved Python forecasting engine**. Historical observations, model forecasts and statistical uncertainty remain visibly distinct. No GPU, paid API or cloud model service.

> Rebuilt portfolio edition. The original rebuilt release and subsequent interface upgrade are not a claim that lost source/history was recovered. Included sales are explicitly synthetic. Measured demo errors do not establish real business forecasting accuracy.

![Actual premium financial terminal using explicitly synthetic records](docs/screenshots/premium-forecast-desktop.png)

## Quick Start — Windows

> **Machine-specific:** These steps use Mohammed Rafeek’s existing project folder and private Python environment. Other users should follow the general installation instructions below.

1. In VS Code, choose **File → Open Folder…** and open **Desktop → projects → AI-Sales-Forecasting**.
2. Choose **Terminal → New Terminal**. Use a **PowerShell** terminal.
3. Copy this single command, paste it into the terminal, and press **Enter**:

   ```powershell
   & "$env:USERPROFILE\Documents\PortfolioRebuild-Private\envs\AI-Sales-Forecasting\Scripts\python.exe" scripts/start.py
   ```

4. Open **http://127.0.0.1:8602** in your browser.
5. To stop the application, click the same terminal and press **Ctrl+C**.

## An evidence-first financial workspace

- Local CSV validation, revenue/product analysis and historical trends.
- Date/product scope, configurable forecast horizon and an explicit missing-day policy.
- Weekly seasonal naive, calendar-feature Ridge and ARIMA (1,1,1).
- Three training-only rolling windows select the method. A separate chronological holdout measures MAE, RMSE and sMAPE. No shuffled time split or holdout-based model selection.
- Future daily forecasts, with actual ARIMA 95% model-based intervals only when supported. Baseline/regression intervals remain unavailable rather than invented.
- Model comparison, held-out observations, source/units/version metadata and actual CSV/JSON/HTML evidence.
- Bounded memory-only local sessions; no private database or uploaded dataset in source control.
- Retained legacy Streamlit interface and model tests.

No purchasing, pricing, inventory or account action is performed automatically. Currency is a selected units label, never an inferred conversion.

## Windows quick start

Use **Python 3.11** and **Node.js 22.12+** with npm. From this repository:

```powershell
py -3.11 scripts/install.py --dev
& "$env:USERPROFILE/Documents/PortfolioRebuild-Private/envs/AI-Sales-Forecasting/Scripts/python.exe" scripts/start.py
```

Open **http://127.0.0.1:8602**. Setup creates/reuses the private Python environment and builds the frontend. The supported launcher serves the production UI/API together on loopback, without trusted proxy headers. Stop with **Ctrl+C**; no service or LAN listener is installed.

If Documents is synchronized, choose an unsynchronized location before setup and every later run:

```powershell
$env:PORTFOLIO_PRIVATE_ROOT = Join-Path $env:LOCALAPPDATA 'PortfolioRebuild-Private'
py -3.11 scripts/install.py --dev
& "$env:PORTFOLIO_PRIVATE_ROOT/envs/AI-Sales-Forecasting/Scripts/python.exe" scripts/start.py
```

Do not bypass private-storage ACL validation. Data and fitted results stay in session RAM; restart clears that analysis. Explicit downloads are controlled by your browser. This is a local single-user application, not a public multi-tenant service.

For an existing isolated environment:

```powershell
python -m pip install -r requirements-dev.txt -c requirements-lock.txt
cd frontend
npm ci
npm run build
cd ..
python scripts/start.py
```

Node is needed to build/develop; a built interface is served by Python. The legacy interface remains separately available with `python -m streamlit run app.py --server.address 127.0.0.1 --server.port 8502`.

## Data and forecast contract

UTF-8 CSV headers: **date,revenue**; optional **product,quantity**. Limits: 15 MB, 50,000 rows, 20 columns, 100 products and 1,095 calendar days. Revenue/quantity must be finite and nonnegative. Dates must be ISO 8601 (`YYYY-MM-DD` or ISO timestamps), normalized to UTC calendar days. Ambiguous month/day strings are rejected. Transaction rows on one date are summed; identical transactions are not silently deleted.

Forecasting needs **90–1,095 equally spaced daily totals** and a horizon of **1–90 days**. Missing dates are rejected by default. Explicit zero filling is an assumption of zero sales, disclosed in the analysis/report; it is not an observation. Monthly/yearly edges may be partial periods. No confidence or annual-growth value is fabricated when history does not support it.

ARIMA may fail convergence. Actual failures remain visible; no fake metrics are substituted. If the selected model fails the final fit, the system reports failure instead of silently switching models. Negative forecast values/bounds are clipped at zero with a disclosure. Intervals rely on the fitted process and cannot predict unknown promotions, disruptions or regime changes.

## Verification and development

```powershell
python -m pytest -q
python -m pip check
cd frontend
npm test
npm run typecheck
npm run build
```

Use the private environment's Python. [Executed verification](docs/VERIFICATION.md) records actual results and limitations. Lock files record tested versions; the CI badge links the real hosted workflow. A source commit alone is not proof of passing CI or publication.

## Actual before and after

| Earlier Streamlit | Custom financial terminal |
|---|---|
| [Desktop overview](docs/screenshots/overview-desktop.png) | [Desktop overview](docs/screenshots/premium-overview-desktop.png) |
| [Computed forecast](docs/screenshots/forecast-desktop.png) | [Forecast terminal](docs/screenshots/premium-forecast-desktop.png) |
| [Mobile overview](docs/screenshots/overview-mobile.png) | [Mobile overview](docs/screenshots/premium-overview-mobile.png) |

[Product intelligence](docs/screenshots/premium-products-desktop.png) · [Model evidence](docs/screenshots/premium-models-desktop.png) · [API contract](docs/API.md)

Screenshots are actual running interfaces on generated data. The SVG banner is branding, not a screenshot. Local verification: **42 Python tests, 8 frontend tests, TypeScript, production build and real integrated browser workflow passed**. Hosted CI is represented by the real badge; see verification for warnings and limits.

Optional browser regression setup:

```powershell
cd frontend
npx playwright install chromium
cd ..
python scripts/check_premium.py
```

## Architecture

```mermaid
flowchart LR
  Input[Private CSV or labelled synthetic demo] --> Boundary[Loopback and session boundary]
  Boundary --> Validate[Existing date/value validation]
  Validate --> Scope[Product, dates and explicit gap policy]
  Scope --> History[Equally spaced daily totals]
  History --> Selection[Training-only rolling selection]
  History --> Holdout[Untouched chronological holdout]
  Selection --> Refit[Actual full-history refit]
  Refit --> Forecast[Future values and supported intervals]
  Holdout --> UI[React financial terminal]
  Forecast --> UI
  UI --> Reports[Actual CSV / JSON / HTML]
```

```text
frontend/                 custom React/TypeScript financial terminal
sales/api.py              bounded local sessions and background forecast adapter
sales/data.py             preserved validation and daily aggregation
sales/forecasting.py      preserved rolling selection and native model inference
sales/reporting.py        preserved evidence generation
sales/storage.py          unchanged private-storage guard
app.py                    retained legacy Streamlit workspace
scripts/                  setup, loopback startup and verification
tests/                   model, legacy UI and API regressions
docs/                    architecture, workflow, data card and actual evidence
```

[Architecture](docs/ARCHITECTURE.md) · [Workflow](docs/WORKFLOW.md) · [Data card](docs/DATA_CARD.md) · [Interview preparation](docs/INTERVIEW_PREP.md) · [Dependency notices](THIRD_PARTY_NOTICES.md)

MIT for original source/branding. Third-party libraries retain their licenses. No private sales dataset, trained private artifact or sensitive original Git history is distributed.
