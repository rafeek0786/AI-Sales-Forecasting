# Architecture

```mermaid
flowchart LR
  CSV[Private CSV / labelled synthetic demo] --> Validate[Validate dates, values and bounds]
  Validate --> Scope[Product scope + explicit gap policy]
  Scope --> History[Daily equally spaced revenue]
  History --> Split[Chronological train / final holdout]
  Split --> CV[Three rolling windows inside training]
  CV --> Select[Select lowest training rolling MAE]
  Split --> Evaluate[Untouched holdout error evaluation]
  Select --> Refit[Refit selected model on full history]
  Refit --> Forecast[Future values + supported intervals]
  Evaluate --> UI[Streamlit / Plotly]
  Forecast --> UI
  UI --> Reports[CSV / JSON / HTML]
```

No customer API, database, external model service or remote execution. `sales/data.py` validates/aggregates; `forecasting.py` fits/evaluates; `reporting.py` exports actual results. `app.py` owns UI/session state. Changing source/scope/horizon/gap policy invalidates stale results. Separate private environment; no biometric/customer data in source control.
