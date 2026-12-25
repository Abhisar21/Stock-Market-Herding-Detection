"""Controlled, read-only tool registry backed directly by DataStore."""

from typing import Any, Callable

from backend.api.data_store import DataStore, filter_by_date, validate_date_range, validate_date_str
from backend.api.responses import round_safe

MAX_SAMPLE_ROWS = 20


def _validate_sector(store: DataStore, sector: str | None) -> str | None:
    if sector is None or str(sector).strip() == "":
        return None
    cleaned = str(sector).strip()
    lookup = {s.lower(): s for s in store.available_sectors}
    matched = lookup.get(cleaned.lower())
    if matched is None:
        raise ValueError(
            f"Unknown sector '{cleaned}'. Available sectors: {store.available_sectors}"
        )
    return matched


def tool_get_market_overview(store: DataStore, _args: dict[str, Any]) -> dict[str, Any]:
    summary = store.pipeline_summary
    reg = store.herding_regression
    eval_data = store.model_evaluation
    rolling_meta = store.model_metadata.get("rolling_herding_summary", {})
    return {
        "source": "pipeline_summary + herding_regression + model_evaluation",
        "dataset": {
            "unique_stocks": summary["source_quality"]["unique_symbols"],
            "unique_sectors": summary["company_metadata"]["unique_sectors"],
            "available_sectors": store.available_sectors,
            "date_min": summary["processed_outputs"]["market_date_min"],
            "date_max": summary["processed_outputs"]["market_date_max"],
            "total_trading_days": summary["processed_outputs"]["daily_market_metrics_rows"],
            "price_basis": "raw close (no adj_close)",
            "market_return_proxy": "equal-weighted across available stocks",
        },
        "full_sample_herding_test": {
            "method": reg["reference"],
            "cov_type": reg["cov_type"],
            "gamma1": round_safe(reg["coefficients"]["gamma1"]["estimate"]),
            "gamma2": round_safe(reg["coefficients"]["gamma2"]["estimate"]),
            "gamma2_pvalue": round_safe(reg["coefficients"]["gamma2"]["p_value"]),
            "r_squared": round_safe(reg["r_squared"], 4),
            "herding_evidence": bool(reg["herding_evidence"]),
            "interpretation": reg["interpretation"],
        },
        "models": {
            "primary": "kmeans",
            "comparison": "gmm",
            "kmeans_test_silhouette": round_safe(
                eval_data["kmeans"]["test"]["internal_metrics"]["silhouette_score"], 4
            ),
            "gmm_test_silhouette": round_safe(
                eval_data["gmm"]["test"]["internal_metrics"]["silhouette_score"], 4
            ),
        },
        "rolling_herding_summary": rolling_meta,
    }


