"""REST API route definitions for the Stock Market Herding Detection backend."""

from typing import Any

from flask import Blueprint, current_app, request

from backend.ai.assistant import RateLimitExceeded, SlidingWindowRateLimiter, run_assistant_chat
from backend.ai.config import load_ai_config

from .config import DEFAULT_EVENT_PERCENTILE
from .data_store import DataStore, filter_by_date, validate_date_range, validate_date_str
from .responses import error_response, round_safe, success_response

api_bp = Blueprint("api", __name__, url_prefix="/api")
_ai_init_cfg = load_ai_config()
_ai_rate_limiter = SlidingWindowRateLimiter(
    max_requests=_ai_init_cfg.rate_limit_max_requests,
    window_seconds=_ai_init_cfg.rate_limit_window_seconds,
)


def _store() -> DataStore:
    return current_app.extensions["data_store"]


def _parse_dates() -> tuple[str | None, str | None]:
    return validate_date_range(
        request.args.get("start_date"),
        request.args.get("end_date"),
    )


@api_bp.get("/health")
def health():
    """API status and precomputed data availability."""
    store = _store()
    return success_response(
        {
            "service": "Stock Market Herding Detection API",
            "healthy": True,
            **store.availability_status(),
        }
    )


@api_bp.get("/overview")
def overview():
    """Overall project, dataset, and methodology summary."""
    store = _store()
    summary = store.pipeline_summary
    reg = store.herding_regression
    eval_data = store.model_evaluation
    rolling_meta = store.model_metadata.get("rolling_herding_summary", {})

    return success_response(
        {
            "project": "Stock Market Herding Behavior Detector (S&P 500)",
            "dataset_summary": {
                "unique_stocks": summary["source_quality"]["unique_symbols"],
                "total_company_metadata_symbols": summary["company_metadata"]["total_company_symbols"],
                "missing_from_stocks": summary["company_metadata"]["symbols_in_companies_missing_from_stocks"],
                "unique_sectors": summary["company_metadata"]["unique_sectors"],
                "available_sectors": store.available_sectors,
                "date_min": summary["processed_outputs"]["market_date_min"],
                "date_max": summary["processed_outputs"]["market_date_max"],
                "total_trading_days": summary["processed_outputs"]["daily_market_metrics_rows"],
                "return_price_basis": "close (raw closing price; adj_close not provided in source CSV)",
                "market_return_basis": "equal-weighted mean across available stocks on each date",
            },
            "herding_test_summary": {
                "method": reg["reference"],
                "specification": reg["specification"],
                "cov_type": reg["cov_type"],
                "gamma2": round_safe(reg["coefficients"]["gamma2"]["estimate"]),
                "gamma2_pvalue": round_safe(reg["coefficients"]["gamma2"]["p_value"]),
                "herding_evidence": reg["herding_evidence"],
                "interpretation": reg["interpretation"],
            },
            "regime_model_summary": {
                "primary_model": "kmeans",
                "comparison_model": "gmm",
                "n_clusters": 3,
                "kmeans_test_silhouette": round_safe(eval_data["kmeans"]["test"]["internal_metrics"]["silhouette_score"], 4),
                "gmm_test_silhouette": round_safe(eval_data["gmm"]["test"]["internal_metrics"]["silhouette_score"], 4),
            },
            "rolling_herding_summary": rolling_meta,
        }
    )


