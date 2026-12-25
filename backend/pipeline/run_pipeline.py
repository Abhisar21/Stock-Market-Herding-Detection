"""End-to-end runner for Module 1: Data Processing and Herding Detection Foundation."""

import json
from datetime import datetime, timezone

from .config import (
    DAILY_MARKET_METRICS_FILE,
    DAILY_STOCK_RETURNS_FILE,
    HERDING_REGRESSION_FILE,
    PIPELINE_SUMMARY_FILE,
    PROCESSED_DIR,
    SECTOR_DISPERSION_FILE,
)
from .herding_test import run_csad_herding_regression
from .loader import load_companies, load_stocks
from .metrics import (
    compute_daily_stock_returns,
    compute_market_dispersion_metrics,
    compute_sector_dispersion,
)


def run() -> dict:
    """Execute the full Module 1 pipeline and persist processed outputs."""
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load & validate raw datasets
    companies_df = load_companies()
    stocks_df, stock_quality = load_stocks()

    company_symbols = set(companies_df["symbol"].unique())
    stock_symbols = set(stocks_df["symbol"].unique())
    missing_from_stocks = sorted(company_symbols - stock_symbols)
    extra_in_stocks = sorted(stock_symbols - company_symbols)

    # 2. Compute daily stock returns
    returns_df = compute_daily_stock_returns(stocks_df)
    initial_nan_returns = int(returns_df["daily_return"].isna().sum())
    valid_returns_df = returns_df.dropna(subset=["daily_return"]).copy()

    # 3. Compute market return, CSAD, and CSSD
    market_df = compute_market_dispersion_metrics(valid_returns_df)

    # 4. Compute sector-level dispersion
    sector_df = compute_sector_dispersion(valid_returns_df, companies_df)

    # 5. Run Chang, Cheng & Khorana (2000) nonlinear CSAD regression
    regression_results = run_csad_herding_regression(market_df)

    # 6. Save processed outputs
    valid_returns_out = valid_returns_df.copy()
    valid_returns_out["date"] = valid_returns_out["date"].dt.strftime("%Y-%m-%d")
    valid_returns_out.to_csv(DAILY_STOCK_RETURNS_FILE, index=False)

    market_out = market_df.copy()
    market_out["date"] = market_out["date"].dt.strftime("%Y-%m-%d")
    market_out.to_csv(DAILY_MARKET_METRICS_FILE, index=False)

    sector_out = sector_df.copy()
    sector_out["date"] = sector_out["date"].dt.strftime("%Y-%m-%d")
    sector_out.to_csv(SECTOR_DISPERSION_FILE, index=False)

    with open(HERDING_REGRESSION_FILE, "w", encoding="utf-8") as f:
        json.dump(regression_results, f, indent=2)

    summary = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "source_quality": stock_quality,
        "company_metadata": {
            "total_company_symbols": int(len(company_symbols)),
            "matched_stock_symbols": int(len(company_symbols & stock_symbols)),
            "symbols_in_companies_missing_from_stocks": missing_from_stocks,
            "symbols_in_stocks_missing_from_companies": extra_in_stocks,
            "unique_sectors": int(companies_df["sector"].nunique()),
        },
        "processed_outputs": {
            "daily_stock_returns_rows": int(len(valid_returns_out)),
            "expected_initial_nan_returns_excluded": initial_nan_returns,
            "daily_market_metrics_rows": int(len(market_out)),
            "market_date_min": market_out["date"].min(),
            "market_date_max": market_out["date"].max(),
            "min_stocks_per_date": int(market_out["n_stocks"].min()),
            "max_stocks_per_date": int(market_out["n_stocks"].max()),
            "sector_dispersion_rows": int(len(sector_out)),
        },
    }

    with open(PIPELINE_SUMMARY_FILE, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    return {
        "summary": summary,
        "regression": regression_results,
    }


if __name__ == "__main__":
    result = run()
    print("=== Module 1 Pipeline Complete ===")
    print(json.dumps(result, indent=2))
