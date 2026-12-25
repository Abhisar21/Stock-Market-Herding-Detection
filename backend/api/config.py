"""Configuration for the Module 3 Flask API."""

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROCESSED_DIR = BACKEND_DIR / "processed"
ARTIFACTS_DIR = BACKEND_DIR / "artifacts"

# Module 1 data sources (read-only)
DAILY_MARKET_METRICS_FILE = PROCESSED_DIR / "daily_market_metrics.csv"
SECTOR_DISPERSION_FILE = PROCESSED_DIR / "sector_dispersion.csv"
HERDING_REGRESSION_FILE = PROCESSED_DIR / "herding_regression.json"
PIPELINE_SUMMARY_FILE = PROCESSED_DIR / "pipeline_summary.json"
DAILY_LIQUIDITY_FILE = PROCESSED_DIR / "daily_liquidity.csv"
SECTOR_LIQUIDITY_FILE = PROCESSED_DIR / "sector_liquidity.csv"

# Module 2 data sources (read-only)
FEATURES_FILE = ARTIFACTS_DIR / "features.csv"
REGIME_PREDICTIONS_FILE = ARTIFACTS_DIR / "regime_predictions.csv"
MODEL_EVALUATION_FILE = ARTIFACTS_DIR / "model_evaluation.json"
ROLLING_HERDING_FILE = ARTIFACTS_DIR / "rolling_herding.csv"
MODEL_METADATA_FILE = ARTIFACTS_DIR / "model_metadata.json"
GRAPH_METRICS_FILE = ARTIFACTS_DIR / "graph_metrics.csv"
GRAPH_SNAPSHOTS_FILE = ARTIFACTS_DIR / "graph_snapshots.json"
GRAPH_SUMMARY_FILE = ARTIFACTS_DIR / "graph_summary.json"
SHAP_GLOBAL_IMPORTANCE_FILE = ARTIFACTS_DIR / "shap_global_importance.json"
SHAP_EXPLANATIONS_FILE = ARTIFACTS_DIR / "shap_explanations.json"
SHAP_SUMMARY_FILE = ARTIFACTS_DIR / "shap_summary.json"

# Server defaults
API_HOST = os.environ.get("API_HOST", "127.0.0.1")
API_PORT = int(os.environ.get("API_PORT", "5001"))

# Historical high-dispersion event threshold (percentile of daily CSAD)
DEFAULT_EVENT_PERCENTILE = 95.0