@api_bp.get("/dashboard")
def dashboard():
    """Latest market metrics, latest dispersion regime, latest rolling herding result, and summary stats."""
    store = _store()
    latest_mkt = store.market_df.iloc[-1]
    latest_reg = store.regimes_df.iloc[-1]
    latest_herd = store.rolling_herding_df.iloc[-1]

    # Recent 30-day window for quick dashboard trend context
    recent_disp = store.dispersion_df.tail(30)
    recent_series = [
        {
            "date": str(row.date),
            "market_return": round_safe(row.market_return),
            "csad": round_safe(row.csad),
            "cssd": round_safe(row.cssd),
            "kmeans_regime": None if row.kmeans_regime != row.kmeans_regime else str(row.kmeans_regime),
        }
        for row in recent_disp.itertuples(index=False)
    ]

    return success_response(
        {
            "latest_date": str(latest_mkt["date"]),
            "latest_market_metrics": {
                "n_stocks": int(latest_mkt["n_stocks"]),
                "market_return": round_safe(latest_mkt["market_return"]),
                "abs_market_return": round_safe(abs(latest_mkt["market_return"])),
                "csad": round_safe(latest_mkt["csad"]),
                "cssd": round_safe(latest_mkt["cssd"]),
            },
            "latest_dispersion_regime": {
                "primary_model": "kmeans",
                "kmeans_cluster": int(latest_reg["kmeans_cluster"]),
                "kmeans_regime": str(latest_reg["kmeans_regime"]),
                "gmm_cluster": int(latest_reg["gmm_cluster"]),
                "gmm_regime": str(latest_reg["gmm_regime"]),
                "note": "Dispersion regimes reflect cross-sectional return spread only, not confirmed herding.",
            },
            "latest_rolling_herding": {
                "date": str(latest_herd["date"]),
                "window_start_date": str(latest_herd["window_start_date"]),
                "n_obs": int(latest_herd["n_obs"]),
                "gamma1": round_safe(latest_herd["gamma1"]),
                "gamma2": round_safe(latest_herd["gamma2"]),
                "gamma2_se": round_safe(latest_herd["gamma2_se"]),
                "gamma2_pvalue": round_safe(latest_herd["gamma2_pvalue"]),
                "herding_evidence": bool(latest_herd["herding_evidence"]),
            },
            "summary_statistics": {
                "total_market_days": int(len(store.market_df)),
                "mean_csad": round_safe(store.market_df["csad"].mean()),
                "mean_cssd": round_safe(store.market_df["cssd"].mean()),
                "full_sample_gamma2": round_safe(store.herding_regression["coefficients"]["gamma2"]["estimate"]),
                "full_sample_gamma2_pvalue": round_safe(store.herding_regression["coefficients"]["gamma2"]["p_value"]),
                "full_sample_herding_evidence": bool(store.herding_regression["herding_evidence"]),
                "rolling_windows_with_herding_evidence": int(store.rolling_herding_df["herding_evidence"].sum()),
                "total_rolling_windows": int(len(store.rolling_herding_df)),
            },
            "recent_30d": recent_series,
        }
    )


@api_bp.get("/market")
def market():
    """Daily equal-weighted market returns, CSAD, and CSSD with optional date filters."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    filtered = filter_by_date(store.market_df, start_date, end_date)
    records = [
        {
            "date": str(row.date),
            "n_stocks": int(row.n_stocks),
            "market_return": round_safe(row.market_return),
            "csad": round_safe(row.csad),
            "cssd": round_safe(row.cssd),
        }
        for row in filtered.itertuples(index=False)
    ]

    return success_response(
        records,
        meta={
            "count": len(records),
            "start_date": start_date,
            "end_date": end_date,
            "market_return_proxy": "equal-weighted across available stocks",
        },
    )


@api_bp.get("/dispersion")
def dispersion():
    """Daily CSAD and CSSD history with primary K-Means dispersion-regime labels."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    filtered = filter_by_date(store.dispersion_df, start_date, end_date)
    records = [
        {
            "date": str(row.date),
            "n_stocks": int(row.n_stocks),
            "market_return": round_safe(row.market_return),
            "csad": round_safe(row.csad),
            "cssd": round_safe(row.cssd),
            "split": None if row.split != row.split else str(row.split),
            "kmeans_cluster": None if row.kmeans_cluster != row.kmeans_cluster else int(row.kmeans_cluster),
            "kmeans_regime": None if row.kmeans_regime != row.kmeans_regime else str(row.kmeans_regime),
        }
        for row in filtered.itertuples(index=False)
    ]

    return success_response(
        records,
        meta={
            "count": len(records),
            "primary_model": "kmeans",
            "start_date": start_date,
            "end_date": end_date,
        },
    )


