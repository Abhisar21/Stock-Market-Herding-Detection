"""Phase 3: Rolling Pearson return correlation network analytics."""

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

from .config import (
    ARTIFACTS_DIR,
    COMPANIES_CSV_PATH,
    DAILY_STOCK_RETURNS_FILE,
    GRAPH_CORR_THRESHOLD,
    GRAPH_METRICS_FILE,
    GRAPH_SNAPSHOTS_FILE,
    GRAPH_STEP,
    GRAPH_SUMMARY_FILE,
    GRAPH_TOP_NODES,
    GRAPH_WINDOW,
)


def compute_network_metrics(
    corr_matrix: np.ndarray,
    symbols: list[str],
    company_meta: dict[str, dict[str, str]],
    threshold: float = GRAPH_CORR_THRESHOLD,
    top_n: int = GRAPH_TOP_NODES,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Compute full-network topology metrics and top-N subgraph from a correlation matrix.

    Args:
        corr_matrix: (N, N) symmetric Pearson correlation matrix.
        symbols: List of N stock ticker symbols aligned with corr_matrix.
        company_meta: Mapping symbol -> {'company': ..., 'sector': ...}.
        threshold: Minimum |correlation| to form an undirected edge.
        top_n: Number of highest-degree stocks to include in the visualization subset.

    Returns:
        (metrics_dict, subgraph_dict)
    """
    n_nodes = len(symbols)
    if n_nodes < 2:
        raise ValueError("At least 2 eligible stocks are required to form a network.")

    # Extract strict upper triangle (i < j) for unique pairs; excludes self-correlations
    triu_i, triu_j = np.triu_indices(n_nodes, k=1)
    pair_corrs = corr_matrix[triu_i, triu_j]

    avg_signed_corr = float(np.mean(pair_corrs))
    avg_abs_corr = float(np.mean(np.abs(pair_corrs)))

    # Adjacency matrix A (symmetric, zero diagonal, |corr| >= threshold)
    adj = (np.abs(corr_matrix) >= threshold).astype(np.float64)
    np.fill_diagonal(adj, 0.0)

    degrees = adj.sum(axis=1)
    n_edges = int(degrees.sum() // 2)
    positive_edges = int(np.sum((pair_corrs >= threshold)))
    negative_edges = int(np.sum((pair_corrs <= -threshold)))

    possible_edges = n_nodes * (n_nodes - 1) / 2.0
    density = float(n_edges / possible_edges)
    avg_degree = float((2.0 * n_edges) / n_nodes)

    # Connected components (includes isolated nodes)
    _, labels = connected_components(csr_matrix(adj), directed=False, return_labels=True)
    _, comp_sizes = np.unique(labels, return_counts=True)
    largest_comp_pct = float((comp_sizes.max() / n_nodes) * 100.0)

    # Vectorized local clustering coefficient:
    # For node i with degree k_i >= 2, (A^2 * A).sum(axis=1) equals 2 * triangles_i,
    # so c_i = ((A @ A) * A).sum(axis=1)[i] / (k_i * (k_i - 1)).
    a2_hadamard = (adj @ adj) * adj
    tri_doubled = a2_hadamard.sum(axis=1)
    clustering = np.zeros(n_nodes, dtype=np.float64)
    deg_ge_2 = degrees >= 2
    clustering[deg_ge_2] = tri_doubled[deg_ge_2] / (
        degrees[deg_ge_2] * (degrees[deg_ge_2] - 1.0)
    )
    avg_clustering = float(np.mean(clustering))

    metrics = {
        "n_nodes": int(n_nodes),
        "n_edges": n_edges,
        "positive_edges": positive_edges,
        "negative_edges": negative_edges,
        "density": density,
        "avg_signed_corr": avg_signed_corr,
        "avg_abs_corr": avg_abs_corr,
        "avg_degree": avg_degree,
        "largest_component_pct": largest_comp_pct,
        "avg_clustering": avg_clustering,
    }

    # Select top-N most connected stocks (degree desc, abs correlation sum desc, symbol asc)
    abs_corr_no_diag = np.abs(corr_matrix).copy()
    np.fill_diagonal(abs_corr_no_diag, 0.0)
    abs_corr_sum = abs_corr_no_diag.sum(axis=1)

    ranked_indices = sorted(
        range(n_nodes),
        key=lambda idx: (-int(degrees[idx]), -float(abs_corr_sum[idx]), symbols[idx]),
    )[: min(top_n, n_nodes)]

    nodes = []
    for idx in ranked_indices:
        sym = symbols[idx]
        meta = company_meta.get(sym, {"company": sym, "sector": "Unknown"})
        nodes.append(
            {
                "symbol": sym,
                "company": meta["company"],
                "sector": meta["sector"],
                "degree": int(degrees[idx]),
                "abs_corr_sum": round(float(abs_corr_sum[idx]), 4),
            }
        )

    edges = []
    for pos_a in range(len(ranked_indices)):
        for pos_b in range(pos_a + 1, len(ranked_indices)):
            idx_a = ranked_indices[pos_a]
            idx_b = ranked_indices[pos_b]
            c_val = float(corr_matrix[idx_a, idx_b])
            if abs(c_val) >= threshold:
                edges.append(
                    {
                        "source": symbols[idx_a],
                        "target": symbols[idx_b],
                        "correlation": round(c_val, 4),
                        "sign": "positive" if c_val > 0 else "negative",
                    }
                )

    subgraph = {
        "subset_size": len(nodes),
        "nodes": nodes,
        "edges": edges,
    }
    return metrics, subgraph


def run_graph_pipeline(
    returns_path: Path = DAILY_STOCK_RETURNS_FILE,
    companies_path: Path = COMPANIES_CSV_PATH,
    window: int = GRAPH_WINDOW,
    step: int = GRAPH_STEP,
    threshold: float = GRAPH_CORR_THRESHOLD,
    top_n: int = GRAPH_TOP_NODES,
) -> dict[str, Any]:
    """Build rolling 60-day return correlation networks every 5 trading days."""
    if not returns_path.exists():
        raise FileNotFoundError(f"Returns CSV not found: {returns_path}")
    if not companies_path.exists():
        raise FileNotFoundError(f"Companies CSV not found: {companies_path}")

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    companies_df = pd.read_csv(companies_path)
    companies_df.columns = companies_df.columns.str.strip().str.lower()
    company_meta: dict[str, dict[str, str]] = {
        str(row.symbol).strip(): {
            "company": str(row.company).strip(),
            "sector": str(row.sector).strip(),
        }
        for row in companies_df.itertuples(index=False)
    }

    returns_df = pd.read_csv(returns_path, usecols=["date", "symbol", "daily_return"])
    returns_df["symbol"] = returns_df["symbol"].astype(str).str.strip()

    # Pivot to (dates x symbols) sorted chronologically
    piv = returns_df.pivot(index="date", columns="symbol", values="daily_return").sort_index()
    dates = piv.index.to_numpy()
    all_symbols = np.array(piv.columns.tolist())
    matrix = piv.to_numpy(dtype=np.float64)

    n_dates = len(dates)
    snapshot_indices = list(range(window - 1, n_dates, step))
    # Ensure the final trading date is included if not already on the step grid
    if snapshot_indices[-1] != n_dates - 1:
        snapshot_indices.append(n_dates - 1)

    metrics_rows: list[dict[str, Any]] = []
    snapshots_dict: dict[str, Any] = {}
    excluded_incomplete_total = 0

    for end_idx in snapshot_indices:
        start_idx = end_idx - window + 1
        win_slice = matrix[start_idx : end_idx + 1]  # (window, n_all_symbols)

        # Require complete (60/60) finite observations and non-zero variance
        complete_mask = np.isfinite(win_slice).all(axis=0)
        stds = np.zeros(win_slice.shape[1], dtype=np.float64)
        stds[complete_mask] = np.std(win_slice[:, complete_mask], axis=0)
        eligible_mask = complete_mask & (stds > 1e-12)

        excluded_incomplete_total += int((~eligible_mask).sum())
        elig_symbols = all_symbols[eligible_mask].tolist()
        elig_data = win_slice[:, eligible_mask]

        corr_mat = np.corrcoef(elig_data, rowvar=False)
        # Guard numerical rounding slightly outside [-1, 1]
        corr_mat = np.clip(corr_mat, -1.0, 1.0)

        snap_date = str(dates[end_idx])
        win_start_date = str(dates[start_idx])

        m_row, subgraph = compute_network_metrics(
            corr_matrix=corr_mat,
            symbols=elig_symbols,
            company_meta=company_meta,
            threshold=threshold,
            top_n=top_n,
        )
        m_row_full = {
            "date": snap_date,
            "window_start_date": win_start_date,
            "window_days": window,
            **m_row,
        }
        metrics_rows.append(m_row_full)
        snapshots_dict[snap_date] = {
            "date": snap_date,
            "window_start_date": win_start_date,
            "window_days": window,
            "full_network_metrics": m_row,
            **subgraph,
        }

    metrics_df = pd.DataFrame(metrics_rows).sort_values("date").reset_index(drop=True)
    metrics_df.to_csv(GRAPH_METRICS_FILE, index=False)

    with open(GRAPH_SNAPSHOTS_FILE, "w", encoding="utf-8") as f:
        json.dump(snapshots_dict, f)

    summary = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "methodology": {
            "correlation_method": "Pearson correlation on daily simple returns",
            "rolling_window_days": window,
            "snapshot_step_days": step,
            "edge_threshold_abs_corr": threshold,
            "visualization_top_nodes": top_n,
            "eligibility_rule": "Stocks with complete (60/60) finite returns and non-zero variance in window; no forward-filling.",
            "disclaimer": (
                "Return correlation networks measure co-movement between stock returns. "
                "They do NOT prove investor herding, causation, or ownership relationships."
            ),
        },
        "coverage": {
            "total_snapshots": int(len(metrics_df)),
            "date_min": str(metrics_df["date"].min()),
            "date_max": str(metrics_df["date"].max()),
            "min_eligible_nodes": int(metrics_df["n_nodes"].min()),
            "max_eligible_nodes": int(metrics_df["n_nodes"].max()),
            "min_edges": int(metrics_df["n_edges"].min()),
            "max_edges": int(metrics_df["n_edges"].max()),
            "mean_density": float(metrics_df["density"].mean()),
            "mean_abs_corr": float(metrics_df["avg_abs_corr"].mean()),
            "mean_largest_component_pct": float(metrics_df["largest_component_pct"].mean()),
            "total_symbol_window_exclusions": excluded_incomplete_total,
        },
    }

    with open(GRAPH_SUMMARY_FILE, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    return summary


if __name__ == "__main__":
    res = run_graph_pipeline()
    print("=== Graph Analytics Pipeline Complete ===")
    print(json.dumps(res, indent=2))
