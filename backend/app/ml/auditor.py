import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix
from fairlearn.metrics import (
    MetricFrame,
    selection_rate,
    demographic_parity_difference,
    demographic_parity_ratio,
    equalized_odds_difference,
)


def evaluate_fairness(
    y_true, y_pred, sensitive_features, reference_group: str = None, monitored_group: str = None
) -> dict:
    y_true_arr = np.asarray(y_true)
    y_pred_arr = np.asarray(y_pred)
    s_series = pd.Series(sensitive_features).astype(str).reset_index(drop=True)

    acc = float(accuracy_score(y_true_arr, y_pred_arr))
    pos_rate = float(np.mean(y_pred_arr == 1))
    correct_count = int(np.sum(y_true_arr == y_pred_arr))
    total_count = int(len(y_true_arr))

    dp_diff = float(
        demographic_parity_difference(
            y_true_arr, y_pred_arr, sensitive_features=s_series
        )
    )
    try:
        eo_diff = float(
            equalized_odds_difference(
                y_true_arr, y_pred_arr, sensitive_features=s_series
            )
        )
    except Exception:
        eo_diff = dp_diff

    try:
        dp_ratio = float(
            demographic_parity_ratio(
                y_true_arr, y_pred_arr, sensitive_features=s_series
            )
        )
    except Exception:
        dp_ratio = 0.0

    metric_frame = MetricFrame(
        metrics={"selection_rate": selection_rate, "accuracy": accuracy_score},
        y_true=y_true_arr,
        y_pred=y_pred_arr,
        sensitive_features=s_series,
    )

    group_breakdown = {}
    tprs, fprs = [], []
    for group in s_series.unique():
        mask = (s_series == group).values
        yt_g = y_true_arr[mask]
        yp_g = y_pred_arr[mask]

        tn, fp, fn, tp = confusion_matrix(yt_g, yp_g, labels=[0, 1]).ravel()
        tpr = float(tp / (tp + fn)) if (tp + fn) > 0 else 0.0
        fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0
        tprs.append(tpr)
        fprs.append(fpr)

        row = metric_frame.by_group.loc[group]
        group_breakdown[str(group)] = {
            "selection_rate": round(float(row["selection_rate"]), 4),
            "accuracy": round(float(row["accuracy"]), 4),
            "tpr": round(tpr, 4),
            "fpr": round(fpr, 4),
        }

    # Hitung Disparate Impact khusus antara monitored_group / reference_group
    if reference_group and monitored_group and reference_group in group_breakdown and monitored_group in group_breakdown:
        r_ref = group_breakdown[reference_group]["selection_rate"]
        r_mon = group_breakdown[monitored_group]["selection_rate"]
        disparate_impact = round(r_mon / r_ref, 4) if r_ref > 0 else 0.0
    else:
        disparate_impact = round(dp_ratio, 4)

    tpr_diff = round(float(max(tprs) - min(tprs)), 4) if tprs else 0.0
    fpr_diff = round(float(max(fprs) - min(fprs)), 4) if fprs else 0.0
    is_biased = dp_diff > 0.10 or eo_diff > 0.10

    return {
        "accuracy": round(acc, 4),
        "positive_rate": round(pos_rate, 4),
        "correct_count": correct_count,
        "total_count": total_count,
        "demographic_parity_diff": round(dp_diff, 4),
        "demographic_parity_ratio": round(dp_ratio, 4),
        "disparate_impact": disparate_impact,
        "equalized_odds_diff": round(eo_diff, 4),
        "tpr_diff": tpr_diff,
        "fpr_diff": fpr_diff,
        "is_biased": is_biased,
        "group_metrics": group_breakdown,
    }