@api_bp.get("/sectors")
def sectors():
    """Sector-level dispersion data with optional date range and sector filters."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    sector_param = request.args.get("sector")
    matched_sector: str | None = None

    if sector_param is not None and sector_param.strip() != "":
        lookup = {s.lower(): s for s in store.available_sectors}
        matched_sector = lookup.get(sector_param.strip().lower())
        if matched_sector is None:
            return error_response(
                f"Unknown sector '{sector_param}'. Available sectors: {store.available_sectors}",
                code="INVALID_SECTOR",
                status=400,
            )

    filtered = filter_by_date(store.sector_df, start_date, end_date)
    if matched_sector is not None:
        filtered = filtered[filtered["sector"] == matched_sector]

    records = [
        {
            "date": str(row.date),
            "sector": str(row.sector),
            "n_stocks": int(row.n_stocks),
            "sector_return": round_safe(row.sector_return),
            "sector_csad": round_safe(row.sector_csad),
            "sector_cssd": round_safe(row.sector_cssd),
        }
        for row in filtered.itertuples(index=False)
    ]

    return success_response(
        records,
        meta={
            "count": len(records),
            "sector": matched_sector,
            "available_sectors": store.available_sectors,
            "start_date": start_date,
            "end_date": end_date,
        },
    )


@api_bp.get("/herding")
def herding():
    """Full-sample and rolling-window CSAD herding regression results."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    filtered = filter_by_date(store.rolling_herding_df, start_date, end_date)
    rolling_records = [
        {
            "date": str(row.date),
            "window_start_date": str(row.window_start_date),
            "n_obs": int(row.n_obs),
            "gamma1": round_safe(row.gamma1),
            "gamma2": round_safe(row.gamma2),
            "gamma2_se": round_safe(row.gamma2_se),
            "gamma2_pvalue": round_safe(row.gamma2_pvalue),
            "r_squared": round_safe(row.r_squared),
            "herding_evidence": bool((row.gamma2 < 0) and (row.gamma2_pvalue < 0.05)),
        }
        for row in filtered.itertuples(index=False)
    ]

    return success_response(
        {
            "full_sample_regression": store.herding_regression,
            "rolling_windows": rolling_records,
        },
        meta={
            "count": len(rolling_records),
            "herding_rule": "gamma2 < 0 and gamma2_pvalue < 0.05 (Newey-West HAC)",
            "distinction_note": (
                "Statistical herding evidence (negative significant gamma2) is distinct from "
                "unsupervised dispersion regimes (Low/Moderate/High Dispersion)."
            ),
            "start_date": start_date,
            "end_date": end_date,
        },
    )


