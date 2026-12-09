import re
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from typing import Any

import jsonschema

ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@dataclass
class FieldValidationOutcome:
    field_name: str
    field_type: str
    value: Any
    # valid | missing_field | invalid_value | conflicting_information | uncertain_extraction
    status: str
    message: str | None = None


@dataclass
class ExtractionValidationReport:
    is_valid: bool
    field_outcomes: list[FieldValidationOutcome] = field(default_factory=list)
    errors: list[dict[str, Any]] = field(default_factory=list)


def validate_extracted_payload(
    *,
    extracted_data: dict[str, Any],
    fields_definition: list[dict[str, Any]],
    json_schema: dict[str, Any],
    validation_rules: list[dict[str, Any]] | None = None,
    evidence: dict[str, dict[str, Any]] | None = None,
    document_type_supported: bool = True,
) -> ExtractionValidationReport:
    """
    Independent deterministic schema & business-rule validator.
    Distinguishes:
      - unsupported_document_type
      - missing_field
      - invalid_value
      - conflicting_information
      - uncertain_extraction
    """
    errors: list[dict[str, Any]] = []
    outcomes: list[FieldValidationOutcome] = []
    evidence_map = evidence or {}

    if not document_type_supported:
        errors.append(
            {
                "category": "unsupported_document_type",
                "field": None,
                "message": "Document type could not be matched to a configured category.",
            }
        )
        return ExtractionValidationReport(is_valid=False, field_outcomes=[], errors=errors)

    # 1. Field-level type & required checks
    for fdef in fields_definition:
        name = str(fdef.get("name", ""))
        ftype = str(fdef.get("type", "string"))
        required = bool(fdef.get("required", False))
        val = extracted_data.get(name)

        if val is None or val == "":
            if required:
                msg = f"Required field '{name}' is missing."
                outcomes.append(
                    FieldValidationOutcome(name, ftype, None, "missing_field", msg)
                )
                errors.append({"category": "missing_field", "field": name, "message": msg})
            else:
                outcomes.append(FieldValidationOutcome(name, ftype, None, "valid", None))
            continue

        issue = _validate_field_type(name, ftype, val, fdef)
        if issue:
            outcomes.append(FieldValidationOutcome(name, ftype, val, "invalid_value", issue))
            errors.append({"category": "invalid_value", "field": name, "message": issue})
            continue

        # Flag uncertain extraction if required field has no source evidence snippet
        if required and evidence is not None and name not in evidence_map:
            msg = f"Field '{name}' has no matching source evidence in the document text."
            outcomes.append(
                FieldValidationOutcome(name, ftype, val, "uncertain_extraction", msg)
            )
            errors.append(
                {"category": "uncertain_extraction", "field": name, "message": msg}
            )
            continue

        outcomes.append(FieldValidationOutcome(name, ftype, val, "valid", None))

    # 2. JSON Schema structural check
    try:
        jsonschema.validate(instance=extracted_data, schema=json_schema)
    except jsonschema.ValidationError as exc:
        errors.append(
            {
                "category": "invalid_value",
                "field": ".".join(str(p) for p in exc.path) or None,
                "message": f"JSON Schema validation failed: {exc.message}",
            }
        )

    # 3. Deterministic cross-field business rules (conflicting_information)
    for rule in validation_rules or []:
        rule_type = rule.get("type")
        if rule_type == "date_order":
            start_f = rule.get("start_field")
            end_f = rule.get("end_field")
            s_val = extracted_data.get(start_f) if start_f else None
            e_val = extracted_data.get(end_f) if end_f else None
            if (
                isinstance(s_val, str)
                and isinstance(e_val, str)
                and ISO_DATE_RE.match(s_val)
                and ISO_DATE_RE.match(e_val)
                and e_val < s_val
            ):
                msg = f"Conflicting dates: '{end_f}' ({e_val}) is earlier than '{start_f}' ({s_val})."
                errors.append(
                    {"category": "conflicting_information", "field": end_f, "message": msg}
                )
        elif rule_type == "min_value":
            field_name = rule.get("field")
            min_v = rule.get("min")
            val = extracted_data.get(field_name) if field_name else None
            if val is not None and min_v is not None:
                try:
                    if Decimal(str(val)) < Decimal(str(min_v)):
                        msg = f"Field '{field_name}' ({val}) is below minimum allowed value ({min_v})."
                        errors.append(
                            {"category": "invalid_value", "field": field_name, "message": msg}
                        )
                except InvalidOperation:
                    pass

    return ExtractionValidationReport(
        is_valid=len(errors) == 0,
        field_outcomes=outcomes,
        errors=errors,
    )


def _validate_field_type(
    name: str, ftype: str, val: Any, fdef: dict[str, Any]
) -> str | None:
    if ftype == "integer":
        if isinstance(val, bool) or not isinstance(val, int):
            return f"Field '{name}' must be an integer."
    elif ftype in {"decimal", "currency"}:
        try:
            Decimal(str(val))
        except InvalidOperation:
            return f"Field '{name}' must be a valid decimal number."
    elif ftype == "boolean":
        if not isinstance(val, bool):
            return f"Field '{name}' must be a boolean."
    elif ftype == "date":
        if not isinstance(val, str) or not ISO_DATE_RE.match(val):
            return f"Field '{name}' must be an ISO date (YYYY-MM-DD)."
    elif ftype == "enum":
        allowed = fdef.get("enum_values") or []
        if allowed and val not in allowed:
            return f"Field '{name}' value '{val}' is not in allowed values {allowed}."
    elif ftype == "array":
        if not isinstance(val, list):
            return f"Field '{name}' must be an array."
    elif ftype == "object":
        if not isinstance(val, dict):
            return f"Field '{name}' must be an object."
    return None
