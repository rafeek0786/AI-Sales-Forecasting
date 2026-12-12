import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Database,
  FileBarChart2,
  FolderInput,
  Gauge,
  Layers3,
  LineChart,
  LoaderCircle,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { importFile, post, request } from "./api";
import type { Scope, State, TransactionPage } from "./types";
import { Bars, PeriodChart, RevenueChart } from "./charts";
import { dateLabel, formatNumber, observedGrowth } from "./format";
const BRAND_NAME = "MarketMind AI – Small Business Sales Intelligence Platform";

type View = "overview" | "forecast" | "products" | "evidence" | "reports";
const navigation: { id: View; name: string; icon: typeof Activity }[] = [
  { id: "overview", name: "Revenue overview", icon: Activity },
  { id: "forecast", name: "Forecast terminal", icon: LineChart },
  { id: "products", name: "Product intelligence", icon: Package },
  { id: "evidence", name: "Model evidence", icon: Layers3 },
  { id: "reports", name: "Reports & data", icon: FileBarChart2 },
];
const missingPolicies = [
  "Reject gaps",
  "Explicitly treat missing days as zero sales",
];
function Panel({
  title,
  kicker,
  children,
  action,
  className = "",
}: {
  title: string;
  kicker?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-head">
        <div>
          {kicker && <span className="kicker">{kicker}</span>}
          <h2>{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Modal({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null),
    closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab" && ref.current) {
        const elements = [
          ...ref.current.querySelectorAll<HTMLElement>(
            "button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href]",
          ),
        ];
        const first = elements[0],
          last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Import sales dataset"
        tabIndex={-1}
        ref={ref}
      >
        <div className="modal-heading">
          <div>
            <span className="kicker">LOCAL DATA WORKSPACE</span>
            <h2>Import sales dataset</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close import dialog"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export default function App() {
  useEffect(() => {
    document.title = BRAND_NAME;
  }, []);
  const [state, setState] = useState<State | null>(null),
    [draft, setDraft] = useState<Scope | null>(null),
    [view, setView] = useState<View>("overview"),
    [initialError, setInitialError] = useState(""),
    [feedback, setFeedback] = useState<{
      kind: "error" | "success";
      text: string;
    } | null>(null),
    [busy, setBusy] = useState(""),
    [fitting, setFitting] = useState(false),
    [importOpen, setImportOpen] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [showIntervals, setShowIntervals] = useState(true),
    [period, setPeriod] = useState<"monthly" | "yearly">("monthly"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [records, setRecords] = useState<TransactionPage>({
      items: [],
      total: 0,
      page: 1,
      pages: 1,
    }),
    [recordsBusy, setRecordsBusy] = useState(false),
    [recordsError, setRecordsError] = useState(""),
    [version, setVersion] = useState(0);
  const polling = useRef<ReturnType<typeof setTimeout> | null>(null),
    alive = useRef(true);
  const locked = !!busy || fitting;
  async function refresh() {
    const next = await request<State>("/api/state");
    if (!alive.current) return;
    setState(next);
    setDraft({ ...next.scope });
    setInitialError("");
    setVersion((previous) => previous + 1);
    return next;
  }
  useEffect(() => {
    alive.current = true;
    refresh().catch((error) => setInitialError(error.message));
    return () => {
      alive.current = false;
      if (polling.current) clearTimeout(polling.current);
    };
  }, []);
  useEffect(() => {
    if (!state || view !== "reports") return;
    const controller = new AbortController();
    setRecordsBusy(true);
    setRecordsError("");
    const timeout = setTimeout(() => {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "10",
      });
      if (search) params.set("search", search);
      request<TransactionPage>("/api/transactions?" + params, {
        signal: controller.signal,
      })
        .then((result) => {
          setRecords(result);
          setRecordsBusy(false);
        })
        .catch((error) => {
          if (error.name !== "AbortError") {
            setRecordsBusy(false);
            setRecordsError(error.message);
          }
        });
    }, 180);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [
    state?.dataset.id,
    state?.scope.start,
    state?.scope.end,
    state?.scope.product,
    view,
    page,
    search,
    version,
  ]);
  function errorMessage(error: unknown) {
    setFeedback({
      kind: "error",
      text:
        error instanceof Error
          ? error.message
          : "The local operation could not complete.",
    });
  }
  function navigate(next: View) {
    setView(next);
    document.getElementById("workspace")?.focus();
    window.scrollTo({ top: 0 });
  }
  async function applyScope(next: Scope) {
    if (!state) return;
    setBusy("scope");
    setFeedback(null);
    try {
      await post("/api/config", state.csrf_token, next);
      await refresh();
      setPage(1);
      setFeedback({
        kind: "success",
        text: "Scope applied. Previous forecasts were cleared; run a new evaluation for this exact history.",
      });
    } catch (error) {
      errorMessage(error);
    } finally {
      setBusy("");
    }
  }
  async function runForecast() {
    if (!state) return;
    setFitting(true);
    setFeedback(null);
    try {
      await post("/api/forecast", state.csrf_token);
      setState((previous) =>
        previous ? { ...previous, forecast: null } : previous,
      );
      let attempts = 0;
      const poll = async () => {
        try {
          const job = await request<{
            status: string;
            error?: string;
            detail?: string;
          }>("/api/job");
          if (job.status === "completed") {
            await refresh();
            setFitting(false);
            setFeedback({
              kind: "success",
              text: "Actual chronological evaluation and forecast completed.",
            });
          } else if (["failed", "discarded"].includes(job.status)) {
            throw new Error(
              job.error ||
                job.detail ||
                (job.status === "discarded"
                  ? "The scope changed during evaluation. Run the current scope again."
                  : "Forecasting could not complete. No fallback values were invented."),
            );
          } else if (attempts++ >= 180) {
            throw new Error(
              "The local job is taking longer than expected. Refresh to inspect its real status; completion is not assumed.",
            );
          } else polling.current = setTimeout(poll, 1000);
        } catch (error) {
          setFitting(false);
          errorMessage(error);
        }
      };
      await poll();
    } catch (error) {
      setFitting(false);
      errorMessage(error);
    }
  }
  async function download(kind: string) {
    setBusy("export");
    setFeedback(null);
    try {
      const response = await fetch("/api/export/" + kind, {
        credentials: "same-origin",
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(
          typeof detail.detail === "string"
            ? detail.detail
            : `Export unavailable (${response.status})`,
        );
      }
      const payload = await response.blob(),
        url = URL.createObjectURL(payload),
        anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "sales_intelligence_" + kind;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setFeedback({
        kind: "success",
        text: "Actual export response generated. Your browser controls file saving.",
      });
    } catch (error) {
      errorMessage(error);
    } finally {
      setBusy("");
    }
  }
  async function importDataset(event: FormEvent) {
    event.preventDefault();
    if (!state || !file) return;
    setBusy("import");
    setFeedback(null);
    try {
      if (file.size > 15 * 1024 * 1024)
        throw new Error(
          "CSV exceeds 15 MB. Narrow the input instead of truncating records.",
        );
      await importFile(state.csrf_token, file);
      await refresh();
      setFile(null);
      setImportOpen(false);
      setPage(1);
      setSearch("");
      setFeedback({
        kind: "success",
        text: "Sales data validated locally. Previous forecast results were invalidated.",
      });
    } catch (error) {
      errorMessage(error);
    } finally {
      setBusy("");
    }
  }
  const pending =
      !!state &&
      !!draft &&
      JSON.stringify(state.scope) !== JSON.stringify(draft),
    invalidScope =
      !!draft &&
      (!draft.start ||
        !draft.end ||
        draft.start > draft.end ||
        !Number.isInteger(draft.horizon) ||
        draft.horizon < 1 ||
        draft.horizon > 90),
    model = state?.forecast;
  const source = state
    ? state.dataset.source === "synthetic_demo"
      ? "Synthetic demonstration"
      : "Private upload · provenance unverified"
    : "Connecting";
  const growth = state ? observedGrowth(state.history) : null;
  const forecastTotal = model?.forecast.length
    ? model.forecast.reduce((sum, row) => sum + row.forecast_revenue, 0)
    : null;
  const actualMetrics = model?.comparison.find(
    (row) => row.model === model.selected_model,
  );
  const intervals =
    !!model?.forecast.length &&
    model.forecast.every(
      (row) =>
        typeof row.lower_95 === "number" && typeof row.upper_95 === "number",
    );
  const ready =
    !!state && !state.history_error && state.summary.calendar_days >= 90;
  const exportAction = (
    kind: string,
    label: string,
    requiresForecast = true,
  ) => (
    <button
      className="button subtle"
      disabled={locked || (requiresForecast && !model)}
      onClick={() => download(kind)}
    >
      <ArrowDownToLine size={16} />
      {label}
    </button>
  );
  function quickRange(days: number | null) {
    if (!draft || !state) return;
    let start = state.filters.date_start;
    if (days) {
      const end = new Date(state.filters.date_end.slice(0, 10) + "T00:00:00Z");
      end.setUTCDate(end.getUTCDate() - days + 1);
      start = end.toISOString().slice(0, 10);
      if (start < state.filters.date_start) start = state.filters.date_start;
    }
    setDraft({ ...draft, start, end: state.filters.date_end });
  }
  const dataView = state ? (
    <>
      <div className="source-tag">
        <span
          className={
            state.dataset.source === "synthetic_demo"
              ? "synthetic-dot"
              : "private-dot"
          }
        />
        {source}
      </div>
      <span className="status-divider" />
      <span>{formatNumber(state.dataset.rows)} transactions</span>
      <span className="status-divider" />
      <span>{state.scope.product}</span>
      <span className="status-divider" />
      <span>
        {state.scope.currency} <small>label only · no conversion</small>
      </span>
    </>
  ) : null;
  return (
    <div className="terminal">
      <a className="skip-link" href="#workspace">
        Skip to content
      </a>
      <header className="masthead">
        <button
          className="brand"
          onClick={() => navigate("overview")}
          aria-label={`${BRAND_NAME} overview`}
        >
          <span className="brand-mark">
            <img
              src="/brand.svg"
              width="38"
              height="38"
              alt=""
              aria-hidden="true"
            />
          </span>
          <span className="brand-name">{BRAND_NAME}</span>
        </button>
        <div className="masthead-meta">
          <span className="local-badge">
            <ShieldCheck size={14} />
            LOCAL PROCESSING
          </span>
          <button
            className="icon-button"
            aria-label="Refresh actual workspace"
            disabled={locked}
            onClick={() => refresh().catch(errorMessage)}
          >
            <RefreshCw size={18} />
          </button>
          <button
            className="button outline"
            onClick={() => setImportOpen(true)}
            disabled={locked}
          >
            <Upload size={16} />
            Import CSV
          </button>
        </div>
      </header>
      <nav className="financial-nav" aria-label="Application navigation">
        {navigation.map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "active" : ""}
            aria-current={view === item.id ? "page" : undefined}
            onClick={() => navigate(item.id)}
          >
            <item.icon size={16} />
            {item.name}
          </button>
        ))}
        <span className="nav-edition">REBUILT PORTFOLIO EDITION</span>
      </nav>
      <main id="workspace" tabIndex={-1}>
        {!state || !draft ? (
          <div className="initial-state">
            {initialError ? (
              <>
                <Database size={39} />
                <h1>Forecast workspace unavailable</h1>
                <p>{initialError}</p>
                <p>
                  Start the local backend and retry. No substitute sales or
                  model results are shown.
                </p>
                <button
                  className="button amber"
                  onClick={() =>
                    refresh().catch((error) => setInitialError(error.message))
                  }
                >
                  <RefreshCw size={17} />
                  Retry connection
                </button>
              </>
            ) : (
              <>
                <LoaderCircle className="spin" size={32} />
                <h1>Opening the local terminal</h1>
                <p>Loading actual dataset and scope information…</p>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="workspace-heading">
              <div>
                <span className="eyebrow">SALES / REVENUE INTELLIGENCE</span>
                <h1>
                  {view === "overview"
                    ? "A sharper perspective on revenue."
                    : view === "forecast"
                      ? "The next horizon, with evidence."
                      : view === "products"
                        ? "Understand what drives your top line."
                        : view === "evidence"
                          ? "A fair test of the future."
                          : "Your evidence, ready to share."}
                </h1>
                <p>
                  {view === "overview"
                    ? "Explore recorded performance, test the models, and plan with clear boundaries."
                    : view === "forecast"
                      ? "Historical observations and statistical projections, kept visibly distinct."
                      : view === "products"
                        ? "Actual contribution within the applied scope. Revenue is not profit."
                        : view === "evidence"
                          ? "Training-only rolling selection. Independent chronological holdout."
                          : "Actual data and model outputs, with their assumptions attached."}
                </p>
              </div>
              <button
                className="button amber"
                disabled={locked || pending || !ready}
                onClick={runForecast}
              >
                {fitting ? (
                  <LoaderCircle className="spin" size={17} />
                ) : (
                  <Sparkles size={17} />
                )}{" "}
                {fitting
                  ? "Evaluating…"
                  : model
                    ? "Re-run evaluation"
                    : "Run forecast evaluation"}
              </button>
            </div>
            <div className="data-status">{dataView}</div>
            <section className="scope-bar" aria-label="Forecast scope">
              <div className="scope-label">
                <span className="scope-icon">
                  <CalendarDays size={18} />
                </span>
                <span>
                  APPLIED SCOPE
                  <small>
                    {dateLabel(state.scope.start)} —{" "}
                    {dateLabel(state.scope.end, true)}
                  </small>
                </span>
              </div>
              <label>
                <span>Product</span>
                <select
                  value={draft.product}
                  onChange={(event) =>
                    setDraft({ ...draft, product: event.target.value })
                  }
                  disabled={locked}
                >
                  {[
                    "All products",
                    ...state.filters.products.filter(
                      (product) => product !== "All products",
                    ),
                  ].map((product) => (
                    <option key={product}>{product}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>From</span>
                <input
                  type="date"
                  aria-label="Scope start date"
                  value={draft.start.slice(0, 10)}
                  min={state.filters.date_start.slice(0, 10)}
                  max={state.filters.date_end.slice(0, 10)}
                  onChange={(event) =>
                    setDraft({ ...draft, start: event.target.value })
                  }
                  disabled={locked}
                />
              </label>
              <label>
                <span>To</span>
                <input
                  type="date"
                  aria-label="Scope end date"
                  value={draft.end.slice(0, 10)}
                  min={state.filters.date_start.slice(0, 10)}
                  max={state.filters.date_end.slice(0, 10)}
                  onChange={(event) =>
                    setDraft({ ...draft, end: event.target.value })
                  }
                  disabled={locked}
                />
              </label>
              <label>
                <span>Horizon</span>
                <input
                  type="number"
                  aria-label="Forecast horizon"
                  min={1}
                  max={90}
                  step={1}
                  value={draft.horizon || ""}
                  onChange={(event) =>
                    setDraft({ ...draft, horizon: Number(event.target.value) })
                  }
                  disabled={locked}
                />
                <small>1–90 future days</small>
              </label>
              <button
                className="button scope-apply"
                onClick={() => applyScope(draft)}
                disabled={locked || !pending || invalidScope}
              >
                {busy === "scope" ? (
                  <LoaderCircle className="spin" size={16} />
                ) : (
                  <Check size={16} />
                )}
                Apply scope
              </button>
              <div className="scope-options">
                <div className="quick-range" aria-label="Quick date range">
                  <span>RANGE</span>
                  {[
                    { label: "30D", days: 30 },
                    { label: "90D", days: 90 },
                    { label: "ALL", days: null },
                  ].map((item) => (
                    <button
                      key={item.label}
                      disabled={locked}
                      onClick={() => quickRange(item.days)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <label className="inline-select">
                  <span>Missing dates</span>
                  <select
                    aria-label="Missing dates policy"
                    value={draft.missing}
                    onChange={(event) =>
                      setDraft({ ...draft, missing: event.target.value })
                    }
                    disabled={locked}
                  >
                    {missingPolicies.map((policy) => (
                      <option key={policy}>{policy}</option>
                    ))}
                  </select>
                </label>
                <label className="inline-select currency">
                  <span>Revenue units</span>
                  <select
                    aria-label="Revenue units, label only no conversion"
                    value={draft.currency}
                    onChange={(event) =>
                      setDraft({ ...draft, currency: event.target.value })
                    }
                    disabled={locked}
                  >
                    {[
                      ...new Set([
                        "Demo units",
                        "INR",
                        "USD",
                        "EUR",
                        "Other units",
                        state.scope.currency,
                      ]),
                    ].map((unit) => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
            {pending && (
              <div className="notice pending" role="status">
                <Clock3 size={17} />
                <span>
                  {invalidScope
                    ? "Choose valid dates and a horizon of 1–90 days before applying."
                    : "Unapplied changes. Charts and exports still reflect the applied scope above. Apply scope before evaluating."}
                </span>
              </div>
            )}
            {state.history_error && (
              <div className="notice error" role="alert">
                <Activity size={18} />
                <span>
                  {state.history_error} Supply complete history or explicitly
                  choose the zero-sales assumption.
                </span>
              </div>
            )}
            {state.summary.missing_days > 0 &&
              state.scope.missing !== "Reject gaps" && (
                <div className="notice warning">
                  <CalendarDays size={18} />
                  <span>
                    {state.summary.missing_days} calendar{" "}
                    {state.summary.missing_days === 1 ? "day" : "days"}{" "}
                    explicitly assumed zero sales. These are not observed
                    measurements.
                  </span>
                </div>
              )}
            {!ready && !state.history_error && (
              <p className="prerequisite">
                <Clock3 size={15} />
                Forecasting needs at least 90 complete daily observations. This
                scope has {state.summary.calendar_days} calendar days;
                historical analysis remains available.
              </p>
            )}
            {feedback && !(importOpen && feedback.kind === "error") && (
              <div
                className={`notice ${feedback.kind}`}
                role={feedback.kind === "error" ? "alert" : "status"}
              >
                <span>{feedback.text}</span>
                <button
                  className="icon-button"
                  aria-label="Dismiss notice"
                  onClick={() => setFeedback(null)}
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {fitting && (
              <div className="job-banner" role="status">
                <LoaderCircle className="spin" size={19} />
                <span>
                  <strong>Fitting actual forecast models</strong>
                  <small>
                    Three rolling windows inside training history, then a
                    separate holdout. No values are shown before computation
                    succeeds.
                  </small>
                </span>
                <div className="job-progress">
                  <i />
                </div>
              </div>
            )}
            {(view === "overview" || view === "forecast") && (
              <div className="metric-strip">
                <article>
                  <div>
                    <span>RECORDED REVENUE</span>
                    <Database size={17} />
                  </div>
                  <strong>{formatNumber(state.summary.revenue)}</strong>
                  <p>{state.scope.currency} · current scope</p>
                </article>
                <article>
                  <div>
                    <span>DAILY AVERAGE</span>
                    <Activity size={17} />
                  </div>
                  <strong>
                    {formatNumber(state.summary.mean_daily_revenue, 1)}
                  </strong>
                  <p>
                    {state.summary.observed_days} observed /{" "}
                    {state.summary.calendar_days} calendar days
                  </p>
                </article>
                <article>
                  <div>
                    <span>LATEST 28-DAY CHANGE</span>
                    <TrendingUp size={17} />
                  </div>
                  <strong
                    className={
                      growth === null
                        ? "unavailable"
                        : growth >= 0
                          ? "positive"
                          : "negative"
                    }
                  >
                    {growth === null
                      ? "Unavailable"
                      : `${growth >= 0 ? "+" : ""}${formatNumber(growth, 1)}%`}
                  </strong>
                  <p>
                    {growth === null
                      ? "Needs 56 fully observed days and nonzero prior revenue"
                      : "Against the preceding 28 observed days"}
                  </p>
                </article>
                <article className="forecast-metric">
                  <div>
                    <span>FORECAST TOTAL</span>
                    <LineChart size={17} />
                  </div>
                  <strong>
                    {forecastTotal === null
                      ? "Not computed"
                      : formatNumber(forecastTotal)}
                  </strong>
                  <p>
                    {forecastTotal === null
                      ? "Run actual evaluation for this scope"
                      : `${model?.metadata.horizon_days} future days · estimate, not a guarantee`}
                  </p>
                </article>
              </div>
            )}
            {(view === "overview" || view === "forecast") && (
              <div
                className={`terminal-layout ${view === "forecast" ? "expanded-chart" : ""}`}
              >
                <Panel
                  title="Revenue trajectory"
                  kicker="HISTORICAL OBSERVATIONS / MODEL OUTLOOK"
                  className="main-chart-panel"
                  action={
                    <div className="chart-actions">
                      <span className={`model-state ${model ? "ready" : ""}`}>
                        <i />
                        {model ? "FORECAST COMPUTED" : "HISTORICAL VIEW"}
                      </span>
                      {exportAction(
                        model ? "forecast.csv" : "historical.csv",
                        model ? "Forecast CSV" : "History CSV",
                        !!model,
                      )}
                    </div>
                  }
                >
                  <div className="chart-summary">
                    <div>
                      <strong>{formatNumber(state.summary.revenue)}</strong>
                      <span>{state.scope.currency} recorded</span>
                    </div>
                    <div className="chart-legend">
                      <span>
                        <i className="blue" />
                        Historical record
                      </span>
                      <span className={!model ? "disabled-legend" : ""}>
                        <i className="amber" />
                        Forecast · not observed
                      </span>
                      {intervals && (
                        <span>
                          <i className="interval" />
                          95% model interval
                        </span>
                      )}
                    </div>
                  </div>
                  <RevenueChart
                    history={state.history}
                    future={model?.forecast || []}
                    units={state.scope.currency}
                    interval={showIntervals}
                  />
                  <div className="chart-bottom">
                    <label
                      className={`toggle-label ${!intervals ? "disabled" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={showIntervals && intervals}
                        disabled={!intervals}
                        onChange={(event) =>
                          setShowIntervals(event.target.checked)
                        }
                      />
                      Show actual model interval
                    </label>
                    <span>
                      {model && !intervals
                        ? "No calibrated interval for selected method."
                        : !model
                          ? "Run evaluation to calculate an outlook."
                          : "Intervals are conditional estimates, never a guarantee."}
                    </span>
                  </div>
                </Panel>
                <aside className="forecast-desk">
                  <Panel title="Forecast desk" kicker="MODEL STATUS">
                    <div className="model-orbit">
                      <LineChart size={28} />
                      <span className={model ? "complete" : ""} />
                    </div>
                    <span className="desk-caption">
                      {model
                        ? "SELECTED BY TRAINING MAE"
                        : "AWAITING EVALUATION"}
                    </span>
                    <h3>
                      {model
                        ? model.selected_model
                        : "Evidence before estimates."}
                    </h3>
                    <p>
                      {model
                        ? "The selected method has the lowest average error across three rolling training windows."
                        : "Three methods will be compared against a transparent baseline, with an untouched chronological holdout."}
                    </p>
                    {actualMetrics ? (
                      <div className="desk-metrics">
                        <div>
                          <span>HOLDOUT MAE</span>
                          <strong>{formatNumber(actualMetrics.mae, 2)}</strong>
                        </div>
                        <div>
                          <span>HOLDOUT sMAPE</span>
                          <strong>
                            {formatNumber(actualMetrics.smape_percent, 2)}%
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <div className="desk-methods">
                        <span>
                          <Check size={14} />
                          Weekly seasonal naive
                        </span>
                        <span>
                          <Check size={14} />
                          Calendar Ridge
                        </span>
                        <span>
                          <Check size={14} />
                          ARIMA (1,1,1)
                        </span>
                      </div>
                    )}
                    <button
                      className="button outline full"
                      onClick={() => navigate("evidence")}
                    >
                      Review model evidence
                      <ArrowUpRight size={16} />
                    </button>
                    <div className="desk-foot">
                      <ShieldCheck size={15} />
                      No automatic business actions.
                    </div>
                  </Panel>
                  <div className="scope-mini">
                    <span className="kicker">DATA WINDOW</span>
                    <div>
                      <CalendarDays size={19} />
                      <span>
                        {dateLabel(state.scope.start, true)}
                        <ArrowRight size={12} />
                        {dateLabel(state.scope.end, true)}
                      </span>
                    </div>
                    <p>
                      Forecast extends {state.scope.horizon} days beyond this
                      applied history. Changing scope clears stale results.
                    </p>
                  </div>
                </aside>
              </div>
            )}
            {view === "overview" && (
              <div className="overview-lower">
                <Panel
                  title={
                    period === "monthly"
                      ? "Monthly recorded revenue"
                      : "Yearly recorded revenue"
                  }
                  kicker="PERIOD PERFORMANCE"
                  action={
                    <div className="segmented">
                      <button
                        className={period === "monthly" ? "active" : ""}
                        onClick={() => setPeriod("monthly")}
                      >
                        Monthly
                      </button>
                      <button
                        className={period === "yearly" ? "active" : ""}
                        onClick={() => setPeriod("yearly")}
                      >
                        Yearly
                      </button>
                    </div>
                  }
                >
                  <div
                    className="period-scroll"
                    tabIndex={0}
                    role="region"
                    aria-label="Recorded period revenue chart"
                  >
                    <PeriodChart
                      rows={state.analytics[period]}
                      units={state.scope.currency}
                    />
                  </div>
                  <p className="panel-footnote">
                    First and last periods can be partial. Totals are not
                    annualized or passed off as matched year-over-year growth.
                  </p>
                </Panel>
                <Panel
                  title="Product contribution"
                  kicker="ACTUAL REVENUE MIX"
                  action={
                    <button
                      className="text-button"
                      onClick={() => navigate("products")}
                    >
                      All products
                      <ArrowUpRight size={14} />
                    </button>
                  }
                >
                  <Bars
                    rows={state.analytics.products
                      .slice(0, 5)
                      .map((product) => ({
                        name: product.product,
                        value: product.revenue,
                      }))}
                  />
                  <p className="panel-footnote">
                    Revenue within applied scope; margin and profitability are
                    not inferred.
                  </p>
                </Panel>
              </div>
            )}
            {view === "forecast" && (
              <>
                <Panel
                  title="Untouched holdout evidence"
                  kicker="OBSERVATIONS VERSUS HISTORICAL PREDICTIONS"
                  action={
                    model && (
                      <span className="info-chip">
                        {model.metadata.holdout_days} FINAL DAYS
                      </span>
                    )
                  }
                >
                  {model ? (
                    <>
                      <RevenueChart
                        history={model.validation.map((point) => ({
                          timestamp: point.timestamp,
                          revenue: point.actual,
                          observed: true,
                        }))}
                        future={[]}
                        comparison={model.validation.map((point) => ({
                          timestamp: point.timestamp,
                          value: point.forecast,
                        }))}
                        units={state.scope.currency}
                      />
                      <div className="validation-table">
                        <table>
                          <thead>
                            <tr>
                              <th>UTC date</th>
                              <th>Actual revenue</th>
                              <th>Holdout prediction</th>
                              <th>Absolute error</th>
                            </tr>
                          </thead>
                          <tbody>
                            {model.validation.slice(-7).map((point) => (
                              <tr key={point.timestamp}>
                                <td>{dateLabel(point.timestamp, true)}</td>
                                <td>{formatNumber(point.actual, 2)}</td>
                                <td className="amber-text">
                                  {formatNumber(point.forecast, 2)}
                                </td>
                                <td>
                                  {formatNumber(
                                    Math.abs(point.actual - point.forecast),
                                    2,
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="panel-footnote">
                        Last 7 holdout observations shown; all{" "}
                        {model.metadata.holdout_days} holdout days contribute to
                        evaluation. Historical validation predictions are not
                        future observations.
                      </p>
                    </>
                  ) : (
                    <div className="empty-state">
                      <Gauge size={33} />
                      <h3>No evaluation yet</h3>
                      <p>
                        Run the current history through actual models to measure
                        its chronological holdout.
                      </p>
                    </div>
                  )}
                </Panel>
                {model && (
                  <div className="model-notes">
                    {model.notes.map((note) => (
                      <div className="notice neutral" key={note}>
                        <ShieldCheck size={17} />
                        <span>{note}</span>
                      </div>
                    ))}
                    {Object.entries(model.failures).map(([name, message]) => (
                      <div className="notice warning" key={name}>
                        <span>
                          <strong>{name} unavailable:</strong> {message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {view === "products" && (
              <>
                <div className="product-summary">
                  <div>
                    <span className="eyebrow">
                      APPLIED SCOPE / PRODUCT ANALYTICS
                    </span>
                    <h2>
                      Contribution is a starting point,
                      <br />
                      not the whole business story.
                    </h2>
                    <p>
                      Inspect product totals, recorded quantities and
                      descriptive weekday patterns. These are observations, not
                      profit or demand guarantees.
                    </p>
                  </div>
                  <div className="product-summary-stat">
                    <Package size={28} />
                    <strong>{state.analytics.products.length}</strong>
                    <span>products represented in this scope</span>
                  </div>
                </div>
                <div className="product-grid">
                  {state.analytics.products.map((product, index) => (
                    <article className="product-card" key={product.product}>
                      <div className="product-card-top">
                        <span className={`product-icon tone-${index % 4}`}>
                          <Package size={22} />
                        </span>
                        <span>{String(index + 1).padStart(2, "0")}</span>
                      </div>
                      <h3>{product.product}</h3>
                      <strong>{formatNumber(product.revenue)}</strong>
                      <span className="product-units">
                        {state.scope.currency} recorded revenue
                      </span>
                      <div className="product-details">
                        <div>
                          <span>Recorded quantity</span>
                          <b>{formatNumber(product.quantity)}</b>
                        </div>
                        <div>
                          <span>Transactions</span>
                          <b>{formatNumber(product.transactions)}</b>
                        </div>
                        <div>
                          <span>Share of scoped revenue</span>
                          <b>
                            {typeof state.summary.revenue === "number" &&
                            state.summary.revenue > 0
                              ? `${formatNumber((product.revenue / state.summary.revenue) * 100, 1)}%`
                              : "Unavailable"}
                          </b>
                        </div>
                      </div>
                      <button
                        className="text-button"
                        disabled={
                          locked || state.scope.product === product.product
                        }
                        onClick={() =>
                          applyScope({
                            ...state.scope,
                            product: product.product,
                          })
                        }
                      >
                        Apply this product
                        <ArrowRight size={15} />
                      </button>
                    </article>
                  ))}
                </div>
                <div className="overview-lower">
                  <Panel
                    title="Observed weekday revenue"
                    kicker="DESCRIPTIVE PATTERN · NOT A LEARNED FORECAST"
                  >
                    <Bars
                      rows={state.analytics.weekday.map((item) => ({
                        name: item.weekday,
                        value: item.revenue,
                      }))}
                    />
                    <p className="panel-footnote">
                      Recorded totals by weekday, within this scope. Weekday mix
                      does not prove future seasonality.
                    </p>
                  </Panel>
                  <Panel
                    title="A considered planning note"
                    kicker="ADVISORY ONLY"
                  >
                    <div className="planning-note">
                      <span>
                        <Sparkles size={27} />
                      </span>
                      <h3>Check the context behind the curve.</h3>
                      <p>
                        Review promotions, stockouts, pricing, holidays and
                        service changes before using a forecast to commit
                        resources. Revenue alone does not establish margin or
                        demand.
                      </p>
                      <div>
                        <ShieldCheck size={16} />
                        No purchasing, pricing or customer action is performed.
                      </div>
                    </div>
                  </Panel>
                </div>
              </>
            )}
            {view === "evidence" &&
              (!model ? (
                <Panel
                  title="Models earn their place"
                  kicker="TRANSPARENT CHRONOLOGICAL EVALUATION"
                >
                  <div className="empty-state">
                    <Layers3 size={36} />
                    <h3>No model results to report</h3>
                    <p>
                      Train on at least 90 complete daily observations. Metrics
                      remain unavailable until actual computation finishes.
                    </p>
                  </div>
                  <div className="method-steps">
                    <div>
                      <span>01</span>
                      <h3>Respect the calendar</h3>
                      <p>
                        Separate the final chronological holdout before choosing
                        the method.
                      </p>
                    </div>
                    <div>
                      <span>02</span>
                      <h3>Select within training</h3>
                      <p>
                        Three 7-day rolling windows choose the lowest training
                        MAE.
                      </p>
                    </div>
                    <div>
                      <span>03</span>
                      <h3>Measure, then refit</h3>
                      <p>
                        Evaluate the untouched holdout, then refit the selected
                        method on full history.
                      </p>
                    </div>
                  </div>
                </Panel>
              ) : (
                <>
                  <div className="evidence-summary">
                    <div>
                      <span className="eyebrow">
                        SELECTED BY TRAINING-ONLY ROLLING MAE
                      </span>
                      <h2>{model.selected_model}</h2>
                      <p>
                        {model.metadata.training_days} training days ·{" "}
                        {model.metadata.holdout_days} untouched holdout days ·{" "}
                        {model.metadata.horizon_days} future days
                      </p>
                    </div>
                    <div>
                      <span>COMPUTED AT UTC</span>
                      <strong>{model.metadata.generated_at_utc}</strong>
                    </div>
                  </div>
                  <Panel
                    title="Actual model comparison"
                    kicker="NO RANDOM TIME SPLITS / NO HOLDOUT-BASED SELECTION"
                    action={exportAction("comparison.csv", "Comparison CSV")}
                  >
                    <div className="metrics-table">
                      <table>
                        <thead>
                          <tr>
                            <th>Method</th>
                            <th>Training rolling MAE</th>
                            <th>Holdout MAE</th>
                            <th>Holdout RMSE</th>
                            <th>Holdout sMAPE</th>
                          </tr>
                        </thead>
                        <tbody>
                          {model.comparison.map((row) => (
                            <tr
                              className={
                                row.model === model.selected_model
                                  ? "selected-model"
                                  : ""
                              }
                              key={row.model}
                            >
                              <td>
                                <strong>{row.model}</strong>
                                {row.model === model.selected_model && (
                                  <span className="selection-tag">
                                    <Check size={12} />
                                    SELECTED
                                  </span>
                                )}
                              </td>
                              <td>
                                {formatNumber(row.training_rolling_mae, 3)}
                              </td>
                              <td>{formatNumber(row.mae, 3)}</td>
                              <td>{formatNumber(row.rmse, 3)}</td>
                              <td>{formatNumber(row.smape_percent, 3)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="panel-footnote">
                      MAE/RMSE are in selected revenue units; sMAPE is a
                      percentage. Selection uses the training windows, never the
                      displayed holdout rank.
                    </p>
                  </Panel>
                  <div className="overview-lower">
                    <Panel
                      title="Model information"
                      kicker="VERSIONS & VALIDATION SCOPE"
                    >
                      <dl className="evidence-facts">
                        <div>
                          <dt>History</dt>
                          <dd>
                            {model.metadata.history_start} —{" "}
                            {model.metadata.history_end}
                          </dd>
                        </div>
                        <div>
                          <dt>Training observations</dt>
                          <dd>{model.metadata.training_days} days</dd>
                        </div>
                        <div>
                          <dt>Holdout observations</dt>
                          <dd>{model.metadata.holdout_days} days</dd>
                        </div>
                        <div>
                          <dt>Statsmodels</dt>
                          <dd>{model.metadata.statsmodels_version}</dd>
                        </div>
                        <div>
                          <dt>Scikit-learn</dt>
                          <dd>{model.metadata.sklearn_version}</dd>
                        </div>
                        <div>
                          <dt>Selection</dt>
                          <dd>{model.metadata.selection}</dd>
                        </div>
                      </dl>
                    </Panel>
                    <Panel
                      title="What uncertainty means"
                      kicker="NO INVENTED CONFIDENCE"
                    >
                      <div className="uncertainty-note">
                        <ShieldCheck size={28} />
                        <h3>
                          {intervals
                            ? "Actual 95% model intervals available"
                            : "No calibrated interval for this method"}
                        </h3>
                        <p>
                          {intervals
                            ? "The ARIMA interval assumes the fitted statistical process remains applicable. It is not a guarantee of revenue."
                            : "Calendar Ridge and the weekly baseline do not provide calibrated prediction intervals here. No envelope is invented for visual effect."}
                        </p>
                      </div>
                      {model.notes.map((note) => (
                        <p className="panel-footnote" key={note}>
                          {note}
                        </p>
                      ))}
                      {Object.entries(model.failures).map(([name, message]) => (
                        <div className="notice warning" key={name}>
                          <span>
                            {name}: {message}
                          </span>
                        </div>
                      ))}
                    </Panel>
                  </div>
                </>
              ))}
            {view === "reports" && (
              <>
                <div className="report-intro">
                  <span className="report-mark">
                    <FileBarChart2 size={32} />
                  </span>
                  <div>
                    <span className="eyebrow">EXPORT THE EVIDENCE</span>
                    <h2>Clear records. Honest assumptions.</h2>
                    <p>
                      Actual source, product scope, units and statistical
                      caveats accompany the outputs.
                    </p>
                  </div>
                </div>
                <div className="report-grid">
                  {[
                    {
                      kind: "forecast.csv",
                      title: "Future revenue projection",
                      format: "CSV",
                      description:
                        "Actual forecast timestamps, units, model/source metadata and supported bounds.",
                      model: true,
                    },
                    {
                      kind: "evaluation.json",
                      title: "Complete model evidence",
                      format: "JSON",
                      description:
                        "Measured errors, model metadata, failed candidates, source and assumptions.",
                      model: true,
                    },
                    {
                      kind: "report.html",
                      title: "Portable business report",
                      format: "HTML",
                      description:
                        "A self-contained report with actual evaluation and clear limitations.",
                      model: true,
                    },
                    {
                      kind: "historical.csv",
                      title: "Historical observations",
                      format: "CSV",
                      description:
                        "Applied-scope historical data, including clearly identified missing-day assumptions.",
                      model: false,
                    },
                  ].map((item) => (
                    <article className="report-card" key={item.kind}>
                      <span className="format-label">{item.format}</span>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                      {exportAction(
                        item.kind,
                        `Download ${item.format}`,
                        item.model,
                      )}
                      {item.model && !model && (
                        <small>Requires actual forecast evaluation</small>
                      )}
                    </article>
                  ))}
                </div>
                <Panel
                  title="Sales transaction records"
                  kicker="BOUNDED, SEARCHABLE, LOCAL"
                  action={exportAction(
                    "transactions.csv",
                    "Export scoped CSV",
                    false,
                  )}
                >
                  <div className="transaction-toolbar">
                    <label>
                      <Search size={17} />
                      <input
                        aria-label="Search transaction records"
                        value={search}
                        onChange={(event) => {
                          setSearch(event.target.value);
                          setPage(1);
                        }}
                        placeholder="Search product names…"
                        maxLength={100}
                      />
                    </label>
                    <span>Applied scope: {state.scope.product}</span>
                  </div>
                  {recordsError ? (
                    <div className="notice error" role="alert">
                      <span>{recordsError}</span>
                      <button
                        className="text-button"
                        onClick={() => setVersion((value) => value + 1)}
                      >
                        Retry records
                      </button>
                    </div>
                  ) : (
                    <>
                      <div
                        className="transactions-table"
                        aria-busy={recordsBusy}
                      >
                        <table>
                          <thead>
                            <tr>
                              {[
                                "Date (UTC)",
                                "Product",
                                "Quantity",
                                "Revenue",
                              ].map((label) => (
                                <th key={label}>{label}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {records.items.map((record, index) => (
                              <tr key={`${String(record.date)}-${index}`}>
                                <td>
                                  {typeof record.date === "string"
                                    ? dateLabel(record.date, true)
                                    : "Unavailable"}
                                </td>
                                <td>
                                  {String(record.product ?? "Unavailable")}
                                </td>
                                <td>
                                  {typeof record.quantity === "number"
                                    ? formatNumber(record.quantity)
                                    : "Unavailable"}
                                </td>
                                <td>
                                  {typeof record.revenue === "number"
                                    ? formatNumber(record.revenue, 2)
                                    : "Unavailable"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {recordsBusy && (
                          <div className="loading-records" role="status">
                            <LoaderCircle className="spin" size={19} />
                            Loading actual records…
                          </div>
                        )}
                        {!recordsBusy && !records.items.length && (
                          <p className="no-records">
                            No matching records. Try a different search.
                          </p>
                        )}
                      </div>
                      <div className="pagination">
                        <span>
                          {formatNumber(records.total)} matching{" "}
                          {records.total === 1 ? "record" : "records"} · Page{" "}
                          {page} of {Math.max(1, records.pages)}
                        </span>
                        <div>
                          <button
                            className="button subtle small"
                            disabled={recordsBusy || page <= 1}
                            onClick={() => setPage((value) => value - 1)}
                          >
                            <ChevronLeft size={16} />
                            Previous
                          </button>
                          <button
                            className="button subtle small"
                            disabled={
                              recordsBusy ||
                              page >= records.pages ||
                              !records.total
                            }
                            onClick={() => setPage((value) => value + 1)}
                          >
                            Next
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </Panel>
                <Panel title="Data workspace" kicker="SOURCE & INPUT CONTRACT">
                  <div className="data-facts">
                    <div>
                      <span>SOURCE</span>
                      <strong>{source}</strong>
                    </div>
                    <div>
                      <span>DATASET ROWS</span>
                      <strong>{formatNumber(state.dataset.rows)}</strong>
                    </div>
                    <div>
                      <span>AVAILABLE HISTORY</span>
                      <strong>
                        {state.dataset.date_start} — {state.dataset.date_end}
                      </strong>
                    </div>
                    <div>
                      <span>PROCESSING</span>
                      <strong>Local session memory · no cloud model API</strong>
                    </div>
                  </div>
                  <div className="data-actions">
                    {exportAction("sample.csv", "Synthetic sample CSV", false)}
                    <button
                      className="button outline"
                      disabled={locked}
                      onClick={async () => {
                        if (
                          !window.confirm(
                            "Replace this local session with the explicitly synthetic demo? Current forecasts will be cleared.",
                          )
                        )
                          return;
                        setBusy("demo");
                        try {
                          await post("/api/dataset", state.csrf_token, {
                            mode: "demo",
                          });
                          await refresh();
                          setPage(1);
                          setSearch("");
                          setFeedback({
                            kind: "success",
                            text: "Synthetic demonstration restored. Previous forecast results were cleared.",
                          });
                        } catch (error) {
                          errorMessage(error);
                        } finally {
                          setBusy("");
                        }
                      }}
                    >
                      <RefreshCw size={16} />
                      Restore synthetic demo
                    </button>
                  </div>
                </Panel>
              </>
            )}
            <footer className="terminal-footer">
              <span>
                <ShieldCheck size={14} />
                LOCAL EVIDENCE · NO AUTOMATIC BUSINESS ACTIONS
              </span>
              <span>MarketMind AI – Small Business Sales Intelligence Platform / REBUILT PORTFOLIO EDITION</span>
            </footer>
          </>
        )}
      </main>
      {importOpen && (
        <Modal onClose={() => setImportOpen(false)}>
          <p className="body-copy">
            A local UTF-8 CSV with <code>date,revenue</code>. Optional{" "}
            <code>product,quantity</code>. Import replaces this session’s data
            and invalidates old forecasts.
          </p>
          <form onSubmit={importDataset}>
            {feedback?.kind === "error" && (
              <div className="notice error" role="alert">
                {feedback.text}
              </div>
            )}
            <label className="import-drop">
              <FolderInput size={32} />
              <strong>{file ? file.name : "Choose a sales CSV"}</strong>
              <span>Maximum 15 MB · 50,000 rows · 20 columns</span>
              <input
                type="file"
                accept=".csv,text/csv"
                required
                aria-label="Sales dataset CSV"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
            <div className="import-requirements">
              <span>
                <Check size={15} />
                ISO dates (YYYY-MM-DD or ISO timestamps)
              </span>
              <span>
                <Check size={15} />
                Finite, nonnegative revenue and quantities
              </span>
              <span>
                <Check size={15} />
                No silent truncation or invented missing dates
              </span>
            </div>
            <div className="notice neutral">
              <ShieldCheck size={18} />
              <span>
                Use consented data and keep private source files outside
                GitHub/synchronized project folders. Uploaded provenance is not
                independently verified.
              </span>
            </div>
            <button
              type="submit"
              className="button amber full"
              disabled={locked || !file}
            >
              {busy === "import" ? (
                <LoaderCircle className="spin" size={17} />
              ) : (
                <Upload size={17} />
              )}
              Validate & import
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
