"""Calculations for daily stock returns, market return, CSAD, CSSD, and sector dispersion."""

import numpy as np
import pandas as pd


def compute_daily_stock_returns(stocks_df: pd.DataFrame) -> pd.DataFrame:
    """Compute daily simple returns per symbol using closing prices.

    Formula:
        r(i, t) = (close(i, t) / close(i, t-1)) - 1

    Note:
        The source dataset provides `close` (not adjusted close), so `close` is used.
        The first observation for each symbol has NaN return and is excluded from
        cross-sectional aggregations rather than imputed.
    """
    df = stocks_df[["date", "symbol", "close"]].copy()
    df["daily_return"] = df.groupby("symbol", sort=False)["close"].pct_change()

    # Guard against non-finite returns if any extreme numerical edge case occurs
    finite_mask = df["daily_return"].isna() | np.isfinite(df["daily_return"])
    df = df.loc[finite_mask].copy()
    return df


def compute_market_dispersion_metrics(returns_df: pd.DataFrame) -> pd.DataFrame:
    """Compute equal-weighted daily market return, CSAD, and CSSD.

    Formulas for each trading date t with N(t) valid stock returns:
        Rm(t)   = (1 / N(t)) * sum_i r(i, t)
        CSAD(t) = (1 / N(t)) * sum_i |r(i, t) - Rm(t)|
        CSSD(t) = sqrt( (1 / (N(t) - 1)) * sum_i (r(i, t) - Rm(t))^2 )  for N(t) > 1
    """
    valid = returns_df.dropna(subset=["daily_return"]).copy()

    # First pass: compute N(t) and equal-weighted market return Rm(t)
    daily_stats = (
        valid.groupby("date", as_index=False)["daily_return"]
        .agg(n_stocks="count", market_return="mean")
    )

    merged = valid.merge(daily_stats[["date", "market_return"]], on="date", how="left")
    merged["abs_dev"] = (merged["daily_return"] - merged["market_return"]).abs()
    merged["sq_dev"] = (merged["daily_return"] - merged["market_return"]) ** 2

    agg = (
        merged.groupby("date", as_index=False)
        .agg(
            n_stocks=("daily_return", "count"),
            market_return=("market_return", "first"),
            abs_dev_sum=("abs_dev", "sum"),
            sq_dev_sum=("sq_dev", "sum"),
        )
        .sort_values("date")
        .reset_index(drop=True)
    )

    agg["csad"] = agg["abs_dev_sum"] / agg["n_stocks"]
    # Sample standard deviation requires N(t) > 1
    agg["cssd"] = np.where(
        agg["n_stocks"] > 1,
        np.sqrt(agg["sq_dev_sum"] / (agg["n_stocks"] - 1)),
        np.nan,
    )

    return agg[["date", "n_stocks", "market_return", "csad", "cssd"]]


def compute_sector_dispersion(
    returns_df: pd.DataFrame, companies_df: pd.DataFrame
) -> pd.DataFrame:
    """Compute daily sector-level equal-weighted return, CSAD, and CSSD."""
    valid = returns_df.dropna(subset=["daily_return"]).merge(
        companies_df[["symbol", "sector"]],
        on="symbol",
        how="inner",
    )

    sector_mean = (
        valid.groupby(["date", "sector"], as_index=False)["daily_return"]
        .agg(n_stocks="count", sector_return="mean")
    )

    merged = valid.merge(
        sector_mean[["date", "sector", "sector_return"]],
        on=["date", "sector"],
        how="left",
    )
    merged["abs_dev"] = (merged["daily_return"] - merged["sector_return"]).abs()
    merged["sq_dev"] = (merged["daily_return"] - merged["sector_return"]) ** 2

    agg = (
        merged.groupby(["date", "sector"], as_index=False)
        .agg(
            n_stocks=("daily_return", "count"),
            sector_return=("sector_return", "first"),
            abs_dev_sum=("abs_dev", "sum"),
            sq_dev_sum=("sq_dev", "sum"),
        )
        .sort_values(["date", "sector"])
        .reset_index(drop=True)
    )

    agg["sector_csad"] = agg["abs_dev_sum"] / agg["n_stocks"]
    agg["sector_cssd"] = np.where(
        agg["n_stocks"] > 1,
        np.sqrt(agg["sq_dev_sum"] / (agg["n_stocks"] - 1)),
        np.nan,
    )

    return agg[["date", "sector", "n_stocks", "sector_return", "sector_csad", "sector_cssd"]]
