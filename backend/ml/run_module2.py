"""End-to-end runner for Module 2: Feature Engineering, Regime Clustering, and Rolling Herding."""

import json
from datetime import datetime, timezone

import joblib

from .clustering import train_and_evaluate_regimes
from .config import (
    ARTIFACTS_DIR,
    FEATURE_COLUMNS,
    FEATURE_DEFINITIONS,
    FEATURES_FILE,
    GMM_MODEL_FILE,
    KMEANS_MODEL_FILE,
    MODEL_EVALUATION_FILE,
    MODEL_METADATA_FILE,
    N_CLUSTERS,
    RANDOM_STATE,
    REGIME_PREDICTIONS_FILE,
    ROLLING_HERDING_FILE,
    SCALER_FILE,
    TRAIN_SPLIT_RATIO,
)
from .features import build_feature_dataset
from .rolling_herding import compute_rolling_herding


def run() -> dict:
    """Execute Module 2 pipeline and save all models, datasets, and evaluation artifacts."""
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Feature engineering
    features_df, feature_stats = build_feature_dataset()
    features_out = features_df.copy()
    features_out["date"] = features_out["date"].dt.strftime("%Y-%m-%d")
    features_out.to_csv(FEATURES_FILE, index=False)

    # 2. Unsupervised regime clustering (K-Means & GMM)
    clustering_res = train_and_evaluate_regimes(features_df)
    clustering_res["predictions_df"].to_csv(REGIME_PREDICTIONS_FILE, index=False)

    joblib.dump(clustering_res["scaler"], SCALER_FILE)
    joblib.dump(clustering_res["kmeans"], KMEANS_MODEL_FILE)
    joblib.dump(clustering_res["gmm"], GMM_MODEL_FILE)

    with open(MODEL_EVALUATION_FILE, "w", encoding="utf-8") as f:
        json.dump(clustering_res["evaluation"], f, indent=2)

    # 3. Rolling 252-day Newey-West HAC CSAD herding analysis
    rolling_df, rolling_summary = compute_rolling_herding()
    rolling_df.to_csv(ROLLING_HERDING_FILE, index=False)

    # 4. Save comprehensive model metadata
    metadata = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "module": "Module 2 — Feature Engineering and ML Regime Detection",
        "disclaimer": (
            "Dispersion regimes (Low, Moderate, High Dispersion) describe cross-sectional "
            "return dispersion conditions only and are NOT herding labels. Herding evidence "
            "is tested separately via the Chang, Cheng & Khorana (2000) CSAD regression."
        ),
        "feature_columns": FEATURE_COLUMNS,
        "feature_definitions": FEATURE_DEFINITIONS,
        "feature_stats": feature_stats,
        "clustering_config": {
            "n_clusters": N_CLUSTERS,
            "train_split_ratio": TRAIN_SPLIT_RATIO,
            "random_state": RANDOM_STATE,
            "scaler": "StandardScaler (fit on training split only)",
            "models": {
                "kmeans": "KMeans(n_clusters=3, n_init=20, random_state=42)",
                "gmm": "GaussianMixture(n_components=3, covariance_type='full', n_init=10, random_state=42)",
            },
        },
        "split_info": clustering_res["evaluation"]["split"],
        "rolling_herding_summary": rolling_summary,
    }

    with open(MODEL_METADATA_FILE, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    return {
        "feature_stats": feature_stats,
        "evaluation": clustering_res["evaluation"],
        "rolling_herding_summary": rolling_summary,
    }


if __name__ == "__main__":
    result = run()
    print("=== Module 2 Pipeline Complete ===")
    print(json.dumps(result, indent=2))
