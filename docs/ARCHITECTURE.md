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
  Evaluate --> UI[React financial terminal / local FastAPI]
  Forecast --> UI
  UI --> Reports[CSV / JSON / HTML]
```

No database, cloud model service or remote execution. The premium API is a loopback-only browser adapter, not a public customer service. `sales/data.py` validates/aggregates; `forecasting.py` fits/evaluates; `reporting.py` exports actual results. `sales/api.py` owns bounded RAM sessions and background jobs for the React UI; `app.py` remains the separate legacy Streamlit entry point. Changing source/scope/horizon/gap policy invalidates stale results. Separate private environment; no biometric/customer data in source control.

The API adapter preserves native model inputs and ordering. New imports/configuration invalidate prior results; old jobs cannot commit to a replaced dataset. Source, units, effective date/product scope, missing-day assumptions and native model metadata accompany the actual analysis. Frontend displays historical and forecast paths separately. No private uploads are spooled into synchronized source folders. Exact endpoint/security/resource contracts are documented in API.md once verified.
