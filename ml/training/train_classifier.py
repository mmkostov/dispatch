"""Standalone CLI for training a Dispatch traditional ML document classifier."""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.modules.classification.ml_engine import detect_dataset_leakage, train_text_classifier


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Dispatch TF-IDF document classifier")
    parser.add_argument("--dataset", required=True, help="Path to JSON dataset file")
    parser.add_argument("--tenant-id", default="local", help="Tenant identifier")
    parser.add_argument("--model-name", default="dispatch-classifier", help="Model name")
    parser.add_argument("--version", default="v1", help="Model version tag")
    parser.add_argument(
        "--algorithm",
        default="tfidf_logreg",
        choices=["tfidf_logreg", "tfidf_svm"],
    )
    args = parser.parse_args()

    samples = json.loads(Path(args.dataset).read_text(encoding="utf-8"))
    leakage = detect_dataset_leakage(samples)
    if leakage:
        raise SystemExit(f"Dataset leakage detected: {leakage}")

    report = train_text_classifier(
        samples,
        tenant_id=args.tenant_id,
        model_name=args.model_name,
        version=args.version,
        algorithm=args.algorithm,
    )
    sys.stdout.write(json.dumps(report.__dict__, indent=2) + "\n")


if __name__ == "__main__":
    main()
