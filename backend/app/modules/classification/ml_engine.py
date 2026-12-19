import hashlib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from app.core.config import settings


@dataclass
class TrainingReport:
    artifact_path: str
    algorithm: str
    accuracy: float
    macro_f1: float
    precision: float
    recall: float
    cv_mean_f1: float
    sample_count: int
    classes: list[str]
    mlflow_run_id: str | None = None


def detect_dataset_leakage(
    samples: list[dict[str, Any]], similarity_threshold: float = 0.92
) -> list[str]:
    """Detect exact duplicates and near-duplicates across train/validation/test splits."""
    warnings: list[str] = []
    seen_hashes: dict[str, tuple[int, str]] = {}
    texts: list[str] = []
    splits: list[str] = []

    for idx, sample in enumerate(samples):
        text = str(sample.get("text", "")).strip()
        split = str(sample.get("split", "train"))
        norm = " ".join(text.lower().split())
        digest = hashlib.sha256(norm.encode("utf-8")).hexdigest()
        if digest in seen_hashes:
            prev_idx, prev_split = seen_hashes[digest]
            if prev_split != split:
                warnings.append(
                    f"Exact duplicate leakage between sample #{prev_idx} ({prev_split}) and #{idx} ({split})"
                )
            else:
                warnings.append(
                    f"Duplicate sample within {split} split: #{prev_idx} and #{idx}"
                )
        else:
            seen_hashes[digest] = (idx, split)
        texts.append(norm)
        splits.append(split)

    # Near-duplicate cross-split check via TF-IDF cosine similarity
    if len(texts) >= 2 and len(set(splits)) > 1:
        try:
            vec = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
            mat = vec.fit_transform(texts)
            sim = cosine_similarity(mat)
            n = len(texts)
            for i in range(n):
                for j in range(i + 1, n):
                    if splits[i] != splits[j] and sim[i, j] >= similarity_threshold:
                        warnings.append(
                            f"Near-duplicate cross-split leakage (sim={sim[i, j]:.2f}) between #{i} ({splits[i]}) and #{j} ({splits[j]})"
                        )
        except Exception:
            pass
    return warnings


def build_classifier_pipeline(algorithm: str = "tfidf_logreg") -> Pipeline:
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        max_features=15000,
        sublinear_tf=True,
    )
    if algorithm == "tfidf_svm":
        clf: Any = CalibratedClassifierCV(LinearSVC(random_state=42), cv=2)
    else:
        clf = LogisticRegression(max_iter=1000, random_state=42)
    return Pipeline([("tfidf", vectorizer), ("clf", clf)])


def train_text_classifier(
    samples: list[dict[str, Any]],
    *,
    tenant_id: str,
    model_name: str,
    version: str,
    algorithm: str = "tfidf_logreg",
) -> TrainingReport:
    valid_samples = [s for s in samples if s.get("text") and s.get("label")]
    texts = [str(s["text"]) for s in valid_samples]
    labels = [str(s["label"]) for s in valid_samples]
    unique_classes = sorted(set(labels))
    if len(unique_classes) < 2 or len(texts) < 4:
        raise ValueError("At least 4 labelled samples across 2 distinct classes are required to train a classifier.")

    # Respect explicit train/test splits when present so held-out test samples
    # are never seen during training or cross-validation.
    explicit_train = [s for s in valid_samples if s.get("split") == "train"]
    explicit_test = [s for s in valid_samples if s.get("split") == "test"]
    use_explicit_split = (
        len(explicit_train) >= 4
        and len(explicit_test) >= 2
        and len({str(s["label"]) for s in explicit_train}) >= 2
    )

    if use_explicit_split:
        x_train = [str(s["text"]) for s in explicit_train]
        y_train = [str(s["label"]) for s in explicit_train]
        x_test = [str(s["text"]) for s in explicit_test]
        y_test = [str(s["label"]) for s in explicit_test]
    else:
        min_class_count = min(labels.count(c) for c in unique_classes)
        if min_class_count >= 2 and len(texts) >= 6:
            x_train, x_test, y_train, y_test = train_test_split(
                texts, labels, test_size=0.30, random_state=42, stratify=labels
            )
        else:
            x_train, x_test, y_train, y_test = texts, texts, labels, labels

    pipeline = build_classifier_pipeline(algorithm)
    pipeline.fit(x_train, y_train)
    y_pred = pipeline.predict(x_test)

    acc = float(accuracy_score(y_test, y_pred))
    f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
    prec = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
    rec = float(recall_score(y_test, y_pred, average="macro", zero_division=0))

    cv_f1 = f1
    train_min_class = min(y_train.count(c) for c in set(y_train))
    if train_min_class >= 3:
        n_splits = min(5, train_min_class)
        skf = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
        try:
            scores = cross_val_score(
                build_classifier_pipeline(algorithm),
                x_train,
                y_train,
                cv=skf,
                scoring="f1_macro",
            )
            cv_f1 = float(np.mean(scores))
        except Exception:
            cv_f1 = f1

    # Save the model fitted strictly on the training split (never leaking held-out test data)
    model_dir = Path(settings.ML_MODELS_PATH) / tenant_id
    model_dir.mkdir(parents=True, exist_ok=True)
    artifact_path = str(model_dir / f"{model_name}_{version}.joblib")
    joblib.dump(pipeline, artifact_path)

    mlflow_run_id = _log_to_mlflow(
        experiment_name=f"dispatch-{tenant_id}",
        run_name=f"{model_name}-{version}",
        params={
            "algorithm": algorithm,
            "train_count": len(x_train),
            "test_count": len(x_test),
            "classes": ",".join(unique_classes),
        },
        metrics={"accuracy": acc, "macro_f1": f1, "precision": prec, "recall": rec, "cv_mean_f1": cv_f1},
    )

    return TrainingReport(
        artifact_path=artifact_path,
        algorithm=algorithm,
        accuracy=round(acc, 4),
        macro_f1=round(f1, 4),
        precision=round(prec, 4),
        recall=round(rec, 4),
        cv_mean_f1=round(cv_f1, 4),
        sample_count=len(texts),
        classes=unique_classes,
        mlflow_run_id=mlflow_run_id,
    )


