import pytest

from app.core.security import redact_pii, validate_egress_url
from app.modules.classification.ml_engine import detect_dataset_leakage
from app.modules.document_types.router import compile_fields_to_json_schema
from app.modules.extraction.validator import validate_extracted_payload
from app.modules.workflows.engine import (
    evaluate_condition_rule,
    simulate_workflow_dry_run,
    validate_workflow_dag,
)


def test_compile_all_nine_field_types_to_json_schema() -> None:
    fields = [
        {"name": "invoice_number", "type": "string", "required": True},
        {"name": "count", "type": "integer", "required": False},
        {"name": "total_amount", "type": "decimal", "required": True},
        {"name": "tax", "type": "currency", "required": False},
        {"name": "approved", "type": "boolean", "required": False},
        {"name": "invoice_date", "type": "date", "required": True},
        {"name": "currency", "type": "enum", "required": True, "enum_values": ["EUR", "USD"]},
        {"name": "line_items", "type": "array", "required": False, "item_type": "string"},
        {
            "name": "vendor",
            "type": "object",
            "required": False,
            "properties": [{"name": "vat_id", "type": "string", "required": False}],
        },
    ]
    schema = compile_fields_to_json_schema(fields, title="Invoice")
    assert schema["type"] == "object"
    assert set(schema["required"]) == {"invoice_number", "total_amount", "invoice_date", "currency"}
    assert schema["properties"]["invoice_date"]["format"] == "date"
    assert "EUR" in schema["properties"]["currency"]["enum"]
    assert schema["properties"]["vendor"]["properties"]["vat_id"]["type"] == ["string", "null"]


def test_extraction_validator_distinguishes_all_error_categories() -> None:
    fields = [
        {"name": "invoice_number", "type": "string", "required": True},
        {"name": "invoice_date", "type": "date", "required": True},
        {"name": "due_date", "type": "date", "required": False},
        {"name": "total_amount", "type": "decimal", "required": True},
    ]
    schema = compile_fields_to_json_schema(fields)
    rules = [{"type": "date_order", "start_field": "invoice_date", "end_field": "due_date"}]

    # Missing, invalid, conflicting, uncertain
    report = validate_extracted_payload(
        extracted_data={
            "invoice_number": None,
            "invoice_date": "2026-12-15",
            "due_date": "2026-11-01",
            "total_amount": "not-a-number",
        },
        fields_definition=fields,
        json_schema=schema,
        validation_rules=rules,
        evidence={},
        document_type_supported=True,
    )
    categories = {e["category"] for e in report.errors}
    assert "missing_field" in categories
    assert "invalid_value" in categories
    assert "conflicting_information" in categories
    assert "uncertain_extraction" in categories

    # Unsupported document type
    unsupported = validate_extracted_payload(
        extracted_data={},
        fields_definition=[],
        json_schema={},
        document_type_supported=False,
    )
    assert unsupported.errors[0]["category"] == "unsupported_document_type"


def test_dag_validator_rejects_cycles_and_evaluates_decimal_conditions() -> None:
    cyclic_dag = {
        "nodes": [
            {"id": "t1", "type": "trigger", "data": {"label": "Start", "config": {}}},
            {"id": "c1", "type": "condition", "data": {"label": "Check", "config": {"field": "x", "operator": "gt", "value": 10}}},
        ],
        "edges": [
            {"id": "e1", "source": "t1", "target": "c1"},
            {"id": "e2", "source": "c1", "target": "t1"},
        ],
    }
    res = validate_workflow_dag(cyclic_dag)
    assert not res.is_valid
    assert any("cycle" in e.lower() for e in res.errors)

    assert evaluate_condition_rule(
        {"field": "total_amount", "operator": "gt", "value": "1000.00"},
        {"fields": {"total_amount": "1000.01"}},
    )
    assert not evaluate_condition_rule(
        {"field": "total_amount", "operator": "gt", "value": "1000.00"},
        {"fields": {"total_amount": "999.99"}},
    )

    valid_dag = {
        "nodes": [
            {"id": "t1", "type": "trigger", "data": {"label": "Start", "config": {}}},
            {"id": "c1", "type": "condition", "data": {"label": "High?", "config": {"field": "total_amount", "operator": "gt", "value": 1000}}},
            {"id": "a1", "type": "human_approval", "data": {"label": "Approve", "config": {"title": "Approve invoice"}}},
            {"id": "e1", "type": "end", "data": {"label": "Done", "config": {"outcome": "ok"}}},
        ],
        "edges": [
            {"id": "ed1", "source": "t1", "target": "c1"},
            {"id": "ed2", "source": "c1", "target": "a1", "sourceHandle": "true"},
            {"id": "ed3", "source": "c1", "target": "e1", "sourceHandle": "false"},
        ],
    }
    sim_high = simulate_workflow_dry_run(valid_dag, {"fields": {"total_amount": 2500}})
    assert sim_high["final_status"] == "awaiting_approval"
    sim_low = simulate_workflow_dry_run(valid_dag, {"fields": {"total_amount": 500}})
    assert sim_low["final_status"] == "completed"


def test_security_pii_redaction_and_ssrf_guard() -> None:
    scrubbed = redact_pii("Contact alice@example.com with IBAN DE89370400440532013000 Bearer secretToken123")
    assert "alice@example.com" not in scrubbed
    assert "DE89370400440532013000" not in scrubbed
    assert "secretToken123" not in scrubbed

    with pytest.raises(ValueError):
        validate_egress_url("http://169.254.169.254/latest/meta-data/")
    with pytest.raises(ValueError):
        validate_egress_url("file:///etc/passwd")


def test_dataset_leakage_detector_flags_cross_split_duplicates() -> None:
    samples = [
        {"split": "train", "label": "invoice", "text": "Invoice 100 Supplier Acme Total 500 EUR"},
        {"split": "test", "label": "invoice", "text": "Invoice 100 Supplier Acme Total 500 EUR"},
    ]
    warnings = detect_dataset_leakage(samples)
    assert len(warnings) >= 1
    assert any("leakage" in w.lower() for w in warnings)
