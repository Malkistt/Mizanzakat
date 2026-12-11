import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from fairlearn.reductions import ExponentiatedGradient, DemographicParity, EqualizedOdds
from app.ml.classifier import build_preprocessor


def compute_reweighing_details(y_train: pd.Series, sensitive_train: pd.Series):
    """Menghitung bobot sampel Reweighing sekaligus rincian tabel untuk frontend."""
    df_w = pd.DataFrame(
        {"y": y_train.astype(int).values, "a": sensitive_train.astype(str).values}
    )
    n_total = len(df_w)
    weights = np.ones(n_total)
    groups = sorted(df_w["a"].unique().tolist())
    weight_rows = []

    for a_val in groups:
        n_g = int((df_w["a"] == a_val).sum())
        p_a = n_g / n_total
        for y_val in [0, 1]:
            n_y = int((df_w["y"] == y_val).sum())
            p_y = n_y / n_total
            mask = (df_w["a"] == a_val) & (df_w["y"] == y_val)
            n_gy = int(mask.sum())
            p_ay = n_gy / n_total
            w_val = float((p_a * p_y) / p_ay) if p_ay > 0 else 1.0
            if p_ay > 0:
                weights[mask] = w_val
            weight_rows.append(
                {
                    "group": a_val,
                    "label": int(y_val),
                    "group_count": n_g,
                    "label_count": n_y,
                    "cell_count": n_gy,
                    "weight": round(w_val, 4),
                }
            )

    details = {
        "n_train": int(n_total),
        "groups": groups,
        "weights": weight_rows,
    }
    return weights, details


def train_debiased_model(
    X_train: pd.DataFrame,
    y_train: pd.Series,
    sensitive_train: pd.Series,
    mitigation_method: str = "reweighing",
    constraint_type: str = "demographic_parity",
):
    preprocessor = build_preprocessor()
    X_train_transformed = preprocessor.fit_transform(X_train)
    base_estimator = LogisticRegression(max_iter=1000, random_state=42)

    sample_weights, rw_details = compute_reweighing_details(y_train, sensitive_train)
    mitigation_details = {
        "reweighing": rw_details,
        "eg_active_predictors": 0,
    }

    if mitigation_method == "reweighing":
        base_estimator.fit(X_train_transformed, y_train, sample_weight=sample_weights)
        return preprocessor, base_estimator, mitigation_details

    if constraint_type == "equalized_odds":
        constraint = EqualizedOdds(difference_bound=0.01)
    else:
        constraint = DemographicParity(difference_bound=0.01)

    mitigator = ExponentiatedGradient(
        estimator=base_estimator,
        constraints=constraint,
        eps=0.005,
        max_iter=100,
    )
    mitigator.fit(X_train_transformed, y_train, sensitive_features=sensitive_train)

    if hasattr(mitigator, "weights_"):
        mitigation_details["eg_active_predictors"] = int((mitigator.weights_ > 0).sum())

    return preprocessor, mitigator, mitigation_details


def predict_debiased(preprocessor, mitigator, X: pd.DataFrame):
    X_transformed = preprocessor.transform(X)
    if isinstance(mitigator, ExponentiatedGradient):
        return mitigator.predict(X_transformed, random_state=42)
    return mitigator.predict(X_transformed)