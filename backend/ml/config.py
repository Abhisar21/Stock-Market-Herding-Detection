"""Configuration constants and paths for Module 2 ML and rolling herding pipeline."""

from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROCESSED_DIR = BACKEND_DIR / "processed"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"

# Module 1 inputs (read-only)
DAILY_MARKET_METRICS_FILE = PROCESSED_DIR / "daily_market_metrics.csv"
SECTOR_DISPERSION_FILE = PROCESSED_DIR / "sector_dispersion.csv"

# Feature engineering parameters
ROLLING_FEATURE_WINDOW = 20
TRAIN_SPLIT_RATIO = 0.80
RANDOM_STATE = 42
N_CLUSTERS = 3

# Rolling herding regression parameters
ROLLING_HERDING_WINDOW = 252
HERDING_ALPHA_LEVEL = 0.05

# Module 2 output artifacts
FEATURES_FILE = ARTIFACTS_DIR / "features.csv"
REGIME_PREDICTIONS_FILE = ARTIFACTS_DIR / "regime_predictions.csv"
MODEL_EVALUATION_FILE = ARTIFACTS_DIR / "model_evaluation.json"
ROLLING_HERDING_FILE = ARTIFACTS_DIR / "rolling_herding.csv"
KMEANS_MODEL_FILE = ARTIFACTS_DIR / "kmeans_model.joblib"
GMM_MODEL_FILE = ARTIFACTS_DIR / "gmm_model.joblib"
SCALER_FILE = ARTIFACTS_DIR / "feature_scaler.joblib"
MODEL_METADATA_FILE = ARTIFACTS_DIR / "model_metadata.json"

# Phase 3: Graph analytics parameters and artifacts
DAILY_STOCK_RETURNS_FILE = PROCESSED_DIR / "daily_stock_returns.csv"
COMPANIES_CSV_PATH = BACKEND_DIR.parent / "dataset" / "sp500_companies.csv"
GRAPH_WINDOW = 60
GRAPH_STEP = 5
GRAPH_CORR_THRESHOLD = 0.50
GRAPH_TOP_NODES = 25
GRAPH_METRICS_FILE = ARTIFACTS_DIR / "graph_metrics.csv"
GRAPH_SNAPSHOTS_FILE = ARTIFACTS_DIR / "graph_snapshots.json"
GRAPH_SUMMARY_FILE = ARTIFACTS_DIR / "graph_summary.json"

# Phase 4: SHAP Explainability parameters and artifacts
SHAP_BACKGROUND_PER_REGIME = 30
SHAP_EXPLAIN_PER_REGIME = 40
SHAP_NSAMPLES = 2048
SHAP_GLOBAL_IMPORTANCE_FILE = ARTIFACTS_DIR / "shap_global_importance.json"
SHAP_EXPLANATIONS_FILE = ARTIFACTS_DIR / "shap_explanations.json"
SHAP_SUMMARY_FILE = ARTIFACTS_DIR / "shap_summary.json"

FEATURE_COLUMNS = [
    "csad",
    "cssd",
    "abs_market_return",
    "sq_market_return",
    "rolling_vol_20d",
    "rolling_csad_20d",
    "rolling_cssd_20d",
    "sector_csad_mean",
    "sector_csad_std",
    "sector_csad_max",
    "sector_cssd_mean",
]

FEATURE_DEFINITIONS = {
    "csad": "Daily Cross-Sectional Absolute Deviation across available S&P 500 stocks.",
    "cssd": "Daily Cross-Sectional Standard Deviation across available S&P 500 stocks.",
    "abs_market_return": "Absolute value of the equal-weighted daily market return |Rm(t)|.",
    "sq_market_return": "Squared equal-weighted daily market return Rm(t)^2.",
    "rolling_vol_20d": "Causal 20-trading-day rolling sample standard deviation of Rm(t) (min_periods=20).",
    "rolling_csad_20d": "Causal 20-trading-day rolling mean of CSAD(t) (min_periods=20).",
    "rolling_cssd_20d": "Causal 20-trading-day rolling mean of CSSD(t) (min_periods=20).",
    "sector_csad_mean": "Equal-weighted mean of daily sector CSAD across the 11 GICS sectors on date t.",
    "sector_csad_std": "Cross-sector sample standard deviation of daily sector CSAD on date t.",
    "sector_csad_max": "Maximum daily sector CSAD observed across the 11 GICS sectors on date t.",
    "sector_cssd_mean": "Equal-weighted mean of daily sector CSSD across the 11 GICS sectors on date t.",
}
