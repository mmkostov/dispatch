import json
import uuid
from pathlib import Path
from typing import Any

from sqlmodel import Session, select

from app.core.config import settings
from app.core.rbac import Role
from app.core.security import get_password_hash
from app.db.models import (
    Dataset,
    DocumentType,
    ExtractionSchema,
    Integration,
    Membership,
    Tenant,
    User,
    Workflow,
    WorkflowVersion,
    utcnow,
)
from app.modules.document_types.router import compile_fields_to_json_schema


def seed_initial_data(session: Session) -> dict[str, uuid.UUID]:
    """Idempotently seed the default administrator, organisation, and 3 configurable demo scenarios."""
    user = session.exec(
        select(User).where(User.email == str(settings.FIRST_SUPERUSER).lower())
    ).first()
    if not user:
        if not settings.FIRST_SUPERUSER_PASSWORD:
            raise RuntimeError(
                "FIRST_SUPERUSER_PASSWORD must be set in .env before seeding (run `make setup`)."
            )
        user = User(
            email=str(settings.FIRST_SUPERUSER).lower(),
            full_name="Dispatch Administrator",
            hashed_password=get_password_hash(settings.FIRST_SUPERUSER_PASSWORD),
            is_active=True,
            is_superuser=True,
        )
        session.add(user)
        session.flush()

    tenant = session.exec(
        select(Tenant).where(Tenant.slug == settings.FIRST_TENANT_SLUG)
    ).first()
    if not tenant:
        tenant = Tenant(
            name=settings.FIRST_TENANT_NAME,
            slug=settings.FIRST_TENANT_SLUG,
            retention_days=365,
        )
        session.add(tenant)
        session.flush()

    membership = session.exec(
        select(Membership).where(
            Membership.tenant_id == tenant.id, Membership.user_id == user.id
        )
    ).first()
    if not membership:
        session.add(
            Membership(
                tenant_id=tenant.id,
                user_id=user.id,
                role=Role.ADMINISTRATOR.value,
            )
        )
        session.flush()

    # Seed default connectors (Power Automate, CRM Webhook, Teams Notification)
    pa_integration = _ensure_integration(
        session,
        tenant_id=tenant.id,
        name="Power Automate — Supplier Invoice ERP Flow",
        connector_type="power_automate",
        endpoint_url="https://powerautomate.local/flows/supplier-invoice-validated",
        payload_template={
            "event": "invoice.validated",
            "execution_id": "{{execution_id}}",
            "data": {
                "invoice_number": "{{fields.invoice_number}}",
                "supplier": "{{fields.supplier_name}}",
                "amount": "{{fields.total_amount}}",
                "currency": "{{fields.currency}}",
            },
        },
    )
    crm_integration = _ensure_integration(
        session,
        tenant_id=tenant.id,
        name="CRM Ticket Routing Webhook",
        connector_type="webhook",
        endpoint_url="https://example.invalid/webhooks/crm-tickets",
        payload_template={
            "event": "customer_request.routed",
            "execution_id": "{{execution_id}}",
            "data": {
                "customer_name": "{{fields.customer_name}}",
                "department": "{{fields.department}}",
                "priority": "{{fields.priority}}",
                "summary": "{{fields.summary}}",
            },
        },
    )
    teams_integration = _ensure_integration(
        session,
        tenant_id=tenant.id,
        name="Microsoft Teams — Operations Channel",
        connector_type="microsoft_teams",
        endpoint_url="https://example.invalid/webhooks/teams-ops",
        payload_template={
            "event": "dispatch.notification",
            "execution_id": "{{execution_id}}",
            "data": "{{fields}}",
        },
    )

    # Scenario 1: Supplier Invoice Processing
    invoice_dt = _ensure_document_type_with_schema(
        session,
        tenant_id=tenant.id,
        user_id=user.id,
        slug="supplier-invoice",
        name="Supplier Invoice",
        description="Accounts payable supplier invoices (PDF, scanned images, multilingual EN/DE/BG).",
        examples=[
            {"text": "INVOICE Invoice Number INV-2026 Supplier Name Total Amount Currency EUR Due Date"},
            {"text": "RECHNUNG Gesamtbetrag MwSt Rechnungsnummer"},
            {"text": "ФАКТУРА Обща сума доставчик"},
        ],
        validation_rules=[
            {"type": "min_value", "field": "total_amount", "min": 0},
            {"type": "date_order", "start_field": "invoice_date", "end_field": "due_date"},
        ],
        fields=[
            {"name": "invoice_number", "type": "string", "required": True, "description": "Unique supplier invoice ID"},
            {"name": "supplier_name", "type": "string", "required": True, "description": "Vendor legal name"},
            {"name": "invoice_date", "type": "date", "required": True, "description": "Issue date (YYYY-MM-DD)"},
            {"name": "total_amount", "type": "decimal", "required": True, "description": "Gross invoice total"},
            {"name": "currency", "type": "enum", "required": True, "enum_values": ["EUR", "USD", "GBP", "BGN"]},
            {"name": "due_date", "type": "date", "required": False, "description": "Payment due date"},
            {"name": "line_items", "type": "array", "required": False, "item_type": "string"},
        ],
    )
    _ensure_published_workflow(
        session,
        tenant_id=tenant.id,
        user_id=user.id,
        document_type_id=invoice_dt.id,
        name="Supplier Invoice Approval & ERP Sync",
        description="Routes invoices over 1,000 EUR to human approval before triggering Power Automate ERP registration.",
        definition={
            "nodes": [
                {
                    "id": "trigger-1",
                    "type": "trigger",
                    "position": {"x": 280, "y": 20},
                    "data": {"label": "Invoice Processed", "config": {"event": "document.processed"}},
                },
                {
                    "id": "cond-1",
                    "type": "condition",
                    "position": {"x": 280, "y": 140},
                    "data": {
                        "label": "Amount > 1,000?",
                        "config": {"field": "total_amount", "operator": "gt", "value": 1000},
                    },
                },
                {
                    "id": "approval-1",
                    "type": "human_approval",
                    "position": {"x": 80, "y": 290},
                    "data": {
                        "label": "Finance Manager Approval",
                        "config": {
                            "title": "High-value supplier invoice approval",
                            "summary": "Invoice exceeds 1,000 threshold and requires finance sign-off.",
                        },
                    },
                },
                {
                    "id": "pa-1",
                    "type": "power_automate",
                    "position": {"x": 280, "y": 440},
                    "data": {
                        "label": "Register Invoice (Power Automate)",
                        "config": {"integration_id": str(pa_integration.id), "event": "invoice.validated"},
                    },
                },
                {
                    "id": "end-1",
                    "type": "end",
                    "position": {"x": 280, "y": 570},
                    "data": {"label": "Completed", "config": {"outcome": "registered"}},
                },
            ],
            "edges": [
                {"id": "e1", "source": "trigger-1", "target": "cond-1"},
                {"id": "e2", "source": "cond-1", "target": "approval-1", "sourceHandle": "true", "label": "true"},
                {"id": "e3", "source": "cond-1", "target": "pa-1", "sourceHandle": "false", "label": "false"},
                {"id": "e4", "source": "approval-1", "target": "pa-1", "sourceHandle": "approved", "label": "approved"},
                {"id": "e5", "source": "pa-1", "target": "end-1"},
            ],
        },
    )

    # Scenario 2: Customer Request Routing
    request_dt = _ensure_document_type_with_schema(
        session,
        tenant_id=tenant.id,
        user_id=user.id,
        slug="customer-request",
        name="Customer Request",
        description="Inbound customer support emails, forms, and service requests.",
        examples=[
            {"text": "Customer Name Customer Email Category Priority Department Summary support billing"},
        ],
        validation_rules=[],
        fields=[
            {"name": "customer_name", "type": "string", "required": True},
            {"name": "customer_email", "type": "string", "required": False},
            {"name": "category", "type": "string", "required": False},
            {"name": "priority", "type": "enum", "required": True, "enum_values": ["low", "medium", "high", "critical"]},
            {"name": "department", "type": "enum", "required": True, "enum_values": ["support", "finance", "engineering", "operations"]},
            {"name": "summary", "type": "string", "required": False},
        ],
    )
    _ensure_published_workflow(
        session,
        tenant_id=tenant.id,
        user_id=user.id,
        document_type_id=request_dt.id,
        name="Customer Request Department Routing",
        description="Classifies priority, notifies Teams for high-priority tickets, and dispatches CRM webhook.",
        definition={
            "nodes": [
                {
                    "id": "trigger-1",
                    "type": "trigger",
                    "position": {"x": 280, "y": 20},
                    "data": {"label": "Request Received", "config": {"event": "document.processed"}},
                },
                {
                    "id": "cond-1",
                    "type": "condition",
                    "position": {"x": 280, "y": 140},
                    "data": {
                        "label": "High Priority?",
                        "config": {"field": "priority", "operator": "in", "value": ["high", "critical"]},
                    },
                },
                {
                    "id": "notify-1",
                    "type": "notification",
                    "position": {"x": 90, "y": 280},
                    "data": {
                        "label": "Alert Teams Escalation",
                        "config": {"integration_id": str(teams_integration.id)},
                    },
                },
                {
                    "id": "api-1",
                    "type": "external_api",
                    "position": {"x": 280, "y": 420},
                    "data": {
                        "label": "Create CRM Ticket",
                        "config": {"integration_id": str(crm_integration.id)},
                    },
                },
                {
                    "id": "end-1",
                    "type": "end",
                    "position": {"x": 280, "y": 550},
                    "data": {"label": "Routed", "config": {"outcome": "routed"}},
                },
            ],
            "edges": [
                {"id": "e1", "source": "trigger-1", "target": "cond-1"},
                {"id": "e2", "source": "cond-1", "target": "notify-1", "sourceHandle": "true", "label": "true"},
                {"id": "e3", "source": "cond-1", "target": "api-1", "sourceHandle": "false", "label": "false"},
                {"id": "e4", "source": "notify-1", "target": "api-1"},
                {"id": "e5", "source": "api-1", "target": "end-1"},
            ],
        },
    )

    # Scenario 3: Contract Deadline Management
    contract_dt = _ensure_document_type_with_schema(
        session,
        tenant_id=tenant.id,
        user_id=user.id,
        slug="service-contract",
        name="Service Contract",
        description="Commercial agreements and MSAs requiring renewal deadline tracking.",
        examples=[
            {"text": "MASTER SERVICES AGREEMENT Contract Number Counterparty Effective Date Renewal Deadline Auto Renew"},
            {"text": "VERTRAG SERVICE AGREEMENT ДОГОВОР ЗА УСЛУГИ"},
        ],
        validation_rules=[
            {"type": "date_order", "start_field": "effective_date", "end_field": "renewal_deadline"},
        ],
        fields=[
            {"name": "contract_number", "type": "string", "required": True},
            {"name": "counterparty", "type": "string", "required": True},
            {"name": "effective_date", "type": "date", "required": False},
            {"name": "renewal_deadline", "type": "date", "required": True},
            {"name": "auto_renew", "type": "boolean", "required": False},
            {"name": "contract_value", "type": "decimal", "required": False},
        ],
    )
    _ensure_published_workflow(
        session,
        tenant_id=tenant.id,
        user_id=user.id,
        document_type_id=contract_dt.id,
        name="Contract Deadline Verification & Reminder",
        description="Verifies extracted contract renewal deadlines with legal before scheduling notifications.",
        definition={
            "nodes": [
                {
                    "id": "trigger-1",
                    "type": "trigger",
                    "position": {"x": 280, "y": 20},
                    "data": {"label": "Contract Analysed", "config": {"event": "document.processed"}},
                },
                {
                    "id": "approval-1",
                    "type": "human_approval",
                    "position": {"x": 280, "y": 150},
                    "data": {
                        "label": "Legal Deadline Verification",
                        "config": {
                            "title": "Verify contract renewal deadline",
                            "summary": "Confirm extracted renewal date and auto-renewal clause.",
                        },
                    },
                },
                {
                    "id": "delay-1",
                    "type": "delay",
                    "position": {"x": 280, "y": 290},
                    "data": {"label": "Schedule Pre-Renewal Reminder", "config": {"delay_seconds": 0}},
                },
                {
                    "id": "notify-1",
                    "type": "notification",
                    "position": {"x": 280, "y": 420},
                    "data": {
                        "label": "Send Deadline Notification",
                        "config": {"integration_id": str(teams_integration.id)},
                    },
                },
                {
                    "id": "end-1",
                    "type": "end",
                    "position": {"x": 280, "y": 550},
                    "data": {"label": "Tracked", "config": {"outcome": "tracked"}},
                },
            ],
            "edges": [
                {"id": "e1", "source": "trigger-1", "target": "approval-1"},
                {"id": "e2", "source": "approval-1", "target": "delay-1", "sourceHandle": "approved", "label": "approved"},
                {"id": "e3", "source": "delay-1", "target": "notify-1"},
                {"id": "e4", "source": "notify-1", "target": "end-1"},
            ],
        },
    )

    # Seed baseline evaluation dataset if none exists
    existing_ds = session.exec(
        select(Dataset).where(Dataset.tenant_id == tenant.id)
    ).first()
    if not existing_ds:
        dataset_path = Path(__file__).resolve().parents[3] / "ml" / "datasets" / "synthetic_business_docs.json"
        if dataset_path.exists():
            samples = json.loads(dataset_path.read_text(encoding="utf-8"))
        else:
            samples = [
                {
                    "split": "train",
                    "label": "supplier-invoice",
                    "text": "INVOICE Invoice Number: INV-100 Supplier Name: Acme GmbH Total Amount: 1200.00 Currency: EUR",
                },
                {
                    "split": "train",
                    "label": "customer-request",
                    "text": "Customer Name: Jane Doe Priority: high Department: support Summary: Login issue",
                },
                {
                    "split": "train",
                    "label": "service-contract",
                    "text": "MASTER SERVICES AGREEMENT Contract Number: MSA-1 Counterparty: CloudCorp Renewal Deadline: 2027-01-01",
                },
                {
                    "split": "test",
                    "label": "supplier-invoice",
                    "text": "INVOICE Invoice Number: INV-101 Supplier Name: Beta Ltd Total Amount: 500.00 Currency: EUR",
                },
            ]
        session.add(
            Dataset(
                tenant_id=tenant.id,
                name="Multilingual Business Documents Baseline (EN/DE/BG)",
                description="Synthetic labelled dataset spanning supplier invoices, customer requests, and service contracts.",
                dataset_type="evaluation",
                samples_json=samples,
                sample_count=len(samples),
                leakage_checked=True,
                leakage_warnings=[],
                created_by=user.id,
            )
        )

    session.commit()
    return {"user_id": user.id, "tenant_id": tenant.id}


