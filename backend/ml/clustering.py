"""Unsupervised dispersion regime clustering (K-Means and GMM) with chronological split."""

from typing import Any

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.mixture import GaussianMixture
from sklearn.preprocessing import StandardScaler

from .config import FEATURE_COLUMNS, N_CLUSTERS, RANDOM_STATE, TRAIN_SPLIT_RATIO

REGIME_LABELS = ["Low Dispersion", "Moderate Dispersion", "High Dispersion"]


def _build_label_mapping(train_df: pd.DataFrame, train_clusters: np.ndarray) -> dict[int, str]:
    """Map numeric cluster IDs to dispersion regime names using training CSAD means only."""
    tmp = pd.DataFrame({"cluster": train_clusters, "csad": train_df["csad"].values})
    ordered_clusters = (
        tmp.groupby("cluster")["csad"].mean().sort_values(ascending=True).index.tolist()
    )
    return {int(cid): REGIME_LABELS[idx] for idx, cid in enumerate(ordered_clusters)}


def _evaluate_split(
    X_scaled: np.ndarray,
    df_split: pd.DataFrame,
    clusters: np.ndarray,
    label_map: dict[int, str],
) -> dict[str, Any]:
    """Compute internal clustering metrics and per-cluster dispersion summaries."""
    unique_clusters = np.unique(clusters)
    if len(unique_clusters) > 1:
        sil = float(silhouette_score(X_scaled, clusters))
        ch = float(calinski_harabasz_score(X_scaled, clusters))
        db = float(davies_bouldin_score(X_scaled, clusters))
    else:
        sil, ch, db = None, None, None

    summary_df = pd.DataFrame(
        {
            "cluster": clusters,
            "csad": df_split["csad"].values,
            "cssd": df_split["cssd"].values,
            "abs_market_return": df_split["abs_market_return"].values,
        }
    )

    cluster_profiles = {}
    for cid in sorted(label_map.keys()):
        sub = summary_df[summary_df["cluster"] == cid]
        regime = label_map[cid]
        cluster_profiles[regime] = {
            "cluster_id": int(cid),
            "count": int(len(sub)),
            "share_pct": float(len(sub) / len(summary_df) * 100.0),
            "mean_csad": float(sub["csad"].mean()) if len(sub) > 0 else None,
            "mean_cssd": float(sub["cssd"].mean()) if len(sub) > 0 else None,
            "mean_abs_market_return": float(sub["abs_market_return"].mean()) if len(sub) > 0 else None,
        }

    return {
        "n_observations": int(len(df_split)),
        "internal_metrics": {
            "silhouette_score": sil,
            "calinski_harabasz_score": ch,
            "davies_bouldin_score": db,
        },
        "cluster_profiles": cluster_profiles,
    }


def train_and_evaluate_regimes(
    features_df: pd.DataFrame,
    train_ratio: float = TRAIN_SPLIT_RATIO,
    n_clusters: int = N_CLUSTERS,
    random_state: int = RANDOM_STATE,
) -> dict[str, Any]:
    """Fit scaler, K-Means, and GMM on chronological training split and evaluate on test."""
    df = features_df.sort_values("date").reset_index(drop=True)
    split_idx = int(len(df) * train_ratio)

    train_df = df.iloc[:split_idx].copy().reset_index(drop=True)
    test_df = df.iloc[split_idx:].copy().reset_index(drop=True)

    if train_df["date"].max() >= test_df["date"].min():
        raise ValueError("Chronological split overlap detected between train and test.")

    X_train = train_df[FEATURE_COLUMNS].to_numpy(dtype=np.float64)
    X_test = test_df[FEATURE_COLUMNS].to_numpy(dtype=np.float64)

    # Fit scaler strictly on training period
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    # 1. K-Means
    kmeans = KMeans(n_clusters=n_clusters, n_init=20, random_state=random_state)
    km_train_clusters = kmeans.fit_predict(X_train_scaled)
    km_test_clusters = kmeans.predict(X_test_scaled)
    km_label_map = _build_label_mapping(train_df, km_train_clusters)

    # 2. Gaussian Mixture Model (GMM)
    gmm = GaussianMixture(
        n_components=n_clusters,
        covariance_type="full",
        n_init=10,
        random_state=random_state,
    )
    gmm.fit(X_train_scaled)
    gmm_train_clusters = gmm.predict(X_train_scaled)
    gmm_test_clusters = gmm.predict(X_test_scaled)
    gmm_label_map = _build_label_mapping(train_df, gmm_train_clusters)

    # Combine predictions for train + test
    pred_train = pd.DataFrame(
        {
            "date": train_df["date"].dt.strftime("%Y-%m-%d"),
            "split": "train",
            "csad": train_df["csad"],
            "cssd": train_df["cssd"],
            "abs_market_return": train_df["abs_market_return"],
            "kmeans_cluster": km_train_clusters,
            "kmeans_regime": [km_label_map[int(c)] for c in km_train_clusters],
            "gmm_cluster": gmm_train_clusters,
            "gmm_regime": [gmm_label_map[int(c)] for c in gmm_train_clusters],
        }
    )
    pred_test = pd.DataFrame(
        {
            "date": test_df["date"].dt.strftime("%Y-%m-%d"),
            "split": "test",
            "csad": test_df["csad"],
            "cssd": test_df["cssd"],
            "abs_market_return": test_df["abs_market_return"],
            "kmeans_cluster": km_test_clusters,
            "kmeans_regime": [km_label_map[int(c)] for c in km_test_clusters],
            "gmm_cluster": gmm_test_clusters,
            "gmm_regime": [gmm_label_map[int(c)] for c in gmm_test_clusters],
        }
    )
    predictions_df = pd.concat([pred_train, pred_test], ignore_index=True)

    evaluation = {
        "split": {
            "train_ratio": train_ratio,
            "train_rows": int(len(train_df)),
            "train_date_min": train_df["date"].min().strftime("%Y-%m-%d"),
            "train_date_max": train_df["date"].max().strftime("%Y-%m-%d"),
            "test_rows": int(len(test_df)),
            "test_date_min": test_df["date"].min().strftime("%Y-%m-%d"),
            "test_date_max": test_df["date"].max().strftime("%Y-%m-%d"),
        },
        "metric_definitions": {
            "silhouette_score": "Mean intra-cluster vs nearest-cluster distance in [-1, 1]; higher indicates tighter, better-separated clusters.",
            "calinski_harabasz_score": "Ratio of between-cluster to within-cluster dispersion; higher indicates denser, better-separated clusters.",
            "davies_bouldin_score": "Average similarity ratio of each cluster with its most similar cluster; lower indicates better separation.",
        },
        "kmeans": {
            "label_mapping": {str(k): v for k, v in km_label_map.items()},
            "train": _evaluate_split(X_train_scaled, train_df, km_train_clusters, km_label_map),
            "test": _evaluate_split(X_test_scaled, test_df, km_test_clusters, km_label_map),
        },
        "gmm": {
            "label_mapping": {str(k): v for k, v in gmm_label_map.items()},
            "train": _evaluate_split(X_train_scaled, train_df, gmm_train_clusters, gmm_label_map),
            "test": _evaluate_split(X_test_scaled, test_df, gmm_test_clusters, gmm_label_map),
        },
    }

    return {
        "scaler": scaler,
        "kmeans": kmeans,
        "gmm": gmm,
        "predictions_df": predictions_df,
        "evaluation": evaluation,
    }
