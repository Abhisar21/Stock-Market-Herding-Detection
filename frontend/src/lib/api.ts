/**
 * Centralized API client for the Stock Market Herding Detection Flask backend.
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:5001';

export interface ApiMeta {
  count?: number;
  start_date?: string | null;
  end_date?: string | null;
  sector?: string | null;
  available_sectors?: string[];
  primary_model?: string;
  model_filter?: string;
  market_return_proxy?: string;
  herding_rule?: string;
  distinction_note?: string;
  threshold_method?: string;
  csad_threshold?: number;
  percentile?: number;
  disclaimer?: string;
}

export interface ApiSuccess<T> {
  status: 'ok';
  data: T;
  meta?: ApiMeta;
}

export interface ApiError {
  status: 'error';
  error: {
    code: string;
    message: string;
  };
}

export class ApiClientError extends Error {
  code: string;
  httpStatus: number;

  constructor(message: string, code = 'API_ERROR', httpStatus = 500) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

async function handleApiResponse<T>(res: Response): Promise<{ data: T; meta?: ApiMeta }> {
  let json: ApiSuccess<T> | ApiError;
  try {
    json = await res.json();
  } catch {
    throw new ApiClientError(
      `Invalid JSON response from backend (HTTP ${res.status}).`,
      'INVALID_JSON',
      res.status
    );
  }

  if (!res.ok || json.status === 'error') {
    const errPayload = json as ApiError;
    throw new ApiClientError(
      errPayload?.error?.message || `Request failed with HTTP ${res.status}`,
      errPayload?.error?.code || 'HTTP_ERROR',
      res.status
    );
  }

  return { data: json.data, meta: json.meta };
}

export async function apiGet<T>(
  endpoint: string,
  params?: Record<string, string | number | undefined | null>
): Promise<{ data: T; meta?: ApiMeta }> {
  const url = new URL(`${API_BASE_URL}/api${endpoint}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        url.searchParams.set(key, String(value).trim());
      }
    });
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError(
      `Unable to reach the backend API at ${API_BASE_URL}. Please ensure the Flask server is running.`,
      'NETWORK_ERROR',
      0
    );
  }

  return handleApiResponse<T>(res);
}

export async function apiPost<T>(
  endpoint: string,
  body: Record<string, unknown>
): Promise<{ data: T; meta?: ApiMeta }> {
  const url = `${API_BASE_URL}/api${endpoint}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError(
      `Unable to reach the backend API at ${API_BASE_URL}. Please ensure the Flask server is running.`,
      'NETWORK_ERROR',
      0
    );
  }

  return handleApiResponse<T>(res);
}

/* ---------- Endpoint Response Types ---------- */

export interface HealthData {
  service: string;
  healthy: boolean;
  all_sources_loaded: boolean;
  datasets: {
    daily_market_metrics_rows: number;
    sector_dispersion_rows: number;
    features_rows: number;
    regime_predictions_rows: number;
    rolling_herding_rows: number;
  };
  date_coverage: {
    market_min: string;
    market_max: string;
    regimes_min: string;
    regimes_max: string;
    rolling_herding_min: string;
    rolling_herding_max: string;
  };
}

export interface OverviewData {
  project: string;
  dataset_summary: {
    unique_stocks: number;
    total_company_metadata_symbols: number;
    missing_from_stocks: string[];
    unique_sectors: number;
    available_sectors: string[];
    date_min: string;
    date_max: string;
    total_trading_days: number;
    return_price_basis: string;
    market_return_basis: string;
  };
  herding_test_summary: {
    method: string;
    specification: string;
    cov_type: string;
    gamma2: number;
    gamma2_pvalue: number;
    herding_evidence: boolean;
    interpretation: string;
  };
  regime_model_summary: {
    primary_model: string;
    comparison_model: string;
    n_clusters: number;
    kmeans_test_silhouette: number;
    gmm_test_silhouette: number;
  };
  rolling_herding_summary: {
    window_days: number;
    cov_type: string;
    hac_maxlags: number;
    total_windows: number;
    windows_with_negative_gamma2: number;
    windows_with_herding_evidence: number;
    herding_evidence_pct: number;
  };
}

export interface DashboardData {
  latest_date: string;
  latest_market_metrics: {
    n_stocks: number;
    market_return: number;
    abs_market_return: number;
    csad: number;
    cssd: number;
  };
  latest_dispersion_regime: {
    primary_model: string;
    kmeans_cluster: number;
    kmeans_regime: string;
    gmm_cluster: number;
    gmm_regime: string;
    note: string;
  };
  latest_rolling_herding: {
    date: string;
    window_start_date: string;
    n_obs: number;
    gamma1: number;
    gamma2: number;
    gamma2_se: number;
    gamma2_pvalue: number;
    herding_evidence: boolean;
  };
  summary_statistics: {
    total_market_days: number;
    mean_csad: number;
    mean_cssd: number;
    full_sample_gamma2: number;
    full_sample_gamma2_pvalue: number;
    full_sample_herding_evidence: boolean;
    rolling_windows_with_herding_evidence: number;
    total_rolling_windows: number;
  };
  recent_30d: Array<{
    date: string;
    market_return: number;
    csad: number;
    cssd: number;
    kmeans_regime: string | null;
  }>;
}

