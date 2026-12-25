"""Chang, Cheng, and Khorana (2000) nonlinear CSAD herding regression."""

from typing import Any

import numpy as np
import pandas as pd
import statsmodels.api as sm


def run_csad_herding_regression(
    market_df: pd.DataFrame,
    alpha_level: float = 0.05,
    cov_type: str = "HC3",
) -> dict[str, Any]:
    """Estimate the Chang, Cheng & Khorana (2000) CSAD herding regression:

        CSAD(t) = alpha + gamma1 * |Rm(t)| + gamma2 * Rm(t)^2 + error(t)

    A statistically significant negative gamma2 (gamma2 < 0 and p < alpha_level)
    is evidence consistent with market-wide herding.
    """
    reg_df = market_df[["date", "market_return", "csad"]].dropna().copy()
    reg_df = reg_df[
        np.isfinite(reg_df["market_return"]) & np.isfinite(reg_df["csad"])
    ].sort_values("date")

    if len(reg_df) < 10:
        raise ValueError(
            f"Insufficient observations ({len(reg_df)}) to fit CSAD regression."
        )

    abs_rm = reg_df["market_return"].abs()
    sq_rm = reg_df["market_return"] ** 2

    X = pd.DataFrame(
        {
            "const": 1.0,
            "abs_rm": abs_rm,
            "rm_sq": sq_rm,
        },
        index=reg_df.index,
    )
    y = reg_df["csad"]

    model = sm.OLS(y, X).fit(cov_type=cov_type)
    conf_int = model.conf_int(alpha=alpha_level)

    def _term_stats(param_name: str) -> dict[str, float]:
        return {
            "estimate": float(model.params[param_name]),
            "std_error": float(model.bse[param_name]),
            "t_statistic": float(model.tvalues[param_name]),
            "p_value": float(model.pvalues[param_name]),
            "ci_95_lower": float(conf_int.loc[param_name, 0]),
            "ci_95_upper": float(conf_int.loc[param_name, 1]),
        }

    gamma2_stats = _term_stats("rm_sq")
    is_negative = gamma2_stats["estimate"] < 0
    is_significant = gamma2_stats["p_value"] < alpha_level
    herding_evidence = bool(is_negative and is_significant)

    if herding_evidence:
        interpretation = (
            f"gamma2 is negative ({gamma2_stats['estimate']:.6f}) and statistically "
            f"significant (p = {gamma2_stats['p_value']:.4e} < {alpha_level}, {cov_type} SE), "
            "providing statistical evidence consistent with market-wide herding under the CSAD model."
        )
    elif is_negative:
        interpretation = (
            f"gamma2 is negative ({gamma2_stats['estimate']:.6f}) but NOT statistically "
            f"significant (p = {gamma2_stats['p_value']:.4f} >= {alpha_level}, {cov_type} SE); "
            "therefore, there is no statistically significant evidence of herding."
        )
    else:
        interpretation = (
            f"gamma2 is non-negative ({gamma2_stats['estimate']:.6f}, "
            f"p = {gamma2_stats['p_value']:.4e}, {cov_type} SE); "
            "therefore, there is no statistical evidence of herding under the CSAD model."
        )

    return {
        "specification": "CSAD(t) = alpha + gamma1 * |Rm(t)| + gamma2 * Rm(t)^2 + error(t)",
        "reference": "Chang, Cheng, and Khorana (2000)",
        "cov_type": cov_type,
        "significance_level": alpha_level,
        "n_observations": int(model.nobs),
        "date_min": reg_df["date"].min().strftime("%Y-%m-%d"),
        "date_max": reg_df["date"].max().strftime("%Y-%m-%d"),
        "r_squared": float(model.rsquared),
        "adj_r_squared": float(model.rsquared_adj),
        "f_statistic": float(model.fvalue) if model.fvalue is not None else None,
        "f_pvalue": float(model.f_pvalue) if model.f_pvalue is not None else None,
        "coefficients": {
            "alpha": _term_stats("const"),
            "gamma1": _term_stats("abs_rm"),
            "gamma2": gamma2_stats,
        },
        "gamma2_is_negative": is_negative,
        "gamma2_is_statistically_significant": is_significant,
        "herding_evidence": herding_evidence,
        "interpretation": interpretation,
    }
