"""Standalone CLI for evaluating a trained Dispatch classifier on a held-out test split."""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.modules.classification.ml_engine import compute_classification_metrics, predict_with_model


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Dispatch classifier")
    parser.add_argument("--dataset", required=True, help="Path to JSON dataset file")
    parser.add_argument("--artifact", required=True, help="Path to .joblib model artifact")
    args = parser.parse_args()

    samples = json.loads(Path(args.dataset).read_text(encoding="utf-8"))
    test_samples = [s for s in samples if s.get("split") == "test"] or samples
    y_true = [str(s["label"]) for s in test_samples]
    y_pred = [predict_with_model(args.artifact, str(s["text"]))[0] for s in test_samples]
    metrics = compute_classification_metrics(y_true, y_pred)
    sys.stdout.write(json.dumps(metrics, indent=2) + "\n")


if __name__ == "__main__":
    main()
