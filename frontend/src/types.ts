export interface Scope {
  product: string;
  start: string;
  end: string;
  horizon: number;
  missing: string;
  currency: string;
}
export interface HistoricalPoint {
  timestamp: string;
  revenue: number | null;
  observed: boolean;
}
export interface ForecastPoint {
  timestamp: string;
  forecast_revenue: number;
  lower_95?: number | null;
  upper_95?: number | null;
}
export interface Comparison {
  model: string;
  training_rolling_mae: number;
  mae: number;
  rmse: number;
  smape_percent: number;
}
export interface ModelResult {
  selected_model: string;
  comparison: Comparison[];
  validation: { timestamp: string; actual: number; forecast: number }[];
  forecast: ForecastPoint[];
  notes: string[];
  failures: Record<string, string>;
  metadata: {
    generated_at_utc: string;
    history_start: string;
    history_end: string;
    history_days: number;
    training_days: number;
    holdout_days: number;
    horizon_days: number;
    selection: string;
    statsmodels_version: string;
    sklearn_version: string;
  };
}
export interface Product {
  product: string;
  revenue: number;
  quantity: number | null;
  transactions: number;
}
export interface State {
  csrf_token: string;
  dataset: {
    id: string;
    source: string;
    name: string;
    rows: number;
    columns: string[];
    date_start: string;
    date_end: string;
  };
  scope: Scope;
  summary: {
    revenue: number | null;
    mean_daily_revenue: number | null;
    transactions: number;
    units: number | null;
    observed_days: number;
    calendar_days: number;
    missing_days: number;
  };
  history: HistoricalPoint[];
  analytics: {
    monthly: { period: string; revenue: number }[];
    yearly: { period: string; revenue: number }[];
    products: Product[];
    weekday: { weekday: string; revenue: number }[];
  };
  forecast: ModelResult | null;
  history_error: string | null;
  filters: { products: string[]; date_start: string; date_end: string };
  limitations: string[];
}
export interface TransactionPage {
  items: Record<string, unknown>[];
  total: number;
  page: number;
  pages: number;
}
