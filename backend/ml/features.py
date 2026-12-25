"""Chronological feature engineering for market dispersion regime detection."""

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from .config import (
    DAILY_MARKET_METRICS_FILE,
    FEATURE_COLUMNS,
    ROLLING_FEATURE_WINDOW,
    SECTOR_DISPERSION_FILE,
)


def build_feature_dataset(
    market_path: Path = DAILY_MARKET_METRICS_FILE,
    sector_path: Path = SECTOR_DISPERSION_FILE,
    rolling_window: int = ROLLING_FEATURE_WINDOW,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Build strictly causal daily market & sector dispersion features.

    All rolling features use only current and past observations (no lookahead).
    Initial warmup rows where rolling windows are incomplete are dropped rather
    than imputed or backfilled.
    """
    if not market_path.exists():
        raise FileNotFoundError(f"Module 1 market metrics not found: {market_path}")
    if not sector_path.exists():
        raise FileNotFoundError(f"Module 1 sector dispersion not found: {sector_path}")

    market_df = pd.read_csv(market_path)
    market_df["date"] = pd.to_datetime(market_df["date"])
    market_df = market_df.sort_values("date").reset_index(drop=True)

    sector_df = pd.read_csv(sector_path)
    sector_df["date"] = pd.to_datetime(sector_df["date"])
    sector_df = sector_df.sort_values(["date", "sector"]).reset_index(drop=True)

    # Sector-level cross-sectional summaries per date (same-day, no lookahead)
    sector_summary = (
        sector_df.groupby("date", as_index=False)
        .agg(
            sector_csad_mean=("sector_csad", "mean"),
            sector_csad_std=("sector_csad", "std"),
            sector_csad_max=("sector_csad", "max"),
            sector_cssd_mean=("sector_cssd", "mean"),
        )
        .sort_values("date")
        .reset_index(drop=True)
    )

    df = market_df.merge(sector_summary, on="date", how="inner")
    df = df.sort_values("date").reset_index(drop=True)
    raw_rows = len(df)

    # Market-level instantaneous and causal rolling features
    df["abs_market_return"] = df["market_return"].abs()
    df["sq_market_return"] = df["market_return"] ** 2
    df["rolling_vol_20d"] = (
        df["market_return"].rolling(window=rolling_window, min_periods=rolling_window).std(ddof=1)
    )
    df["rolling_csad_20d"] = (
        df["csad"].rolling(window=rolling_window, min_periods=rolling_window).mean()
    )
    df["rolling_cssd_20d"] = (
        df["cssd"].rolling(window=rolling_window, min_periods=rolling_window).mean()
    )

    # Drop warmup rows and verify no NaN or infinite values remain
    valid_mask = df[FEATURE_COLUMNS].notna().all(axis=1) & np.isfinite(df[FEATURE_COLUMNS]).all(axis=1)
    clean_df = df.loc[valid_mask].copy().reset_index(drop=True)
    dropped_warmup_rows = int(raw_rows - len(clean_df))

    feature_stats = {
        "raw_merged_rows": int(raw_rows),
        "dropped_warmup_or_invalid_rows": dropped_warmup_rows,
        "valid_feature_rows": int(len(clean_df)),
        "feature_date_min": clean_df["date"].min().strftime("%Y-%m-%d"),
        "feature_date_max": clean_df["date"].max().strftime("%Y-%m-%d"),
        "rolling_window": rolling_window,
    }
    return clean_df, feature_stats