@api_bp.get("/events")
def events():
    """Identify dates with unusually high market dispersion (CSAD >= percentile threshold)."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    percentile_raw = request.args.get("percentile")
    percentile = DEFAULT_EVENT_PERCENTILE
    if percentile_raw is not None and percentile_raw.strip() != "":
        try:
            percentile = float(percentile_raw)
        except ValueError:
            return error_response(
                f"Invalid 'percentile' value '{percentile_raw}'. Must be a number in (0, 100).",
                code="INVALID_PARAMETER",
                status=400,
            )
        if not (0.0 < percentile < 100.0):
            return error_response(
                "Invalid 'percentile'. Must be strictly between 0 and 100.",
                code="INVALID_PARAMETER",
                status=400,
            )

    store = _store()
    # Compute threshold on the full market CSAD distribution for consistent historical benchmarking
    csad_threshold = float(store.market_df["csad"].quantile(percentile / 100.0))

    df = store.dispersion_df.merge(
        store.rolling_herding_df[["date", "gamma2", "gamma2_pvalue", "herding_evidence"]],
        on="date",
        how="left",
    )
    filtered = filter_by_date(df, start_date, end_date)
    high_disp = filtered[filtered["csad"] >= csad_threshold]

    records = [
        {
            "date": str(row.date),
            "csad": round_safe(row.csad),
            "cssd": round_safe(row.cssd),
            "market_return": round_safe(row.market_return),
            "n_stocks": int(row.n_stocks),
            "kmeans_regime": None if row.kmeans_regime != row.kmeans_regime else str(row.kmeans_regime),
            "rolling_herding_evidence": None
            if row.herding_evidence != row.herding_evidence
            else bool(row.herding_evidence),
        }
        for row in high_disp.itertuples(index=False)
    ]

    return success_response(
        records,
        meta={
            "count": len(records),
            "threshold_method": f"Full-sample daily CSAD >= {percentile:.1f}th percentile",
            "csad_threshold": round_safe(csad_threshold),
            "percentile": percentile,
            "disclaimer": (
                "High-dispersion dates reflect extreme cross-sectional return spread and are NOT "
                "confirmed herding events."
            ),
            "start_date": start_date,
            "end_date": end_date,
        },
    )


@api_bp.get("/models")
def models():
    """Model evaluation metrics, train/test periods, feature definitions, and model descriptions."""
    store = _store()
    return success_response(
        {
            "primary_model": "kmeans",
            "comparison_model": "gmm",
            "evaluation": store.model_evaluation,
            "metadata": store.model_metadata,
        }
    )


@api_bp.get("/regimes")
def regimes():
    """Historical K-Means and GMM dispersion-regime predictions."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    model_param = (request.args.get("model") or "all").strip().lower()
    if model_param not in {"all", "kmeans", "gmm"}:
        return error_response(
            f"Invalid 'model' parameter '{model_param}'. Expected 'all', 'kmeans', or 'gmm'.",
            code="INVALID_PARAMETER",
            status=400,
        )

    store = _store()
    filtered = filter_by_date(store.regimes_df, start_date, end_date)

    records: list[dict[str, Any]] = []
    for row in filtered.itertuples(index=False):
        item: dict[str, Any] = {
            "date": str(row.date),
            "split": str(row.split),
            "csad": round_safe(row.csad),
            "cssd": round_safe(row.cssd),
            "abs_market_return": round_safe(row.abs_market_return),
        }
        if model_param in {"all", "kmeans"}:
            item["kmeans_cluster"] = int(row.kmeans_cluster)
            item["kmeans_regime"] = str(row.kmeans_regime)
        if model_param in {"all", "gmm"}:
            item["gmm_cluster"] = int(row.gmm_cluster)
            item["gmm_regime"] = str(row.gmm_regime)
        records.append(item)

    return success_response(
        records,
        meta={
            "count": len(records),
            "model_filter": model_param,
            "primary_model": "kmeans",
            "start_date": start_date,
            "end_date": end_date,
        },
    )


