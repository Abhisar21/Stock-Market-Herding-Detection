"""Configuration constants and paths for Module 1 data-processing pipeline."""

from pathlib import Path

# Project root is two levels up from backend/pipeline/config.py
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATASET_DIR = PROJECT_ROOT / "dataset"
BACKEND_DIR = PROJECT_ROOT / "backend"
PROCESSED_DIR = BACKEND_DIR / "processed"

STOCKS_CSV_PATH = DATASET_DIR / "sp500_stocks.csv"
COMPANIES_CSV_PATH = DATASET_DIR / "sp500_companies.csv"

REQUIRED_STOCK_COLUMNS = ("date", "open", "high", "low", "close", "volume", "symbol")
REQUIRED_COMPANY_COLUMNS = (
    "symbol",
    "company",
    "sector",
    "sub_industry",
    "headquarters",
    "date_added",
    "founded",
)

# Output artifact filenames
DAILY_STOCK_RETURNS_FILE = PROCESSED_DIR / "daily_stock_returns.csv"
DAILY_MARKET_METRICS_FILE = PROCESSED_DIR / "daily_market_metrics.csv"
SECTOR_DISPERSION_FILE = PROCESSED_DIR / "sector_dispersion.csv"
HERDING_REGRESSION_FILE = PROCESSED_DIR / "herding_regression.json"
PIPELINE_SUMMARY_FILE = PROCESSED_DIR / "pipeline_summary.json"
DAILY_LIQUIDITY_FILE = PROCESSED_DIR / "daily_liquidity.csv"
SECTOR_LIQUIDITY_FILE = PROCESSED_DIR / "sector_liquidity.csv"
LIQUIDITY_SUMMARY_FILE = PROCESSED_DIR / "liquidity_summary.json"
