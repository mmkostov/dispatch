import uuid
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlmodel import Session, select

from app.db.models import DocumentType, ModelVersion
from app.infrastructure.providers.llm import get_llm_provider
from app.modules.classification.ml_engine import predict_with_model


@dataclass
class HybridClassificationOutcome:
    document_type: DocumentType | None
    predicted_label: str
    confidence: float
    probabilities: dict[str, float]
    classifier_source: str  # traditional_ml | llm | hybrid | manual
    model_version: str
    provider_mode: str
    tokens_input: int = 0
    tokens_output: int = 0
    estimated_cost_usd: Decimal = Decimal("0.0000")


def classify_document_hybrid(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    text: str,
) -> HybridClassificationOutcome:
    """
    Hybrid decision engine:
      1. Inspects active tenant document types and production traditional ML models.
      2. Runs traditional ML first when a production model artifact exists.
      3. Respects per-document-type strategy (traditional_ml_only, llm_only, hybrid, manual).
      4. Escalates ambiguous / low-confidence predictions to LLM provider.
    """
    doc_types = list(
        session.exec(
            select(DocumentType).where(
                DocumentType.tenant_id == tenant_id,
                DocumentType.is_active == True,  # noqa: E712
            )
        ).all()
    )
    if not doc_types:
        return HybridClassificationOutcome(
            document_type=None,
            predicted_label="unknown",
            confidence=0.0,
            probabilities={},
            classifier_source="manual",
            model_version="none",
            provider_mode="local",
        )

    slug_map = {dt.slug: dt for dt in doc_types}
    candidate_payload: list[dict[str, Any]] = [
        {
            "slug": dt.slug,
            "name": dt.name,
            "description": dt.description,
            "classification_examples": dt.classification_examples,
        }
        for dt in doc_types
    ]

    # Check if tenant has a production traditional ML classifier artifact
    prod_model = session.exec(
        select(ModelVersion).where(
            ModelVersion.tenant_id == tenant_id,
            ModelVersion.model_type == "traditional_ml",
            ModelVersion.stage == "production",
        )
    ).first()

    ml_label: str | None = None
    ml_conf: float = 0.0
    ml_probs: dict[str, float] = {}
    if prod_model and prod_model.artifact_uri and Path(prod_model.artifact_uri).exists():
        try:
            ml_label, ml_conf, ml_probs = predict_with_model(prod_model.artifact_uri, text)
            matched_dt = slug_map.get(ml_label)
            if matched_dt:
                if matched_dt.classification_strategy == "manual":
                    return HybridClassificationOutcome(
                        document_type=None,
                        predicted_label=ml_label,
                        confidence=ml_conf,
                        probabilities=ml_probs,
                        classifier_source="manual",
                        model_version=f"{prod_model.name}:{prod_model.version}",
                        provider_mode="local_ml",
                    )
                if (
                    matched_dt.classification_strategy == "traditional_ml_only"
                    or (
                        matched_dt.classification_strategy == "hybrid"
                        and ml_conf >= matched_dt.confidence_threshold
                    )
                ):
                    return HybridClassificationOutcome(
                        document_type=matched_dt,
                        predicted_label=ml_label,
                        confidence=ml_conf,
                        probabilities=ml_probs,
                        classifier_source="traditional_ml",
                        model_version=f"{prod_model.name}:{prod_model.version}",
                        provider_mode="local_ml",
                    )
        except Exception:
            pass

    # Escalate to LLM provider (hybrid fallback or llm_only)
    llm = get_llm_provider()
    llm_res = llm.classify(text, candidate_payload)
    matched_dt = slug_map.get(llm_res.label)

    source = "hybrid" if ml_label is not None else "llm"
    if matched_dt and matched_dt.classification_strategy == "manual":
        return HybridClassificationOutcome(
            document_type=None,
            predicted_label=llm_res.label,
            confidence=llm_res.confidence,
            probabilities=llm_res.probabilities,
            classifier_source="manual",
            model_version=llm_res.model,
            provider_mode=llm_res.provider_mode,
            tokens_input=llm_res.tokens_input,
            tokens_output=llm_res.tokens_output,
            estimated_cost_usd=llm_res.estimated_cost_usd,
        )

    return HybridClassificationOutcome(
        document_type=matched_dt,
        predicted_label=llm_res.label,
        confidence=llm_res.confidence,
        probabilities=llm_res.probabilities,
        classifier_source=source,
        model_version=llm_res.model,
        provider_mode=llm_res.provider_mode,
        tokens_input=llm_res.tokens_input,
        tokens_output=llm_res.tokens_output,
        estimated_cost_usd=llm_res.estimated_cost_usd,
    )
