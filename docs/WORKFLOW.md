# Demonstration workflow

1. Install into the verified private environment, start on loopback, open the printed URL.
2. Choose **Synthetic demo**, read the explicit provenance and selected revenue units.
3. Explore daily revenue, monthly totals and latest-versus-preceding 28-day growth. Product tab shows actual contribution, not profit.
4. Choose all products or an individual product. Missing-day policy defaults to rejection.
5. Forecast lab → **Run forecast evaluation**. Read selected method, actual holdout errors, failed candidates and interval limitations.
6. Inspect historical solid versus forecast dashed lines, then actual-versus-predicted holdout evidence.
7. Reports → download actual forecast CSV, evaluation JSON or self-contained HTML report.
8. Upload your own consented CSV locally if appropriate. Review timezone/date semantics, returns, prices, promotions and data completeness first.
9. Stop with Ctrl+C. No background service remains.

Changing a forecast input invalidates the old session result. Reports stay disabled until a new successful computation.

## Premium local terminal workflow

Build the custom frontend during setup and run `python scripts/start.py`, then open loopback port 8602. Start with explicitly labelled synthetic records or import a private CSV. Choose a product, effective dates, declared currency units, gap policy and horizon before computing a forecast. Changing those choices invalidates the previous forecast rather than presenting a stale scope. Read recorded observations separately from forecast values and any supported statistical interval; inspect actual rolling/holdout model evidence before downloading exports. The retained Streamlit app remains available separately on port 8502.

Uploaded data stays in RAM under API bounds, not in source control or a synchronized temporary upload directory. Restart clears this analysis. Export/download is explicit. Forecast recommendations are advisory and perform no business action. See API.md and VERIFICATION.md for the exact implemented contract and actual executed checks.
