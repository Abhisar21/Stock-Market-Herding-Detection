"""Rolling-window Chang, Cheng & Khorana (2000) CSAD herding analysis."""

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import statsmodels.api as sm

from .config import (
    DAILY_MARKET_METRICS_FILE,
    HERDING_ALPHA_LEVEL,
    ROLLING_HERDING_WINDOW,
)


def compute_rolling_herding(
    market_path: Path = DAILY_MARKET_METRICS_FILE,
    window: int = ROLLING_HERDING_WINDOW,
    alpha_level: float = HERDING_ALPHA_LEVEL,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Run rolling-window CSAD regressions with Newey-West HAC standard errors.

    Lag selection follows the Stock-Watson plug-in rule:
        maxlags = floor(4 * (window / 100)^(2/9))
    For window = 252 trading days, maxlags = 4.
    """
    df = pd.read_csv(market_path)
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").reset_index(drop=True)

    maxlags = int(4 * (window / 100.0) ** (2.0 / 9.0))
    dates = df["date"].dt.strftime("%Y-%m-%d").to_numpy()
    rm = df["market_return"].to_numpy(dtype=np.float64)
    abs_rm = np.abs(rm)
    sq_rm = rm ** 2
    csad = df["csad"].to_numpy(dtype=np.float64)

    records = []
    for end_idx in range(window - 1, len(df)):
        start_idx = end_idx - window + 1
        X = np.column_stack(
            [
                np.ones(window, dtype=np.float64),
                abs_rm[start_idx : end_idx + 1],
                sq_rm[start_idx : end_idx + 1],
            ]
        )
        y = csad[start_idx : end_idx + 1]

        fit = sm.OLS(y, X).fit(cov_type="HAC", cov_kwds={"maxlags": maxlags})
        gamma1 = float(fit.params[1])
        gamma2 = float(fit.params[2])
        gamma2_se = float(fit.bse[2])
        gamma2_pvalue = float(fit.pvalues[2])
        r_squared = float(fit.rsquared)
        herding_evidence = bool((gamma2 < 0.0) and (gamma2_pvalue < alpha_level))

        records.append(
            {
                "date": dates[end_idx],
                "window_start_date": dates[start_idx],
                "n_obs": window,
                "gamma1": gamma1,
                "gamma2": gamma2,
                "gamma2_se": gamma2_se,
                "gamma2_pvalue": gamma2_pvalue,
                "r_squared": r_squared,
                "herding_evidence": herding_evidence,
            }
        )

    rolling_df = pd.DataFrame(records)
    summary = {
        "window_days": window,
        "cov_type": "HAC",
        "hac_maxlags": maxlags,
        "lag_selection_rule": "Stock-Watson plug-in rule: floor(4 * (T / 100)^(2/9))",
        "significance_level": alpha_level,
        "total_windows": int(len(rolling_df)),
        "windows_with_negative_gamma2": int((rolling_df["gamma2"] < 0).sum()),
        "windows_with_herding_evidence": int(rolling_df["herding_evidence"].sum()),
        "herding_evidence_pct": float(rolling_df["herding_evidence"].mean() * 100.0),
        "date_min": rolling_df["date"].min(),
        "date_max": rolling_df["date"].max(),
    }
    return rolling_df, summary