export interface MarketRow {
  date: string;
  n_stocks: number;
  market_return: number;
  csad: number;
  cssd: number;
}

export interface DispersionRow extends MarketRow {
  split: string | null;
  kmeans_cluster: number | null;
  kmeans_regime: string | null;
}

export interface SectorRow {
  date: string;
  sector: string;
  n_stocks: number;
  sector_return: number;
  sector_csad: number;
  sector_cssd: number;
}

export interface RollingHerdingRow {
  date: string;
  window_start_date: string;
  n_obs: number;
  gamma1: number;
  gamma2: number;
  gamma2_se: number;
  gamma2_pvalue: number;
  r_squared: number;
  herding_evidence: boolean;
}

export interface HerdingData {
  full_sample_regression: {
    specification: string;
    reference: string;
    cov_type: string;
    significance_level: number;
    n_observations: number;
    date_min: string;
    date_max: string;
    r_squared: number;
    adj_r_squared: number;
    coefficients: {
      alpha: { estimate: number; std_error: number; t_statistic: number; p_value: number };
      gamma1: { estimate: number; std_error: number; t_statistic: number; p_value: number };
      gamma2: { estimate: number; std_error: number; t_statistic: number; p_value: number };
    };
    herding_evidence: boolean;
    interpretation: string;
  };
  rolling_windows: RollingHerdingRow[];
}

export interface EventRow {
  date: string;
  csad: number;
  cssd: number;
  market_return: number;
  n_stocks: number;
  kmeans_regime: string | null;
  rolling_herding_evidence: boolean | null;
}

export interface RegimeRow {
  date: string;
  split: string;
  csad: number;
  cssd: number;
  abs_market_return: number;
  kmeans_cluster?: number;
  kmeans_regime?: string;
  gmm_cluster?: number;
  gmm_regime?: string;
}

export interface LiquidityMarketRow {
  date: string;
  n_stocks: number;
  total_dollar_volume: number;
  mean_dollar_volume: number;
  median_dollar_volume: number;
  dollar_volume_dispersion: number;
  rolling_20d_dollar_volume_mean: number | null;
  dollar_volume_20d_ratio: number | null;
  n_amihud_stocks: number;
  amihud_mean: number | null;
  amihud_median: number | null;
  amihud_p95: number | null;
  log_volume_std: number;
  log_volume_mad: number;
  intraday_range_mean: number;
  intraday_range_median: number;
}

export interface LiquiditySectorSummaryRow {
  sector: string;
  days: number;
  avg_stocks: number;
  avg_daily_total_dollar_volume: number;
  avg_median_dollar_volume: number;
  avg_median_amihud_illiq: number | null;
}

export interface LiquidityData {
  market_liquidity: LiquidityMarketRow[];
  sector_summary: LiquiditySectorSummaryRow[];
}

export interface GraphHistoryRow {
  date: string;
  window_start_date: string;
  window_days: number;
  n_nodes: number;
  n_edges: number;
  positive_edges: number;
  negative_edges: number;
  density: number;
  avg_signed_corr: number;
  avg_abs_corr: number;
  avg_degree: number;
  largest_component_pct: number;
  avg_clustering: number;
}

export interface GraphNode {
  symbol: string;
  company: string;
  sector: string;
  degree: number;
  abs_corr_sum: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  correlation: number;
  sign: 'positive' | 'negative';
}

