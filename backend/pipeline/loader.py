"""Dataset loading, schema validation, and cleaning utilities."""

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from .config import (
    COMPANIES_CSV_PATH,
    REQUIRED_COMPANY_COLUMNS,
    REQUIRED_STOCK_COLUMNS,
    STOCKS_CSV_PATH,
)


def _validate_columns(df: pd.DataFrame, required: tuple[str, ...], name: str) -> None:
    """Validate that all required columns exist in the DataFrame."""
    missing = [col for col in required if col not in df.columns]
    if missing:
        raise ValueError(f"{name} is missing required columns: {missing}")


def load_companies(path: Path = COMPANIES_CSV_PATH) -> pd.DataFrame:
    """Load and validate the S&P 500 companies metadata CSV."""
    if not path.exists():
        raise FileNotFoundError(f"Companies CSV not found at {path}")

    df = pd.read_csv(path)
    df.columns = df.columns.str.strip().str.lower()
    _validate_columns(df, REQUIRED_COMPANY_COLUMNS, "sp500_companies.csv")

    df["symbol"] = df["symbol"].astype(str).str.strip()
    df["sector"] = df["sector"].astype(str).str.strip()
    df = df.drop_duplicates(subset=["symbol"]).reset_index(drop=True)
    return df


def load_stocks(path: Path = STOCKS_CSV_PATH) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Load, validate, clean, and sort the S&P 500 daily stock prices CSV.

    Returns:
        Tuple of (cleaned DataFrame sorted by ['symbol', 'date'], quality stats dict).
    """
    if not path.exists():
        raise FileNotFoundError(f"Stocks CSV not found at {path}")

    df = pd.read_csv(
        path,
        dtype={
            "open": "float64",
            "high": "float64",
            "low": "float64",
            "close": "float64",
            "volume": "float64",
            "symbol": "string",
        },
    )
    df.columns = df.columns.str.strip().str.lower()
    _validate_columns(df, REQUIRED_STOCK_COLUMNS, "sp500_stocks.csv")

    raw_rows = len(df)
    df["symbol"] = df["symbol"].astype(str).str.strip()
    df["date"] = pd.to_datetime(df["date"], errors="coerce")

    invalid_date_rows = int(df["date"].isna().sum())
    invalid_symbol_rows = int((df["symbol"].isna() | (df["symbol"] == "") | (df["symbol"] == "nan")).sum())
    invalid_close_rows = int((df["close"].isna() | ~np.isfinite(df["close"]) | (df["close"] <= 0)).sum())
    zero_volume_rows = int((df["volume"] == 0).sum())

    # Drop only rows that cannot produce valid price/date/symbol observations
    valid_mask = (
        df["date"].notna()
        & df["symbol"].notna()
        & (df["symbol"] != "")
        & (df["symbol"] != "nan")
        & df["close"].notna()
        & np.isfinite(df["close"])
        & (df["close"] > 0)
    )
    df = df.loc[valid_mask].copy()

    # Check and deduplicate (symbol, date) if any duplicates exist
    duplicate_symbol_date_rows = int(df.duplicated(subset=["symbol", "date"]).sum())
    if duplicate_symbol_date_rows > 0:
        df = df.drop_duplicates(subset=["symbol", "date"], keep="last")

    df = df.sort_values(["symbol", "date"]).reset_index(drop=True)

    quality_stats = {
        "raw_rows": raw_rows,
        "valid_rows_after_cleaning": int(len(df)),
        "dropped_invalid_date_rows": invalid_date_rows,
        "dropped_invalid_symbol_rows": invalid_symbol_rows,
        "dropped_invalid_close_rows": invalid_close_rows,
        "deduplicated_symbol_date_rows": duplicate_symbol_date_rows,
        "zero_volume_rows_retained": zero_volume_rows,
        "unique_symbols": int(df["symbol"].nunique()),
        "unique_dates": int(df["date"].nunique()),
        "date_min": df["date"].min().strftime("%Y-%m-%d"),
        "date_max": df["date"].max().strftime("%Y-%m-%d"),
    }
    return df, quality_stats
