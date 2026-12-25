"""Phase 4: Offline SHAP KernelExplainer pipeline for the trained GMM dispersion model."""

import json
from datetime import datetime, timezone
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap

from .config import (
    ARTIFACTS_DIR,
    FEATURE_COLUMNS,
    FEATURE_DEFINITIONS,
    FEATURES_FILE,
    GMM_MODEL_FILE,
    MODEL_EVALUATION_FILE,
    RANDOM_STATE,
    REGIME_PREDICTIONS_FILE,
    SCALER_FILE,
    SHAP_BACKGROUND_PER_REGIME,
    SHAP_EXPLAIN_PER_REGIME,
    SHAP_EXPLANATIONS_FILE,
    SHAP_GLOBAL_IMPORTANCE_FILE,
    SHAP_NSAMPLES,
    SHAP_SUMMARY_FILE,
)

REGIME_ORDER = ["Low Dispersion", "Moderate Dispersion", "High Dispersion"]


def _stratified_sample(
    df: pd.DataFrame,
    regime_col: str,
    n_per_regime: int,
    seed: int,
    must_include_dates: list[str] | None = None,
) -> pd.DataFrame:
    """Select a deterministic, stratified sample across the three dispersion regimes."""
    parts = []
    for regime in REGIME_ORDER:
        sub = df[df[regime_col] == regime]
        take = min(n_per_regime, len(sub))
        if take > 0:
            parts.append(sub.sample(n=take, random_state=seed))
    sampled = pd.concat(parts, ignore_index=True)

    if must_include_dates:
        extra = df[df["date"].isin(must_include_dates)]
        sampled = pd.concat([sampled, extra], ignore_index=True)

    sampled = (
        sampled.drop_duplicates(subset=["date"])
        .sort_values("date")
        .reset_index(drop=True)
    )
    return sampled


def _normalize_shap_output(raw_shap: Any, n_obs: int, n_feat: int, n_classes: int) -> np.ndarray:
    """Normalize SHAP output across SHAP versions into shape (n_obs, n_features, n_classes)."""
    if isinstance(raw_shap, list):
        arr = np.stack([np.asarray(c, dtype=np.float64) for c in raw_shap], axis=-1)
    else:
        arr = np.asarray(raw_shap, dtype=np.float64)
        if arr.ndim == 2:
            arr = arr[:, :, np.newaxis]

    expected = (n_obs, n_feat, n_classes)
    if arr.shape != expected:
        raise ValueError(f"Unexpected SHAP array shape {arr.shape}, expected {expected}.")
    return arr