def _ensure_integration(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    name: str,
    connector_type: str,
    endpoint_url: str,
    payload_template: dict[str, Any],
) -> Integration:
    existing = session.exec(
        select(Integration).where(
            Integration.tenant_id == tenant_id, Integration.name == name
        )
    ).first()
    if existing:
        return existing
    row = Integration(
        tenant_id=tenant_id,
        name=name,
        connector_type=connector_type,
        endpoint_url=endpoint_url,
        http_method="POST",
        auth_type="none",
        payload_template=payload_template,
    )
    session.add(row)
    session.flush()
    return row


def _ensure_document_type_with_schema(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    user_id: uuid.UUID,
    slug: str,
    name: str,
    description: str,
    examples: list[dict[str, Any]],
    validation_rules: list[dict[str, Any]],
    fields: list[dict[str, Any]],
) -> DocumentType:
    existing = session.exec(
        select(DocumentType).where(
            DocumentType.tenant_id == tenant_id, DocumentType.slug == slug
        )
    ).first()
    if existing:
        return existing
    dt = DocumentType(
        tenant_id=tenant_id,
        name=name,
        slug=slug,
        description=description,
        classification_strategy="hybrid",
        confidence_threshold=0.75,
        classification_examples=examples,
        validation_rules=validation_rules,
    )
    session.add(dt)
    session.flush()

    schema = ExtractionSchema(
        tenant_id=tenant_id,
        document_type_id=dt.id,
        name=f"{name} Schema",
        version=1,
        status="published",
        fields_definition=fields,
        json_schema=compile_fields_to_json_schema(fields, title=f"{name} Schema"),
        created_by=user_id,
        published_at=utcnow(),
    )
    session.add(schema)
    session.flush()
    dt.active_schema_id = schema.id
    session.add(dt)
    session.flush()
    return dt


def _ensure_published_workflow(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    user_id: uuid.UUID,
    document_type_id: uuid.UUID,
    name: str,
    description: str,
    definition: dict[str, Any],
) -> Workflow:
    existing = session.exec(
        select(Workflow).where(
            Workflow.tenant_id == tenant_id, Workflow.name == name
        )
    ).first()
    if existing:
        return existing
    wf = Workflow(
        tenant_id=tenant_id,
        name=name,
        description=description,
        document_type_id=document_type_id,
        trigger_event="document.processed",
        status="published",
        active_version=1,
        draft_definition=definition,
        retry_policy={"max_retries": 3, "backoff_seconds": 5, "jitter": True},
        created_by=user_id,
    )
    session.add(wf)
    session.flush()
    session.add(
        WorkflowVersion(
            tenant_id=tenant_id,
            workflow_id=wf.id,
            version_number=1,
            definition_json=definition,
            published_by=user_id,
        )
    )
    session.flush()
    return wf
