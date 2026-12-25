"""Phase 2: Batch processing pipeline for Volume & Liquidity proxies."""

import json
from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd

from .config import (
    DAILY_LIQUIDITY_FILE,
    LIQUIDITY_SUMMARY_FILE,
    PROCESSED_DIR,
    SECTOR_LIQUIDITY_FILE,
)
from .loader import load_companies, load_stocks


def run_liquidity_pipeline(rolling_window: int = 20) -> dict[str, Any]:
    """Compute daily market and sector volume & liquidity proxies from raw CSVs.

    Formulas:
      - Dollar Volume Proxy: dollar_volume = close * volume
      - Amihud (2002) Illiquidity Proxy: |daily_return| / dollar_volume
        (computed strictly where volume > 0, dollar_volume > 0, and daily_return is finite)
      - Volume Dispersion: std and MAD of log(1 + volume)
      - Intraday Range Proxy: (high - low) / close (where close > 0)
    """
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    companies_df = load_companies()
    stocks_df, stock_quality = load_stocks()

    # Validate high/low integrity
    invalid_hl_rows = int(
        (
            stocks_df["high"].isna()
            | stocks_df["low"].isna()
            | ~np.isfinite(stocks_df["high"])
            | ~np.isfinite(stocks_df["low"])
            | (stocks_df["high"] < stocks_df["low"])
        ).sum()
    )
    negative_vol_rows = int((stocks_df["volume"] < 0).sum())
    zero_vol_rows = int((stocks_df["volume"] == 0).sum())

    df = stocks_df[
        ["date", "symbol", "open", "high", "low", "close", "volume"]
    ].copy()

    # Daily simple return per symbol in chronological order (matching Module 1)
    df["daily_return"] = df.groupby("symbol", sort=False)["close"].pct_change()
    initial_nan_returns = int(df["daily_return"].isna().sum())

    # A. Dollar Volume Proxy
    df["dollar_volume"] = df["close"] * df["volume"]

    # B. Amihud Illiquidity Proxy (exclude zero-volume and invalid returns)
    valid_amihud_mask = (
        df["daily_return"].notna()
        & np.isfinite(df["daily_return"])
        & (df["volume"] > 0)
        & (df["dollar_volume"] > 0)
        & np.isfinite(df["dollar_volume"])
    )
    df["amihud_illiq"] = np.where(
        valid_amihud_mask,
        df["daily_return"].abs() / df["dollar_volume"],
        np.nan,
    )
    excluded_from_amihud = int((~valid_amihud_mask).sum())

    # C. Log volume for cross-sectional dispersion
    df["log_volume"] = np.where(df["volume"] >= 0, np.log1p(df["volume"]), np.nan)

    # D. Intraday Range Proxy
    valid_range_mask = (
        (df["close"] > 0)
        & np.isfinite(df["close"])
        & (df["high"] >= df["low"])
        & np.isfinite(df["high"])
        & np.isfinite(df["low"])
    )
    df["intraday_range"] = np.where(
        valid_range_mask,
        (df["high"] - df["low"]) / df["close"],
        np.nan,
    )

    # Daily market-level aggregation
    def _mad(series: pd.Series) -> float:
        vals = series.dropna().to_numpy(dtype=np.float64)
        if len(vals) == 0:
            return float("nan")
        med = np.median(vals)
        return float(np.median(np.abs(vals - med)))

    def _p95(series: pd.Series) -> float:
        vals = series.dropna().to_numpy(dtype=np.float64)
        if len(vals) == 0:
            return float("nan")
        return float(np.percentile(vals, 95))

    daily_df = (
        df.groupby("date", as_index=False)
        .agg(
            n_stocks=("symbol", "count"),
            total_dollar_volume=("dollar_volume", "sum"),
            mean_dollar_volume=("dollar_volume", "mean"),
            median_dollar_volume=("dollar_volume", "median"),
            dollar_volume_dispersion=("dollar_volume", "std"),
            n_amihud_stocks=("amihud_illiq", "count"),
            amihud_mean=("amihud_illiq", "mean"),
            amihud_median=("amihud_illiq", "median"),
            amihud_p95=("amihud_illiq", _p95),
            log_volume_std=("log_volume", "std"),
            log_volume_mad=("log_volume", _mad),
            intraday_range_mean=("intraday_range", "mean"),
            intraday_range_median=("intraday_range", "median"),
        )
        .sort_values("date")
        .reset_index(drop=True)
    )

    # Causal 20-day rolling dollar volume mean and ratio
    daily_df["rolling_20d_dollar_volume_mean"] = (
        daily_df["total_dollar_volume"]
        .rolling(window=rolling_window, min_periods=rolling_window)
        .mean()
    )
    daily_df["dollar_volume_20d_ratio"] = np.where(
        daily_df["rolling_20d_dollar_volume_mean"] > 0,
        daily_df["total_dollar_volume"] / daily_df["rolling_20d_dollar_volume_mean"],
        np.nan,
    )

    # E. Sector-level liquidity aggregation
    company_symbols = set(companies_df["symbol"].unique())
    stock_symbols = set(df["symbol"].unique())
    unmatched_stock_symbols = sorted(stock_symbols - company_symbols)
    unmatched_company_symbols = sorted(company_symbols - stock_symbols)

    sector_merged = df.merge(
        companies_df[["symbol", "sector"]],
        on="symbol",
        how="inner",
    )
    sector_df = (
        sector_merged.groupby(["date", "sector"], as_index=False)
        .agg(
            n_stocks=("symbol", "count"),
            total_dollar_volume=("dollar_volume", "sum"),
            median_dollar_volume=("dollar_volume", "median"),
            n_amihud_stocks=("amihud_illiq", "count"),
            median_amihud_illiq=("amihud_illiq", "median"),
        )
        .sort_values(["date", "sector"])
        .reset_index(drop=True)
    )

    # Format dates & persist outputs
    daily_out = daily_df.copy()
    daily_out["date"] = daily_out["date"].dt.strftime("%Y-%m-%d")
    daily_out.to_csv(DAILY_LIQUIDITY_FILE, index=False)

    sector_out = sector_df.copy()
    sector_out["date"] = sector_out["date"].dt.strftime("%Y-%m-%d")
    sector_out.to_csv(SECTOR_LIQUIDITY_FILE, index=False)

    summary = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "source_quality": stock_quality,
        "exclusions_and_checks": {
            "negative_volume_rows": negative_vol_rows,
            "zero_volume_rows_excluded_from_amihud": zero_vol_rows,
            "initial_nan_return_rows_excluded_from_amihud": initial_nan_returns,
            "total_rows_excluded_from_amihud": excluded_from_amihud,
            "invalid_high_low_rows": invalid_hl_rows,
            "unmatched_stock_symbols_dropped_from_sector": unmatched_stock_symbols,
            "company_symbols_absent_from_stocks": unmatched_company_symbols,
            "rolling_warmup_days_with_nan_20d_ratio": int(
                daily_out["dollar_volume_20d_ratio"].isna().sum()
            ),
            "dates_with_zero_amihud_observations": int(
                (daily_out["n_amihud_stocks"] == 0).sum()
            ),
        },
        "outputs": {
            "daily_liquidity_rows": int(len(daily_out)),
            "sector_liquidity_rows": int(len(sector_out)),
            "date_min": str(daily_out["date"].min()),
            "date_max": str(daily_out["date"].max()),
        },
    }

    with open(LIQUIDITY_SUMMARY_FILE, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    return summary


if __name__ == "__main__":
    res = run_liquidity_pipeline()
    print("=== Liquidity Pipeline Complete ===")
    print(json.dumps(res, indent=2))
