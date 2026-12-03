import io
import numpy as np
import pandas as pd
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import StreamingResponse
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression

from app.schemas.zakat_schema import MustahikInput
from app.ml.classifier import (
    prepare_data,
    train_baseline_model,
    NUMERIC_FEATURES,
    CATEGORICAL_FEATURES,
    TARGET_COL,
)
from app.ml.auditor import evaluate_fairness
from app.ml.debiaser import train_debiased_model, predict_debiased

router = APIRouter(prefix="/api", tags=["Audit & Mitigasi Bias Zakat"])

ACTIVE_MODELS = {
    "baseline": None,
    "preprocessor": None,
    "debiased": None,
    "mitigation_method": "reweighing",
}

REQUIRED_COLUMNS = set(NUMERIC_FEATURES + CATEGORICAL_FEATURES + [TARGET_COL])

COLUMN_ALIASES = {
    "penghasilan_bulanan_rp": "penghasilan",
    "tanggungan": "jumlah_tanggungan",
    "wilayah": "lokasi",
    "status_kelayakan_mustahik": "layak",
}


def train_without_sensitive_model(X_train, y_train, sensitive_col):
    num_cols = [c for c in NUMERIC_FEATURES if c != sensitive_col]
    cat_cols = [c for c in CATEGORICAL_FEATURES if c != sensitive_col]
    prep = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), num_cols),
            ("cat", OneHotEncoder(handle_unknown="ignore"), cat_cols),
        ]
    )
    model = Pipeline(
        [
            ("prep", prep),
            ("clf", LogisticRegression(max_iter=1000, random_state=42)),
        ]
    )
    model.fit(X_train[num_cols + cat_cols], y_train)
    return model, num_cols + cat_cols


@router.post("/audit-mitigate")
async def audit_and_mitigate(
    file: UploadFile = File(...),
    sensitive_col: str = Form("lokasi"),
    mitigation_method: str = Form("reweighing"),
    constraint_type: str = Form("demographic_parity"),
):
    filename = file.filename.lower()
    if not (filename.endswith(".csv") or filename.endswith(".xlsx")):
        raise HTTPException(
            status_code=400, detail="File harus berformat .csv atau .xlsx"
        )

    content = await file.read()
    try:
        if filename.endswith(".xlsx"):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Gagal membaca file: {str(e)}")

    df.columns = [col.strip().lower() for col in df.columns]
    df = df.rename(columns=COLUMN_ALIASES)

    missing_cols = REQUIRED_COLUMNS - set(df.columns)
    if missing_cols:
        raise HTTPException(
            status_code=400,
            detail=f"Kolom wajib tidak ditemukan pada file: {sorted(list(missing_cols))}",
        )

    if sensitive_col not in df.columns:
        raise HTTPException(
            status_code=400,
            detail=f"Atribut sensitif '{sensitive_col}' tidak ada di dataset.",
        )

    raw_rows = int(len(df))

    # Konversi otomatis label teks ("Layak" / "Tidak Layak") menjadi 1 / 0 (mendukung Pandas StringDtype & object)
    if not pd.api.types.is_numeric_dtype(df[TARGET_COL]):
        df[TARGET_COL] = (
            df[TARGET_COL]
            .astype(str)
            .str.strip()
            .str.lower()
            .map({"layak": 1, "tidak layak": 0, "1": 1, "0": 0})
        )

    df = df.dropna(subset=list(REQUIRED_COLUMNS))
    total_rows = int(len(df))
    dropped_rows = raw_rows - total_rows

    if total_rows < 20:
        raise HTTPException(
            status_code=400, detail="Jumlah baris data valid terlalu sedikit (minimal 20)."
        )

    # Tentukan kelompok acuan (reference_group) & dipantau (monitored_group)
    group_counts_series = df[sensitive_col].astype(str).value_counts()
    group_counts = {str(k): int(v) for k, v in group_counts_series.items()}
    groups_sorted = list(group_counts.keys())

    if "Perkotaan" in group_counts and "Perdesaan" in group_counts:
        reference_group, monitored_group = "Perkotaan", "Perdesaan"
    elif "Kota" in group_counts and "Desa" in group_counts:
        reference_group, monitored_group = "Kota", "Desa"
    else:
        reference_group = groups_sorted[0]
        monitored_group = groups_sorted[1] if len(groups_sorted) > 1 else groups_sorted[0]

    # 1. Split data
    X_train, X_test, y_train, y_test, s_train, s_test = prepare_data(df, sensitive_col)

    # 2. Model baseline & audit awal
    baseline_model = train_baseline_model(X_train, y_train)
    y_pred_before = baseline_model.predict(X_test)
    before_metrics = evaluate_fairness(
        y_test, y_pred_before, s_test, reference_group, monitored_group
    )

    # 3. Mitigasi bias & evaluasi ulang
    preprocessor, debiased_model, mitigation_details = train_debiased_model(
        X_train,
        y_train,
        s_train,
        mitigation_method=mitigation_method,
        constraint_type=constraint_type,
    )
    y_pred_after = predict_debiased(preprocessor, debiased_model, X_test)
    after_metrics = evaluate_fairness(
        y_test, y_pred_after, s_test, reference_group, monitored_group
    )

    # 4. Model pembanding tanpa atribut sensitif ("Fairness through unawareness")
    nosens_model, nosens_cols = train_without_sensitive_model(
        X_train, y_train, sensitive_col
    )
    y_pred_nosens = nosens_model.predict(X_test[nosens_cols])
    without_sensitive_metrics = evaluate_fairness(
        y_test, y_pred_nosens, s_test, reference_group, monitored_group
    )

    ACTIVE_MODELS["baseline"] = baseline_model
    ACTIVE_MODELS["preprocessor"] = preprocessor
    ACTIVE_MODELS["debiased"] = debiased_model
    ACTIVE_MODELS["mitigation_method"] = mitigation_method

    categories = {
        col: sorted(df[col].astype(str).unique().tolist())
        for col in CATEGORICAL_FEATURES
    }

    return {
        "status": "success",
        "dataset_summary": {
            "filename": file.filename,
            "raw_rows": raw_rows,
            "dropped_rows": dropped_rows,
            "total_rows": total_rows,
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "features": NUMERIC_FEATURES + CATEGORICAL_FEATURES,
            "numeric_features": NUMERIC_FEATURES,
            "categorical_features": CATEGORICAL_FEATURES,
            "sensitive_attribute": sensitive_col,
            "reference_group": reference_group,
            "monitored_group": monitored_group,
            "group_counts": group_counts,
            "categories": categories,
            "mitigation_method": mitigation_method,
            "constraint_type": constraint_type,
        },
        "mitigation_details": mitigation_details,
        "before_mitigation": before_metrics,
        "after_mitigation": after_metrics,
        "without_sensitive": without_sensitive_metrics,
    }


