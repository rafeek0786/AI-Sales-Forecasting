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
