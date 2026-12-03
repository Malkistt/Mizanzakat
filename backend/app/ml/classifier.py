import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression

NUMERIC_FEATURES = ["penghasilan", "jumlah_tanggungan"]
CATEGORICAL_FEATURES = ["pekerjaan", "kondisi_rumah", "lokasi"]
TARGET_COL = "layak"


def build_preprocessor(numeric_features=None, categorical_features=None):
    num_cols = NUMERIC_FEATURES if numeric_features is None else numeric_features
    cat_cols = CATEGORICAL_FEATURES if categorical_features is None else categorical_features
    transformers = []
    if num_cols:
        transformers.append(("num", StandardScaler(), num_cols))
    if cat_cols:
        transformers.append(
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), cat_cols)
        )
    return ColumnTransformer(transformers=transformers)


def prepare_data(df: pd.DataFrame, sensitive_col: str = "lokasi"):
    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET_COL].astype(int)
    sensitive = df[sensitive_col].astype(str)

    return train_test_split(
        X, y, sensitive, test_size=0.25, random_state=42, stratify=y
    )


def train_baseline_model(
    X_train: pd.DataFrame,
    y_train: pd.Series,
    exclude_col: str | None = None,
) -> Pipeline:
    num_cols = [c for c in NUMERIC_FEATURES if c != exclude_col]
    cat_cols = [c for c in CATEGORICAL_FEATURES if c != exclude_col]
    preprocessor = build_preprocessor(num_cols, cat_cols)
    model = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("classifier", LogisticRegression(max_iter=1000, random_state=42)),
        ]
    )
    X_fit = X_train[num_cols + cat_cols] if exclude_col else X_train
    model.fit(X_fit, y_train)
    return model