def tool_get_market_metrics(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    df = filter_by_date(store.market_df, start_date, end_date)
    if len(df) == 0:
        return {
            "source": "daily_market_metrics",
            "count": 0,
            "start_date": start_date,
            "end_date": end_date,
            "message": "No market observations found in the specified date range.",
        }

    tail_rows = [
        {
            "date": str(r.date),
            "n_stocks": int(r.n_stocks),
            "market_return": round_safe(r.market_return),
            "csad": round_safe(r.csad),
            "cssd": round_safe(r.cssd),
        }
        for r in df.tail(MAX_SAMPLE_ROWS).itertuples(index=False)
    ]
    return {
        "source": "daily_market_metrics",
        "count": int(len(df)),
        "date_min": str(df["date"].min()),
        "date_max": str(df["date"].max()),
        "summary": {
            "mean_market_return": round_safe(df["market_return"].mean()),
            "min_market_return": round_safe(df["market_return"].min()),
            "max_market_return": round_safe(df["market_return"].max()),
            "mean_csad": round_safe(df["csad"].mean()),
            "max_csad": round_safe(df["csad"].max()),
            "mean_cssd": round_safe(df["cssd"].mean()),
            "max_cssd": round_safe(df["cssd"].max()),
        },
        "recent_rows": tail_rows,
    }


def tool_get_herding_results(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    df = filter_by_date(store.rolling_herding_df, start_date, end_date)
    reg = store.herding_regression

    if len(df) == 0:
        return {
            "source": "herding_regression + rolling_herding",
            "full_sample": {
                "gamma2": round_safe(reg["coefficients"]["gamma2"]["estimate"]),
                "gamma2_pvalue": round_safe(reg["coefficients"]["gamma2"]["p_value"]),
                "herding_evidence": bool(reg["herding_evidence"]),
            },
            "rolling_count": 0,
            "message": "No rolling 252-day herding windows found in the specified date range.",
        }

    sig_df = df[df["herding_evidence"] == True]  # noqa: E712
    sample_rows = [
        {
            "date": str(r.date),
            "window_start_date": str(r.window_start_date),
            "gamma1": round_safe(r.gamma1),
            "gamma2": round_safe(r.gamma2),
            "gamma2_se": round_safe(r.gamma2_se),
            "gamma2_pvalue": round_safe(r.gamma2_pvalue),
            "herding_evidence": bool((r.gamma2 < 0) and (r.gamma2_pvalue < 0.05)),
        }
        for r in df.tail(10).itertuples(index=False)
    ]
    return {
        "source": "herding_regression + rolling_herding",
        "herding_rule": "gamma2 < 0 and gamma2_pvalue < 0.05",
        "full_sample": {
            "cov_type": reg["cov_type"],
            "n_observations": int(reg["n_observations"]),
            "gamma1": round_safe(reg["coefficients"]["gamma1"]["estimate"]),
            "gamma2": round_safe(reg["coefficients"]["gamma2"]["estimate"]),
            "gamma2_pvalue": round_safe(reg["coefficients"]["gamma2"]["p_value"]),
            "herding_evidence": bool(reg["herding_evidence"]),
        },
        "rolling_summary": {
            "window_days": 252,
            "cov_type": "HAC (maxlags=4)",
            "count": int(len(df)),
            "date_min": str(df["date"].min()),
            "date_max": str(df["date"].max()),
            "negative_gamma2_windows": int((df["gamma2"] < 0).sum()),
            "significant_herding_windows": int(len(sig_df)),
            "significant_dates_sample": [str(d) for d in sig_df["date"].tail(10).tolist()],
        },
        "recent_windows": sample_rows,
    }


def tool_get_dispersion_regimes(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    model_raw = args.get("model") or "all"
    model = str(model_raw).strip().lower()
    if model not in {"all", "kmeans", "gmm"}:
        raise ValueError(f"Invalid 'model' '{model}'. Expected 'all', 'kmeans', or 'gmm'.")

    df = filter_by_date(store.regimes_df, start_date, end_date)
    if len(df) == 0:
        return {
            "source": "regime_predictions",
            "count": 0,
            "message": "No dispersion regime predictions found in the specified date range.",
        }

    result: dict[str, Any] = {
        "source": "regime_predictions",
        "note": "Dispersion regimes measure cross-sectional return spread only, not herding.",
        "count": int(len(df)),
        "date_min": str(df["date"].min()),
        "date_max": str(df["date"].max()),
    }
    if model in {"all", "kmeans"}:
        result["kmeans_counts"] = {
            str(k): int(v) for k, v in df["kmeans_regime"].value_counts().to_dict().items()
        }
    if model in {"all", "gmm"}:
        result["gmm_counts"] = {
            str(k): int(v) for k, v in df["gmm_regime"].value_counts().to_dict().items()
        }

    recent = []
    for r in df.tail(MAX_SAMPLE_ROWS).itertuples(index=False):
        item: dict[str, Any] = {
            "date": str(r.date),
            "csad": round_safe(r.csad),
            "cssd": round_safe(r.cssd),
        }
        if model in {"all", "kmeans"}:
            item["kmeans_regime"] = str(r.kmeans_regime)
        if model in {"all", "gmm"}:
            item["gmm_regime"] = str(r.gmm_regime)
        recent.append(item)
    result["recent_rows"] = recent
    return result


def tool_get_sector_statistics(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    sector = _validate_sector(store, args.get("sector"))

    df = filter_by_date(store.sector_df, start_date, end_date)
    if sector is not None:
        df = df[df["sector"] == sector]

    if len(df) == 0:
        return {
            "source": "sector_dispersion",
            "count": 0,
            "sector": sector,
            "message": "No sector dispersion records found for the given filters.",
        }

    grouped = (
        df.groupby("sector", as_index=False)
        .agg(
            days=("date", "count"),
            avg_stocks=("n_stocks", "mean"),
            mean_sector_return=("sector_return", "mean"),
            mean_sector_csad=("sector_csad", "mean"),
            mean_sector_cssd=("sector_cssd", "mean"),
        )
        .sort_values("mean_sector_csad", ascending=False)
    )
    summaries = [
        {
            "sector": str(r.sector),
            "days": int(r.days),
            "avg_stocks": round_safe(r.avg_stocks, 1),
            "mean_sector_return": round_safe(r.mean_sector_return),
            "mean_sector_csad": round_safe(r.mean_sector_csad),
            "mean_sector_cssd": round_safe(r.mean_sector_cssd),
        }
        for r in grouped.itertuples(index=False)
    ]
    return {
        "source": "sector_dispersion",
        "date_min": str(df["date"].min()),
        "date_max": str(df["date"].max()),
        "sector_filter": sector,
        "sector_summaries": summaries,
    }


def tool_get_liquidity_statistics(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    sector = _validate_sector(store, args.get("sector"))

    mkt = filter_by_date(store.liquidity_df, start_date, end_date)
    sec = filter_by_date(store.sector_liquidity_df, start_date, end_date)
    if sector is not None:
        sec = sec[sec["sector"] == sector]

    if len(mkt) == 0:
        return {
            "source": "daily_liquidity + sector_liquidity",
            "count": 0,
            "message": "No liquidity records found in the specified date range.",
        }

    sec_summary = []
    if len(sec) > 0:
        grouped = (
            sec.groupby("sector", as_index=False)
            .agg(
                days=("date", "count"),
                avg_daily_total_dollar_volume=("total_dollar_volume", "mean"),
                avg_median_dollar_volume=("median_dollar_volume", "mean"),
                avg_median_amihud_illiq=("median_amihud_illiq", "mean"),
            )
            .sort_values("avg_daily_total_dollar_volume", ascending=False)
        )
        sec_summary = [
            {
                "sector": str(r.sector),
                "days": int(r.days),
                "avg_daily_total_dollar_volume": round_safe(r.avg_daily_total_dollar_volume, 2),
                "avg_median_dollar_volume": round_safe(r.avg_median_dollar_volume, 2),
                "avg_median_amihud_illiq": round_safe(r.avg_median_amihud_illiq, 15),
            }
            for r in grouped.itertuples(index=False)
        ]

    return {
        "source": "daily_liquidity + sector_liquidity",
        "proxy_note": "Dollar volume = Close * Volume; Amihud excludes zero-volume rows. True turnover & bid-ask spread are unavailable.",
        "count": int(len(mkt)),
        "date_min": str(mkt["date"].min()),
        "date_max": str(mkt["date"].max()),
        "market_summary": {
            "mean_total_dollar_volume": round_safe(mkt["total_dollar_volume"].mean(), 2),
            "mean_median_dollar_volume": round_safe(mkt["median_dollar_volume"].mean(), 2),
            "mean_amihud_median": round_safe(mkt["amihud_median"].mean(), 15),
            "mean_log_volume_std": round_safe(mkt["log_volume_std"].mean(), 4),
            "mean_intraday_range_median": round_safe(mkt["intraday_range_median"].mean(), 6),
        },
        "sector_summary": sec_summary,
    }


def tool_get_high_dispersion_events(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    pct_raw = args.get("percentile")
    percentile = 95.0 if pct_raw is None else float(pct_raw)
    if not (0.0 < percentile < 100.0):
        raise ValueError("percentile must be strictly between 0 and 100.")

    threshold = float(store.market_df["csad"].quantile(percentile / 100.0))
    df = store.dispersion_df.merge(
        store.rolling_herding_df[["date", "herding_evidence"]],
        on="date",
        how="left",
    )
    filtered = filter_by_date(df, start_date, end_date)
    high = filtered[filtered["csad"] >= threshold].sort_values("csad", ascending=False)

    top_events = [
        {
            "date": str(r.date),
            "csad": round_safe(r.csad),
            "cssd": round_safe(r.cssd),
            "market_return": round_safe(r.market_return),
            "kmeans_regime": None if r.kmeans_regime != r.kmeans_regime else str(r.kmeans_regime),
            "rolling_herding_evidence": None
            if r.herding_evidence != r.herding_evidence
            else bool(r.herding_evidence),
        }
        for r in high.head(15).itertuples(index=False)
    ]
    return {
        "source": "daily_market_metrics + regime_predictions",
        "disclaimer": "High-dispersion dates reflect extreme return spread and are NOT confirmed herding events.",
        "percentile": percentile,
        "csad_threshold": round_safe(threshold),
        "total_events_in_range": int(len(high)),
        "top_events_by_csad": top_events,
    }


def tool_get_graph_metrics(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    start_date, end_date = validate_date_range(args.get("start_date"), args.get("end_date"))
    req_date = validate_date_str(args.get("date"), "date")

    df = filter_by_date(store.graph_metrics_df, start_date, end_date)
    if len(df) == 0:
        return {
            "source": "graph_metrics + graph_snapshots",
            "count": 0,
            "message": "No correlation network snapshots found in the specified date range.",
        }

    snap_dates = [str(d) for d in df["date"].tolist()]
    if req_date is not None:
        candidates = [d for d in snap_dates if d <= req_date]
        resolved = candidates[-1] if candidates else snap_dates[0]
    else:
        resolved = snap_dates[-1]

    snap = store.graph_snapshots.get(resolved, {})
    return {
        "source": "graph_metrics + graph_snapshots",
        "disclaimer": "Return correlation networks measure co-movement, not investor herding or causation.",
        "snapshots_in_range": int(len(df)),
        "date_min": snap_dates[0],
        "date_max": snap_dates[-1],
        "range_summary": {
            "mean_density": round_safe(df["density"].mean(), 4),
            "max_density": round_safe(df["density"].max(), 4),
            "mean_abs_corr": round_safe(df["avg_abs_corr"].mean(), 4),
            "mean_largest_component_pct": round_safe(df["largest_component_pct"].mean(), 2),
        },
        "selected_snapshot": {
            "date": resolved,
            "window_start_date": snap.get("window_start_date"),
            "full_network_metrics": snap.get("full_network_metrics"),
            "top_10_connected_stocks": (snap.get("nodes") or [])[:10],
        },
    }


def tool_get_shap_explanation(store: DataStore, args: dict[str, Any]) -> dict[str, Any]:
    req_date = validate_date_str(args.get("date"), "date")
    available_dates: list[str] = store.shap_explanations.get("available_dates", [])
    by_date: dict[str, Any] = store.shap_explanations.get("by_date", {})

    target_date = req_date if req_date is not None else (available_dates[-1] if available_dates else None)
    selected = by_date.get(target_date) if target_date else None

    result: dict[str, Any] = {
        "source": "shap_global_importance + shap_explanations",
        "disclaimer": "SHAP values explain contributions to GMM dispersion-regime probabilities, not causation.",
        "global_importance_top5": store.shap_global_importance.get("overall", [])[:5],
        "explained_date_range": {
            "count": len(available_dates),
            "min": available_dates[0] if available_dates else None,
            "max": available_dates[-1] if available_dates else None,
        },
        "requested_date": target_date,
        "explanation_available": selected is not None,
    }
    if selected is not None:
        pred_reg = selected["predicted_regime"]
        top_features = sorted(
            selected["features"],
            key=lambda f: -abs(f["shap_contributions"][pred_reg]),
        )[:6]
        result["individual_explanation"] = {
            "date": selected["date"],
            "predicted_regime": pred_reg,
            "probabilities": selected["probabilities"],
            "base_probabilities": selected["base_probabilities"],
            "top_contributing_features_for_predicted_regime": [
                {
                    "feature": f["feature"],
                    "value": f["value"],
                    "shap_contribution": f["shap_contributions"][pred_reg],
                }
                for f in top_features
            ],
        }
    else:
        result["message"] = (
            f"No precomputed SHAP explanation exists for {target_date}. "
            f"Explanations are available for {len(available_dates)} stratified held-out test dates "
            f"between {available_dates[0]} and {available_dates[-1]}."
        )
    return result


def _schema(name: str, description: str, properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "function",
        "name": name,
        "description": description,
        "strict": True,
        "parameters": {
            "type": "object",
            "properties": properties,
            "required": list(properties.keys()),
            "additionalProperties": False,
        },
    }


ToolHandler = Callable[[DataStore, dict[str, Any]], dict[str, Any]]

REGISTERED_TOOLS: dict[str, tuple[ToolHandler, dict[str, Any]]] = {
    "get_market_overview": (
        tool_get_market_overview,
        _schema(
            "get_market_overview",
            "Get dataset coverage, stock/sector counts, full-sample CCK herding test, and K-Means/GMM model summary.",
            {},
        ),
    ),
    "get_market_metrics": (
        tool_get_market_metrics,
        _schema(
            "get_market_metrics",
            "Get daily equal-weighted market return, CSAD, and CSSD summary statistics and recent rows for an optional date range.",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
            },
        ),
    ),
    "get_herding_results": (
        tool_get_herding_results,
        _schema(
            "get_herding_results",
            "Get full-sample HC3 and 252-day rolling Newey-West HAC CSAD herding regression results (gamma1, gamma2, p-value, herding_evidence).",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
            },
        ),
    ),
    "get_dispersion_regimes": (
        tool_get_dispersion_regimes,
        _schema(
            "get_dispersion_regimes",
            "Get K-Means (primary) and GMM (comparison) unsupervised dispersion regime counts and date-level labels.",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
                "model": {"type": ["string", "null"], "enum": ["all", "kmeans", "gmm", None], "description": "Model filter: all, kmeans, or gmm."},
            },
        ),
    ),
    "get_sector_statistics": (
        tool_get_sector_statistics,
        _schema(
            "get_sector_statistics",
            "Get sector-level return, CSAD, and CSSD statistics across the 11 GICS sectors.",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
                "sector": {"type": ["string", "null"], "description": "Optional GICS sector name (e.g., Information Technology)."},
            },
        ),
    ),
    "get_liquidity_statistics": (
        tool_get_liquidity_statistics,
        _schema(
            "get_liquidity_statistics",
            "Get volume and liquidity proxies (Dollar Volume = Close*Volume, Amihud ILLIQ, log-volume dispersion, intraday range).",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
                "sector": {"type": ["string", "null"], "description": "Optional GICS sector name."},
            },
        ),
    ),
    "get_high_dispersion_events": (
        tool_get_high_dispersion_events,
        _schema(
            "get_high_dispersion_events",
            "Get dates with unusually high market dispersion (CSAD >= percentile threshold, default 95). Not confirmed herding events.",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
                "percentile": {"type": ["number", "null"], "description": "CSAD percentile threshold in (0, 100), default 95."},
            },
        ),
    ),
    "get_graph_metrics": (
        tool_get_graph_metrics,
        _schema(
            "get_graph_metrics",
            "Get rolling 60-day return correlation network metrics (density, avg correlation, largest component %) and top connected stocks.",
            {
                "start_date": {"type": ["string", "null"], "description": "Optional start date YYYY-MM-DD."},
                "end_date": {"type": ["string", "null"], "description": "Optional end date YYYY-MM-DD."},
                "date": {"type": ["string", "null"], "description": "Optional snapshot date YYYY-MM-DD."},
            },
        ),
    ),
    "get_shap_explanation": (
        tool_get_shap_explanation,
        _schema(
            "get_shap_explanation",
            "Get global SHAP feature importance and individual date GMM regime-probability SHAP contributions.",
            {
                "date": {"type": ["string", "null"], "description": "Optional held-out test date YYYY-MM-DD."},
            },
        ),
    ),
}


def get_openai_tool_schemas() -> list[dict[str, Any]]:
    """Return strict OpenAI Responses API function tool schemas."""
    return [entry[1] for entry in REGISTERED_TOOLS.values()]


def execute_registered_tool(
    store: DataStore,
    tool_name: str,
    arguments: Any,
) -> dict[str, Any]:
    """Validate tool name and arguments, then execute the registered read-only tool."""
    if tool_name not in REGISTERED_TOOLS:
        return {
            "ok": False,
            "error": f"Unknown tool '{tool_name}'. Only explicitly registered tools are permitted.",
        }

    if arguments is None:
        parsed_args: dict[str, Any] = {}
    elif isinstance(arguments, dict):
        parsed_args = arguments
    else:
        return {
            "ok": False,
            "error": "Malformed tool arguments: expected a JSON object.",
        }

    handler = REGISTERED_TOOLS[tool_name][0]
    try:
        result = handler(store, parsed_args)
        return {"ok": True, "result": result}
    except (ValueError, TypeError) as exc:
        return {"ok": False, "error": str(exc)}