export interface GraphSnapshot {
  date: string;
  window_start_date: string;
  window_days: number;
  subset_size: number;
  full_network_metrics: Omit<GraphHistoryRow, 'date' | 'window_start_date' | 'window_days'>;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphData {
  history: GraphHistoryRow[];
  selected_snapshot: GraphSnapshot | null;
  available_snapshot_dates: string[];
  methodology: {
    correlation_method?: string;
    rolling_window_days?: number;
    snapshot_step_days?: number;
    edge_threshold_abs_corr?: number;
    visualization_top_nodes?: number;
    eligibility_rule?: string;
    disclaimer?: string;
  };
}

export type RegimeName = 'Low Dispersion' | 'Moderate Dispersion' | 'High Dispersion';

export interface ShapGlobalItem {
  feature: string;
  definition: string;
  mean_abs_shap: number;
  low_dispersion_importance: number;
  moderate_dispersion_importance: number;
  high_dispersion_importance: number;
}

export interface ShapRegimeItem {
  feature: string;
  definition: string;
  mean_abs_shap: number;
}

export interface ShapFeatureContribution {
  feature: string;
  definition: string;
  value: number;
  shap_contributions: Record<RegimeName, number>;
}

export interface ShapIndividualExplanation {
  date: string;
  split: string;
  predicted_regime: RegimeName;
  probabilities: Record<RegimeName, number>;
  base_probabilities: Record<RegimeName, number>;
  features: ShapFeatureContribution[];
}

export interface ExplainabilityData {
  global_importance: ShapGlobalItem[];
  regime_importance: Record<RegimeName, ShapRegimeItem[]>;
  available_dates: string[];
  selected_date: string | null;
  explanation_available: boolean;
  selected_explanation: ShapIndividualExplanation | null;
  summary: {
    model_explained: string;
    shap_settings: {
      shap_version: string;
      explainer: string;
      nsamples: number;
      random_state: number;
    };
    sampling: {
      background_sample_size: number;
      explained_observations: number;
      explained_date_min: string;
      explained_date_max: string;
    };
    validation: {
      max_probability_sum_error: number;
      max_reconstruction_error: number;
      mean_reconstruction_error: number;
    };
    disclaimer: string;
  };
}

export interface AiStatusData {
  configured: boolean;
  provider: string;
  model: string;
  message: string;
}

export interface AiHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiToolUsed {
  tool: string;
  arguments: Record<string, unknown>;
  ok: boolean;
}

export interface AiChatResponseData {
  reply: string;
  tools_used: AiToolUsed[];
  citations: string[];
  disclaimer: string;
  request_status: 'ok' | 'tool_limit_reached';
}

export interface ModelsData {
  primary_model: string;
  comparison_model: string;
  evaluation: {
    split: {
      train_ratio: number;
      train_rows: number;
      train_date_min: string;
      train_date_max: string;
      test_rows: number;
      test_date_min: string;
      test_date_max: string;
    };
    kmeans: {
      label_mapping: Record<string, string>;
      train: ModelSplitEval;
      test: ModelSplitEval;
    };
    gmm: {
      label_mapping: Record<string, string>;
      train: ModelSplitEval;
      test: ModelSplitEval;
    };
  };
  metadata: {
    disclaimer: string;
    feature_columns: string[];
    feature_definitions: Record<string, string>;
    rolling_herding_summary: OverviewData['rolling_herding_summary'];
  };
}

export interface ModelSplitEval {
  n_observations: number;
  internal_metrics: {
    silhouette_score: number;
    calinski_harabasz_score: number;
    davies_bouldin_score: number;
  };
  cluster_profiles: Record<
    string,
    {
      cluster_id: number;
      count: number;
      share_pct: number;
      mean_csad: number;
      mean_cssd: number;
      mean_abs_market_return: number;
    }
  >;
}

/* ---------- Convenience Fetchers ---------- */

export const api = {
  health: () => apiGet<HealthData>('/health'),
  overview: () => apiGet<OverviewData>('/overview'),
  dashboard: () => apiGet<DashboardData>('/dashboard'),
  market: (startDate?: string, endDate?: string) =>
    apiGet<MarketRow[]>('/market', { start_date: startDate, end_date: endDate }),
  dispersion: (startDate?: string, endDate?: string) =>
    apiGet<DispersionRow[]>('/dispersion', { start_date: startDate, end_date: endDate }),
  sectors: (startDate?: string, endDate?: string, sector?: string) =>
    apiGet<SectorRow[]>('/sectors', {
      start_date: startDate,
      end_date: endDate,
      sector,
    }),
  herding: (startDate?: string, endDate?: string) =>
    apiGet<HerdingData>('/herding', { start_date: startDate, end_date: endDate }),
  events: (startDate?: string, endDate?: string, percentile?: number) =>
    apiGet<EventRow[]>('/events', {
      start_date: startDate,
      end_date: endDate,
      percentile,
    }),
  models: () => apiGet<ModelsData>('/models'),
  regimes: (startDate?: string, endDate?: string, model?: 'all' | 'kmeans' | 'gmm') =>
    apiGet<RegimeRow[]>('/regimes', {
      start_date: startDate,
      end_date: endDate,
      model,
    }),
  liquidity: (startDate?: string, endDate?: string, sector?: string) =>
    apiGet<LiquidityData>('/liquidity', {
      start_date: startDate,
      end_date: endDate,
      sector,
    }),
  graph: (startDate?: string, endDate?: string, date?: string) =>
    apiGet<GraphData>('/graph', {
      start_date: startDate,
      end_date: endDate,
      date,
    }),
  explainability: (date?: string) =>
    apiGet<ExplainabilityData>('/explainability', { date }),
  aiStatus: () => apiGet<AiStatusData>('/ai/status'),
  aiChat: (message: string, history: AiHistoryMessage[]) =>
    apiPost<AiChatResponseData>('/ai/chat', { message, history }),
};

/* ---------- Formatting Helpers ---------- */

export function formatPct(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return `${(val * 100).toFixed(digits)}%`;
}

export function formatNum(val: number | null | undefined, digits = 4): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return val.toFixed(digits);
}

export function regimeBadgeVariant(
  regime: string | null | undefined
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (!regime) return 'neutral';
  if (regime.includes('High')) return 'danger';
  if (regime.includes('Moderate')) return 'warning';
  if (regime.includes('Low')) return 'success';
  return 'neutral';
}