def run_shap_pipeline() -> dict[str, Any]:
    """Compute precomputed SHAP KernelExplainer attributions for GMM regime probabilities."""
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load saved scaler, GMM, features, and evaluation metadata (no retraining)
    scaler = joblib.load(SCALER_FILE)
    gmm = joblib.load(GMM_MODEL_FILE)
    features_df = pd.read_csv(FEATURES_FILE).sort_values("date").reset_index(drop=True)
    preds_df = pd.read_csv(REGIME_PREDICTIONS_FILE).sort_values("date").reset_index(drop=True)
    with open(MODEL_EVALUATION_FILE, "r", encoding="utf-8") as f:
        eval_data = json.load(f)

    # Map component ID -> regime name, then build column permutation to REGIME_ORDER
    raw_map: dict[str, str] = eval_data["gmm"]["label_mapping"]
    regime_to_comp = {regime: int(comp_id) for comp_id, regime in raw_map.items()}
    comp_order = [regime_to_comp[r] for r in REGIME_ORDER]

    # Merge features with train/test split and GMM regime labels
    merged = features_df[["date", *FEATURE_COLUMNS]].merge(
        preds_df[["date", "split", "gmm_cluster", "gmm_regime"]],
        on="date",
        how="inner",
    )

    train_df = merged[merged["split"] == "train"].reset_index(drop=True)
    test_df = merged[merged["split"] == "test"].reset_index(drop=True)

    # Deterministic training background & held-out test explanation samples
    bg_df = _stratified_sample(
        train_df,
        regime_col="gmm_regime",
        n_per_regime=SHAP_BACKGROUND_PER_REGIME,
        seed=RANDOM_STATE,
    )
    latest_test_date = str(test_df["date"].max())
    explain_df = _stratified_sample(
        test_df,
        regime_col="gmm_regime",
        n_per_regime=SHAP_EXPLAIN_PER_REGIME,
        seed=RANDOM_STATE,
        must_include_dates=[latest_test_date],
    )

    X_bg = bg_df[FEATURE_COLUMNS].to_numpy(dtype=np.float64)
    X_explain = explain_df[FEATURE_COLUMNS].to_numpy(dtype=np.float64)

    def predict_regime_probs(X_unscaled: np.ndarray) -> np.ndarray:
        """Accept unscaled features in FEATURE_COLUMNS order, scale, and return ordered regime probs."""
        X_arr = np.asarray(X_unscaled, dtype=np.float64)
        X_scaled = scaler.transform(X_arr)
        probs_raw = gmm.predict_proba(X_scaled)
        return probs_raw[:, comp_order]

    # Validate probability sums & regime label alignment
    pred_probs = predict_regime_probs(X_explain)
    max_prob_sum_err = float(np.max(np.abs(pred_probs.sum(axis=1) - 1.0)))
    if max_prob_sum_err > 1e-9:
        raise ValueError(f"Predicted probabilities do not sum to 1 (max err: {max_prob_sum_err}).")

    # 2. Run SHAP KernelExplainer with fixed seed
    np.random.seed(RANDOM_STATE)
    explainer = shap.KernelExplainer(predict_regime_probs, X_bg)
    raw_shap = explainer.shap_values(X_explain, nsamples=SHAP_NSAMPLES, silent=True)

    shap_arr = _normalize_shap_output(
        raw_shap,
        n_obs=len(X_explain),
        n_feat=len(FEATURE_COLUMNS),
        n_classes=len(REGIME_ORDER),
    )
    base_probs = np.asarray(explainer.expected_value, dtype=np.float64)

    # 3. Verify probability reconstruction: base_prob + sum(shap) == predicted_prob
    reconstructed = base_probs[np.newaxis, :] + shap_arr.sum(axis=1)
    abs_errors = np.abs(reconstructed - pred_probs)
    max_recon_err = float(np.max(abs_errors))
    mean_recon_err = float(np.mean(abs_errors))

    # 4. Global & regime-specific feature importance (mean |SHAP|)
    per_regime_mean_abs = np.mean(np.abs(shap_arr), axis=0)  # (n_features, 3)
    overall_mean_abs = np.mean(per_regime_mean_abs, axis=1)  # (n_features,)

    global_ranking = sorted(
        [
            {
                "feature": feat,
                "definition": FEATURE_DEFINITIONS[feat],
                "mean_abs_shap": round(float(overall_mean_abs[idx]), 6),
                "low_dispersion_importance": round(float(per_regime_mean_abs[idx, 0]), 6),
                "moderate_dispersion_importance": round(float(per_regime_mean_abs[idx, 1]), 6),
                "high_dispersion_importance": round(float(per_regime_mean_abs[idx, 2]), 6),
            }
            for idx, feat in enumerate(FEATURE_COLUMNS)
        ],
        key=lambda item: -item["mean_abs_shap"],
    )

    regime_importance: dict[str, list[dict[str, Any]]] = {}
    for c_idx, regime in enumerate(REGIME_ORDER):
        regime_importance[regime] = sorted(
            [
                {
                    "feature": feat,
                    "definition": FEATURE_DEFINITIONS[feat],
                    "mean_abs_shap": round(float(per_regime_mean_abs[f_idx, c_idx]), 6),
                }
                for f_idx, feat in enumerate(FEATURE_COLUMNS)
            ],
            key=lambda item: -item["mean_abs_shap"],
        )

    global_payload = {
        "overall": global_ranking,
        "by_regime": regime_importance,
    }
    with open(SHAP_GLOBAL_IMPORTANCE_FILE, "w", encoding="utf-8") as f:
        json.dump(global_payload, f, indent=2)

    # 5. Individual explanations keyed by date
    explanations_by_date: dict[str, Any] = {}
    for i in range(len(explain_df)):
        row_meta = explain_df.iloc[i]
        d_str = str(row_meta["date"])
        probs_dict = {
            REGIME_ORDER[c]: round(float(pred_probs[i, c]), 6)
            for c in range(len(REGIME_ORDER))
        }
        base_dict = {
            REGIME_ORDER[c]: round(float(base_probs[c]), 6)
            for c in range(len(REGIME_ORDER))
        }
        feat_items = [
            {
                "feature": feat,
                "definition": FEATURE_DEFINITIONS[feat],
                "value": round(float(X_explain[i, f_idx]), 6),
                "shap_contributions": {
                    "Low Dispersion": round(float(shap_arr[i, f_idx, 0]), 6),
                    "Moderate Dispersion": round(float(shap_arr[i, f_idx, 1]), 6),
                    "High Dispersion": round(float(shap_arr[i, f_idx, 2]), 6),
                },
            }
            for f_idx, feat in enumerate(FEATURE_COLUMNS)
        ]
        explanations_by_date[d_str] = {
            "date": d_str,
            "split": str(row_meta["split"]),
            "predicted_regime": str(row_meta["gmm_regime"]),
            "probabilities": probs_dict,
            "base_probabilities": base_dict,
            "features": feat_items,
        }

    explanations_payload = {
        "available_dates": sorted(explanations_by_date.keys()),
        "by_date": explanations_by_date,
    }
    with open(SHAP_EXPLANATIONS_FILE, "w", encoding="utf-8") as f:
        json.dump(explanations_payload, f)

    # 6. Summary JSON
    regime_counts_explained = {
        r: int((explain_df["gmm_regime"] == r).sum()) for r in REGIME_ORDER
    }
    summary = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "model_explained": "GaussianMixture (n_components=3, covariance_type='full') with StandardScaler",
        "component_to_regime_mapping": {str(k): v for k, v in raw_map.items()},
        "shap_settings": {
            "shap_version": shap.__version__,
            "explainer": "KernelExplainer",
            "nsamples": SHAP_NSAMPLES,
            "random_state": RANDOM_STATE,
        },
        "sampling": {
            "background_split": "train",
            "background_sample_size": int(len(bg_df)),
            "explained_split": "test",
            "explained_observations": int(len(explain_df)),
            "explained_date_min": str(explain_df["date"].min()),
            "explained_date_max": str(explain_df["date"].max()),
            "explained_regime_counts": regime_counts_explained,
        },
        "feature_columns": FEATURE_COLUMNS,
        "validation": {
            "max_probability_sum_error": max_prob_sum_err,
            "max_reconstruction_error": max_recon_err,
            "mean_reconstruction_error": mean_recon_err,
        },
        "disclaimer": (
            "SHAP attributions explain how features influenced the GMM's predicted dispersion-regime "
            "probabilities. They do NOT identify causes of investor herding or causal market drivers."
        ),
    }
    with open(SHAP_SUMMARY_FILE, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    return summary


if __name__ == "__main__":
    res = run_shap_pipeline()
    print("=== SHAP Explainability Pipeline Complete ===")
    print(json.dumps(res, indent=2))
