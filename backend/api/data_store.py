"""In-memory data loader and query helpers for Module 1 and Module 2 outputs."""

import json
from datetime import datetime
from typing import Any

import pandas as pd

from .config import (
    DAILY_LIQUIDITY_FILE,
    DAILY_MARKET_METRICS_FILE,
    FEATURES_FILE,
    GRAPH_METRICS_FILE,
    GRAPH_SNAPSHOTS_FILE,
    GRAPH_SUMMARY_FILE,
    HERDING_REGRESSION_FILE,
    MODEL_EVALUATION_FILE,
    MODEL_METADATA_FILE,
    PIPELINE_SUMMARY_FILE,
    REGIME_PREDICTIONS_FILE,
    ROLLING_HERDING_FILE,
    SECTOR_DISPERSION_FILE,
    SECTOR_LIQUIDITY_FILE,
    SHAP_EXPLANATIONS_FILE,
    SHAP_GLOBAL_IMPORTANCE_FILE,
    SHAP_SUMMARY_FILE,
)


def validate_date_str(date_str: str | None, param_name: str) -> str | None:
    """Validate YYYY-MM-DD date string strictly."""
    if date_str is None or date_str.strip() == "":
        return None
    cleaned = date_str.strip()
    try:
        datetime.strptime(cleaned, "%Y-%m-%d")
    except ValueError as exc:
        raise ValueError(f"Invalid '{param_name}' format '{cleaned}'. Expected YYYY-MM-DD.") from exc
    return cleaned


def validate_date_range(start_date: str | None, end_date: str | None) -> tuple[str | None, str | None]:
    """Validate start_date and end_date and ensure start_date <= end_date."""
    start = validate_date_str(start_date, "start_date")
    end = validate_date_str(end_date, "end_date")
    if start is not None and end is not None and start > end:
        raise ValueError(f"Invalid date range: start_date ({start}) is after end_date ({end}).")
    return start, end


def filter_by_date(
    df: pd.DataFrame,
    start_date: str | None = None,
    end_date: str | None = None,
) -> pd.DataFrame:
    """Return rows within [start_date, end_date] in chronological order."""
    mask = pd.Series(True, index=df.index)
    if start_date is not None:
        mask &= df["date"] >= start_date
    if end_date is not None:
        mask &= df["date"] <= end_date
    return df.loc[mask]