@router.post("/predict-single")
def predict_single_mustahik(data: MustahikInput):
    if ACTIVE_MODELS["baseline"] is None or ACTIVE_MODELS["debiased"] is None:
        raise HTTPException(
            status_code=400,
            detail="Belum ada model yang dilatih. Unggah dataset terlebih dahulu.",
        )

    input_df = pd.DataFrame([data.model_dump()])

    pred_before = int(ACTIVE_MODELS["baseline"].predict(input_df)[0])
    prob_before = float(ACTIVE_MODELS["baseline"].predict_proba(input_df)[0][1])

    X_trans = ACTIVE_MODELS["preprocessor"].transform(input_df)
    debiased_model = ACTIVE_MODELS["debiased"]
    pred_after = int(debiased_model.predict(X_trans)[0])

    if hasattr(debiased_model, "predict_proba"):
        prob_after = float(debiased_model.predict_proba(X_trans)[0][1])
    elif hasattr(debiased_model, "_pmf_predict"):
        prob_after = float(debiased_model._pmf_predict(X_trans)[0][1])
    else:
        prob_after = float(pred_after)

    return {
        "status": "success",
        "input": data.model_dump(),
        "prediction_before_mitigation": "Layak" if pred_before == 1 else "Tidak Layak",
        "probability_before_mitigation": round(prob_before, 4),
        "prediction_after_mitigation": "Layak" if pred_after == 1 else "Tidak Layak",
        "probability_after_mitigation": round(prob_after, 4),
        "decision_changed": pred_before != pred_after,
    }


@router.get("/sample-dataset")
def download_sample_dataset():
    np.random.seed(42)
    n = 300
    lokasi = np.random.choice(["Kota", "Desa"], size=n, p=[0.5, 0.5])
    penghasilan = np.random.randint(500000, 4500000, size=n)
    tanggungan = np.random.randint(1, 7, size=n)
    pekerjaan = np.random.choice(
        ["Tidak Bekerja", "Buruh Harian", "Pedagang Kecil", "Karyawan"], size=n
    )
    kondisi_rumah = np.random.choice(
        ["Tidak Layak", "Semi Permanen", "Permanen"], size=n
    )

    skor = (
        (penghasilan < 2200000).astype(int) * 2
        + (tanggungan >= 3).astype(int) * 1
        + (kondisi_rumah == "Tidak Layak").astype(int) * 2
        + (lokasi == "Kota").astype(int) * 2
    )
    layak = (skor >= 4).astype(int)

    df_sample = pd.DataFrame(
        {
            "penghasilan": penghasilan,
            "jumlah_tanggungan": tanggungan,
            "pekerjaan": pekerjaan,
            "kondisi_rumah": kondisi_rumah,
            "lokasi": lokasi,
            "layak": layak,
        }
    )

    stream = io.StringIO()
    df_sample.to_csv(stream, index=False)
    response = StreamingResponse(iter([stream.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = (
        "attachment; filename=sample_mustahik_zakat.csv"
    )
    return response