def predict_with_model(artifact_path: str, text: str) -> tuple[str, float, dict[str, float]]:
    pipeline: Pipeline = joblib.load(artifact_path)
    probs_arr = pipeline.predict_proba([text])[0]
    classes = [str(c) for c in pipeline.classes_]
    prob_map = {cls: round(float(p), 4) for cls, p in zip(classes, probs_arr, strict=False)}
    best_idx = int(np.argmax(probs_arr))
    return classes[best_idx], round(float(probs_arr[best_idx]), 4), prob_map


def compute_classification_metrics(
    y_true: list[str], y_pred: list[str]
) -> dict[str, float]:
    if not y_true:
        return {"accuracy": 0.0, "macro_f1": 0.0, "precision": 0.0, "recall": 0.0}
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "precision": round(float(precision_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
    }


def compute_extraction_metrics(
    expected_items: list[dict[str, Any]], predicted_items: list[dict[str, Any]]
) -> dict[str, float]:
    total_fields = 0
    matched_fields = 0
    missing_fields = 0
    exact_docs = 0

    for exp, pred in zip(expected_items, predicted_items, strict=False):
        doc_exact = True
        for k, exp_val in exp.items():
            total_fields += 1
            pred_val = pred.get(k)
            if pred_val is None or pred_val == "":
                missing_fields += 1
                doc_exact = False
            elif str(pred_val).strip().lower() == str(exp_val).strip().lower():
                matched_fields += 1
            else:
                doc_exact = False
        if doc_exact:
            exact_docs += 1

    return {
        "field_accuracy": round(matched_fields / total_fields, 4) if total_fields else 0.0,
        "exact_match": round(exact_docs / len(expected_items), 4) if expected_items else 0.0,
        "missing_field_rate": round(missing_fields / total_fields, 4) if total_fields else 0.0,
    }


def _log_to_mlflow(
    experiment_name: str,
    run_name: str,
    params: dict[str, Any],
    metrics: dict[str, float],
) -> str | None:
    if settings.ENVIRONMENT == "test" or not settings.MLFLOW_TRACKING_URI:
        return None
    try:
        import socket
        from urllib.parse import urlparse

        parsed = urlparse(settings.MLFLOW_TRACKING_URI)
        if parsed.scheme in {"http", "https"} and parsed.hostname:
            port = parsed.port or (443 if parsed.scheme == "https" else 80)
            with socket.create_connection((parsed.hostname, port), timeout=1.0):
                pass

        import mlflow

        mlflow.set_tracking_uri(settings.MLFLOW_TRACKING_URI)
        mlflow.set_experiment(experiment_name)
        with mlflow.start_run(run_name=run_name) as run:
            mlflow.log_params(params)
            mlflow.log_metrics(metrics)
            return str(run.info.run_id)
    except Exception:
        # MLflow server may be offline; never block or crash training
        return None