@api_bp.get("/liquidity")
def liquidity():
    """Daily market and sector volume & liquidity proxies with date and sector filters."""
    try:
        start_date, end_date = _parse_dates()
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    sector_param = request.args.get("sector")
    matched_sector: str | None = None

    if sector_param is not None and sector_param.strip() != "":
        lookup = {s.lower(): s for s in store.available_sectors}
        matched_sector = lookup.get(sector_param.strip().lower())
        if matched_sector is None:
            return error_response(
                f"Unknown sector '{sector_param}'. Available sectors: {store.available_sectors}",
                code="INVALID_SECTOR",
                status=400,
            )

    filtered_mkt = filter_by_date(store.liquidity_df, start_date, end_date)
    market_records = [
        {
            "date": str(row.date),
            "n_stocks": int(row.n_stocks),
            "total_dollar_volume": round_safe(row.total_dollar_volume, 2),
            "mean_dollar_volume": round_safe(row.mean_dollar_volume, 2),
            "median_dollar_volume": round_safe(row.median_dollar_volume, 2),
            "dollar_volume_dispersion": round_safe(row.dollar_volume_dispersion, 2),
            "rolling_20d_dollar_volume_mean": round_safe(row.rolling_20d_dollar_volume_mean, 2),
            "dollar_volume_20d_ratio": round_safe(row.dollar_volume_20d_ratio, 4),
            "n_amihud_stocks": int(row.n_amihud_stocks),
            "amihud_mean": round_safe(row.amihud_mean, 15),
            "amihud_median": round_safe(row.amihud_median, 15),
            "amihud_p95": round_safe(row.amihud_p95, 15),
            "log_volume_std": round_safe(row.log_volume_std, 6),
            "log_volume_mad": round_safe(row.log_volume_mad, 6),
            "intraday_range_mean": round_safe(row.intraday_range_mean, 6),
            "intraday_range_median": round_safe(row.intraday_range_median, 6),
        }
        for row in filtered_mkt.itertuples(index=False)
    ]

    filtered_sec = filter_by_date(store.sector_liquidity_df, start_date, end_date)
    if matched_sector is not None:
        filtered_sec = filtered_sec[filtered_sec["sector"] == matched_sector]

    sector_summary_records: list[dict[str, Any]] = []
    if len(filtered_sec) > 0:
        grouped = (
            filtered_sec.groupby("sector", as_index=False)
            .agg(
                days=("date", "count"),
                avg_stocks=("n_stocks", "mean"),
                avg_daily_total_dollar_volume=("total_dollar_volume", "mean"),
                avg_median_dollar_volume=("median_dollar_volume", "mean"),
                avg_median_amihud_illiq=("median_amihud_illiq", "mean"),
            )
            .sort_values("avg_daily_total_dollar_volume", ascending=False)
        )
        sector_summary_records = [
            {
                "sector": str(row.sector),
                "days": int(row.days),
                "avg_stocks": round_safe(row.avg_stocks, 1),
                "avg_daily_total_dollar_volume": round_safe(row.avg_daily_total_dollar_volume, 2),
                "avg_median_dollar_volume": round_safe(row.avg_median_dollar_volume, 2),
                "avg_median_amihud_illiq": round_safe(row.avg_median_amihud_illiq, 15),
            }
            for row in grouped.itertuples(index=False)
        ]

    return success_response(
        {
            "market_liquidity": market_records,
            "sector_summary": sector_summary_records,
        },
        meta={
            "count": len(market_records),
            "sector": matched_sector,
            "available_sectors": store.available_sectors,
            "start_date": start_date,
            "end_date": end_date,
            "limitations": [
                "Dollar volume is a proxy calculated as close * volume.",
                "Amihud illiquidity is a proxy (|return| / dollar_volume) excluding zero-volume rows, not a direct transaction-cost measure.",
                "Intraday range ((high - low) / close) is a price-range proxy, not a bid-ask spread.",
                "True share turnover and bid-ask spreads cannot be calculated with the available dataset.",
            ],
        },
    )


@api_bp.get("/graph")
def graph():
    """Rolling 60-day return correlation network metrics and 25-stock visualization snapshot."""
    try:
        start_date, end_date = _parse_dates()
        requested_date = validate_date_str(request.args.get("date"), "date")
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    filtered = filter_by_date(store.graph_metrics_df, start_date, end_date)

    history_records = [
        {
            "date": str(row.date),
            "window_start_date": str(row.window_start_date),
            "window_days": int(row.window_days),
            "n_nodes": int(row.n_nodes),
            "n_edges": int(row.n_edges),
            "positive_edges": int(row.positive_edges),
            "negative_edges": int(row.negative_edges),
            "density": round_safe(row.density, 6),
            "avg_signed_corr": round_safe(row.avg_signed_corr, 6),
            "avg_abs_corr": round_safe(row.avg_abs_corr, 6),
            "avg_degree": round_safe(row.avg_degree, 4),
            "largest_component_pct": round_safe(row.largest_component_pct, 2),
            "avg_clustering": round_safe(row.avg_clustering, 6),
        }
        for row in filtered.itertuples(index=False)
    ]

    snapshot_dates = [r["date"] for r in history_records]
    selected_snapshot = None
    resolved_snapshot_date = None

    if snapshot_dates:
        if requested_date is not None:
            if requested_date in store.graph_snapshots and (
                (start_date is None or requested_date >= start_date)
                and (end_date is None or requested_date <= end_date)
            ):
                resolved_snapshot_date = requested_date
            else:
                # Nearest snapshot <= requested_date within filtered range, else earliest in range
                candidates = [d for d in snapshot_dates if d <= requested_date]
                resolved_snapshot_date = candidates[-1] if candidates else snapshot_dates[0]
        else:
            resolved_snapshot_date = snapshot_dates[-1]

        selected_snapshot = store.graph_snapshots.get(resolved_snapshot_date)

    return success_response(
        {
            "history": history_records,
            "selected_snapshot": selected_snapshot,
            "available_snapshot_dates": snapshot_dates,
            "methodology": store.graph_summary.get("methodology", {}),
        },
        meta={
            "count": len(history_records),
            "selected_snapshot_date": resolved_snapshot_date,
            "requested_date": requested_date,
            "start_date": start_date,
            "end_date": end_date,
        },
    )