class DataStore:
    """Loads precomputed Module 1 & Module 2 artifacts once at application startup."""

    def __init__(self) -> None:
        self.required_sources = {
            "daily_market_metrics": DAILY_MARKET_METRICS_FILE,
            "sector_dispersion": SECTOR_DISPERSION_FILE,
            "herding_regression": HERDING_REGRESSION_FILE,
            "pipeline_summary": PIPELINE_SUMMARY_FILE,
            "features": FEATURES_FILE,
            "regime_predictions": REGIME_PREDICTIONS_FILE,
            "model_evaluation": MODEL_EVALUATION_FILE,
            "rolling_herding": ROLLING_HERDING_FILE,
            "model_metadata": MODEL_METADATA_FILE,
            "daily_liquidity": DAILY_LIQUIDITY_FILE,
            "sector_liquidity": SECTOR_LIQUIDITY_FILE,
            "graph_metrics": GRAPH_METRICS_FILE,
            "graph_snapshots": GRAPH_SNAPSHOTS_FILE,
            "graph_summary": GRAPH_SUMMARY_FILE,
            "shap_global_importance": SHAP_GLOBAL_IMPORTANCE_FILE,
            "shap_explanations": SHAP_EXPLANATIONS_FILE,
            "shap_summary": SHAP_SUMMARY_FILE,
        }

        missing = [name for name, path in self.required_sources.items() if not path.exists()]
        if missing:
            raise FileNotFoundError(f"Missing required precomputed data sources: {missing}")

        # Load CSVs once in chronological order
        self.market_df = (
            pd.read_csv(DAILY_MARKET_METRICS_FILE)
            .sort_values("date")
            .reset_index(drop=True)
        )
        self.sector_df = (
            pd.read_csv(SECTOR_DISPERSION_FILE)
            .sort_values(["date", "sector"])
            .reset_index(drop=True)
        )
        self.features_df = (
            pd.read_csv(FEATURES_FILE)
            .sort_values("date")
            .reset_index(drop=True)
        )
        self.regimes_df = (
            pd.read_csv(REGIME_PREDICTIONS_FILE)
            .sort_values("date")
            .reset_index(drop=True)
        )
        self.rolling_herding_df = (
            pd.read_csv(ROLLING_HERDING_FILE)
            .sort_values("date")
            .reset_index(drop=True)
        )
        self.liquidity_df = (
            pd.read_csv(DAILY_LIQUIDITY_FILE)
            .sort_values("date")
            .reset_index(drop=True)
        )
        self.sector_liquidity_df = (
            pd.read_csv(SECTOR_LIQUIDITY_FILE)
            .sort_values(["date", "sector"])
            .reset_index(drop=True)
        )
        self.graph_metrics_df = (
            pd.read_csv(GRAPH_METRICS_FILE)
            .sort_values("date")
            .reset_index(drop=True)
        )

        # Pre-join market metrics with K-Means/GMM regime predictions for dispersion endpoint
        self.dispersion_df = (
            self.market_df.merge(
                self.regimes_df[
                    ["date", "split", "kmeans_cluster", "kmeans_regime", "gmm_cluster", "gmm_regime"]
                ],
                on="date",
                how="left",
            )
            .sort_values("date")
            .reset_index(drop=True)
        )

        # Load JSON metadata/results
        with open(HERDING_REGRESSION_FILE, "r", encoding="utf-8") as f:
            self.herding_regression: dict[str, Any] = json.load(f)
        with open(PIPELINE_SUMMARY_FILE, "r", encoding="utf-8") as f:
            self.pipeline_summary: dict[str, Any] = json.load(f)
        with open(MODEL_EVALUATION_FILE, "r", encoding="utf-8") as f:
            self.model_evaluation: dict[str, Any] = json.load(f)
        with open(MODEL_METADATA_FILE, "r", encoding="utf-8") as f:
            self.model_metadata: dict[str, Any] = json.load(f)
        with open(GRAPH_SNAPSHOTS_FILE, "r", encoding="utf-8") as f:
            self.graph_snapshots: dict[str, Any] = json.load(f)
        with open(GRAPH_SUMMARY_FILE, "r", encoding="utf-8") as f:
            self.graph_summary: dict[str, Any] = json.load(f)
        with open(SHAP_GLOBAL_IMPORTANCE_FILE, "r", encoding="utf-8") as f:
            self.shap_global_importance: dict[str, Any] = json.load(f)
        with open(SHAP_EXPLANATIONS_FILE, "r", encoding="utf-8") as f:
            self.shap_explanations: dict[str, Any] = json.load(f)
        with open(SHAP_SUMMARY_FILE, "r", encoding="utf-8") as f:
            self.shap_summary: dict[str, Any] = json.load(f)

        self.available_sectors: list[str] = sorted(self.sector_df["sector"].unique().tolist())

    def availability_status(self) -> dict[str, Any]:
        """Return dataset availability and row counts without exposing filesystem paths."""
        return {
            "all_sources_loaded": True,
            "datasets": {
                "daily_market_metrics_rows": int(len(self.market_df)),
                "sector_dispersion_rows": int(len(self.sector_df)),
                "features_rows": int(len(self.features_df)),
                "regime_predictions_rows": int(len(self.regimes_df)),
                "rolling_herding_rows": int(len(self.rolling_herding_df)),
                "daily_liquidity_rows": int(len(self.liquidity_df)),
                "sector_liquidity_rows": int(len(self.sector_liquidity_df)),
                "graph_snapshots_rows": int(len(self.graph_metrics_df)),
                "explained_shap_observations": int(len(self.shap_explanations.get("available_dates", []))),
            },
            "date_coverage": {
                "market_min": str(self.market_df["date"].min()),
                "market_max": str(self.market_df["date"].max()),
                "regimes_min": str(self.regimes_df["date"].min()),
                "regimes_max": str(self.regimes_df["date"].max()),
                "rolling_herding_min": str(self.rolling_herding_df["date"].min()),
                "rolling_herding_max": str(self.rolling_herding_df["date"].max()),
            },
        }
