"""Standalone CLI for evaluating a trained Dispatch classifier on a held-out test split."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from sklearn.metrics import classification_report, confusion_matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.modules.classification.ml_engine import (
    compute_classification_metrics,
    detect_dataset_leakage,
    predict_with_model,
)


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Dispatch classifier")
    parser.add_argument("--dataset", required=True, help="Path to JSON dataset file")
    parser.add_argument("--artifact", required=True, help="Path to .joblib model artifact")
    args = parser.parse_args()

    samples: list[dict[str, Any]] = json.loads(Path(args.dataset).read_text(encoding="utf-8"))
    leakage_warnings = detect_dataset_leakage(samples)
    train_samples = [s for s in samples if s.get("split") == "train"]
    test_samples = [s for s in samples if s.get("split") == "test"] or samples

    y_true: list[str] = []
    y_pred: list[str] = []
    failures: list[dict[str, Any]] = []

    for idx, sample in enumerate(test_samples):
        expected = str(sample["label"])
        predicted, confidence, _ = predict_with_model(args.artifact, str(sample["text"]))
        y_true.append(expected)
        y_pred.append(predicted)
        if predicted != expected:
            failures.append(
                {
                    "id": sample.get("id", f"test-{idx}"),
                    "expected": expected,
                    "predicted": predicted,
                    "confidence": confidence,
                    "language": sample.get("language", "unknown"),
                    "difficulty": sample.get("difficulty", "standard"),
                }
            )

    labels = sorted(set(y_true) | set(y_pred))
    summary = compute_classification_metrics(y_true, y_pred)
    per_class_raw = classification_report(
        y_true, y_pred, labels=labels, output_dict=True, zero_division=0
    )
    per_class = {
        label: {
            "precision": round(float(per_class_raw[label]["precision"]), 4),
            "recall": round(float(per_class_raw[label]["recall"]), 4),
            "f1": round(float(per_class_raw[label]["f1-score"]), 4),
            "support": int(per_class_raw[label]["support"]),
        }
        for label in labels
    }

    cm_raw = confusion_matrix(y_true, y_pred, labels=labels)
    cm = {
        true_label: {
            pred_label: int(cm_raw[i][j]) for j, pred_label in enumerate(labels)
        }
        for i, true_label in enumerate(labels)
    }

    report = {
        "dataset_note": "Synthetic benchmark dataset; real-world performance will differ.",
        "train_count": len(train_samples),
        "test_count": len(test_samples),
        "leakage_warnings": leakage_warnings,
        "summary": summary,
        "per_class": per_class,
        "confusion_matrix": cm,
        "failures": failures,
    }
    sys.stdout.write(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