@api_bp.get("/explainability")
def explainability():
    """Precomputed SHAP KernelExplainer attributions for GMM dispersion-regime probabilities."""
    try:
        requested_date = validate_date_str(request.args.get("date"), "date")
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_DATE_PARAMETER", status=400)

    store = _store()
    available_dates: list[str] = store.shap_explanations.get("available_dates", [])
    by_date: dict[str, Any] = store.shap_explanations.get("by_date", {})

    if requested_date is None:
        target_date = available_dates[-1] if available_dates else None
    else:
        target_date = requested_date

    selected_explanation = by_date.get(target_date) if target_date else None
    explanation_available = selected_explanation is not None

    return success_response(
        {
            "global_importance": store.shap_global_importance.get("overall", []),
            "regime_importance": store.shap_global_importance.get("by_regime", {}),
            "available_dates": available_dates,
            "selected_date": target_date,
            "explanation_available": explanation_available,
            "selected_explanation": selected_explanation,
            "summary": store.shap_summary,
        },
        meta={
            "explained_count": len(available_dates),
            "requested_date": requested_date,
            "selected_date": target_date,
            "explanation_available": explanation_available,
        },
    )


@api_bp.get("/ai/status")
def ai_status():
    """Return LLM configuration status without exposing secrets."""
    cfg = load_ai_config()
    return success_response(
        {
            "configured": cfg.is_configured,
            "provider": cfg.provider,
            "model": cfg.model,
            "message": (
                "AI Market Research Assistant is configured and ready."
                if cfg.is_configured
                else "Gemini API key is not configured on the backend. Set GEMINI_API_KEY to enable /api/ai/chat."
            ),
        }
    )


@api_bp.post("/ai/chat")
def ai_chat():
    """Handle an AI Market Research Assistant turn via Google Gemini (`google-genai`)."""
    cfg = load_ai_config()
    client_ip = request.remote_addr or "unknown"
    try:
        _ai_rate_limiter.check_and_record(client_ip)
    except RateLimitExceeded as exc:
        return error_response(str(exc), code="RATE_LIMIT_EXCEEDED", status=429)

    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return error_response("Request body must be a valid JSON object.", code="INVALID_JSON_BODY", status=400)

    if not cfg.is_configured:
        return error_response(
            "LLM API key is not configured on the backend.",
            code="LLM_NOT_CONFIGURED",
            status=503,
        )

    store = _store()
    try:
        result = run_assistant_chat(
            store=store,
            message=body.get("message"),
            history=body.get("history"),
            config=cfg,
        )
        return success_response(result)
    except ValueError as exc:
        return error_response(str(exc), code="INVALID_INPUT", status=400)
    except RateLimitExceeded as exc:
        return error_response(str(exc), code="PROVIDER_RATE_LIMIT", status=429)
    except PermissionError as exc:
        return error_response(str(exc), code="LLM_UNAVAILABLE", status=503)
    except TimeoutError as exc:
        return error_response(str(exc), code="LLM_TIMEOUT", status=504)
    except RuntimeError as exc:
        return error_response(str(exc), code="LLM_PROVIDER_ERROR", status=502)
