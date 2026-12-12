import re
from collections import deque
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from typing import Any

SUPPORTED_NODE_TYPES = {
    "trigger",
    "condition",
    "transformation",
    "external_api",
    "power_automate",
    "human_approval",
    "notification",
    "database_action",
    "delay",
    "end",
}

SUPPORTED_OPERATORS = {
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "in",
    "contains",
    "regex",
    "exists",
}


@dataclass
class DAGValidationResult:
    is_valid: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def validate_workflow_dag(definition: dict[str, Any]) -> DAGValidationResult:
    """Validate that a workflow definition is a well-formed, acyclic DAG with valid node types and safe rules."""
    errors: list[str] = []
    warnings: list[str] = []

    nodes = definition.get("nodes") or []
    edges = definition.get("edges") or []

    if not isinstance(nodes, list) or not nodes:
        return DAGValidationResult(is_valid=False, errors=["Workflow must contain at least one node."])

    node_map: dict[str, dict[str, Any]] = {}
    trigger_nodes: list[str] = []
    end_nodes: list[str] = []

    for node in nodes:
        nid = str(node.get("id", "")).strip()
        ntype = str(node.get("type", "")).strip()
        if not nid:
            errors.append("Every workflow node must have a non-empty id.")
            continue
        if nid in node_map:
            errors.append(f"Duplicate node id '{nid}'.")
            continue
        if ntype not in SUPPORTED_NODE_TYPES:
            errors.append(f"Node '{nid}' has unsupported type '{ntype}'.")
        node_map[nid] = node
        if ntype == "trigger":
            trigger_nodes.append(nid)
        elif ntype == "end":
            end_nodes.append(nid)
        elif ntype == "condition":
            cfg = (node.get("data") or {}).get("config") or {}
            op = cfg.get("operator", "eq")
            if op not in SUPPORTED_OPERATORS:
                errors.append(f"Condition node '{nid}' uses unsupported operator '{op}'.")

    if len(trigger_nodes) != 1:
        errors.append("Workflow must contain exactly one 'trigger' node.")
    if len(end_nodes) < 1:
        warnings.append("Workflow has no explicit 'end' node; terminal nodes will end execution implicitly.")

    # Build adjacency & indegree for Kahn's cycle detection
    adj: dict[str, list[str]] = {nid: [] for nid in node_map}
    indegree: dict[str, int] = dict.fromkeys(node_map, 0)

    for edge in edges:
        src = str(edge.get("source", ""))
        tgt = str(edge.get("target", ""))
        if src not in node_map or tgt not in node_map:
            errors.append(f"Edge references unknown node: {src} -> {tgt}")
            continue
        if src == tgt:
            errors.append(f"Self-loop detected on node '{src}'.")
            continue
        adj[src].append(tgt)
        indegree[tgt] += 1

    # Kahn's algorithm for acyclicity
    queue = deque([nid for nid, deg in indegree.items() if deg == 0])
    visited_count = 0
    while queue:
        curr = queue.popleft()
        visited_count += 1
        for nxt in adj[curr]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)

    if visited_count != len(node_map):
        errors.append("Workflow graph contains a cycle; workflows must be directed acyclic graphs (DAGs).")

    return DAGValidationResult(is_valid=len(errors) == 0, errors=errors, warnings=warnings)


def _resolve_field_value(context: dict[str, Any], field_path: str) -> Any:
    """Resolve dotted field paths like 'fields.total_amount' or 'total_amount' safely."""
    if not field_path:
        return None
    if field_path in context:
        return context[field_path]
    curr: Any = context
    for part in field_path.split("."):
        if isinstance(curr, dict) and part in curr:
            curr = curr[part]
        else:
            curr = None
            break
    if curr is not None:
        return curr
    fields_dict = context.get("fields")
    if isinstance(fields_dict, dict) and field_path in fields_dict:
        return fields_dict[field_path]
    return None


def _to_decimal(val: Any) -> Decimal | None:
    try:
        return Decimal(str(val))
    except (InvalidOperation, ValueError, TypeError):
        return None


def evaluate_condition_rule(config: dict[str, Any], context: dict[str, Any]) -> bool:
    """
    Deterministic, safe condition evaluator. NEVER uses eval() or exec().
    Uses Decimal arithmetic for numeric/monetary comparisons.
    """
    if "all" in config and isinstance(config["all"], list):
        return all(evaluate_condition_rule(sub, context) for sub in config["all"])
    if "any" in config and isinstance(config["any"], list):
        return any(evaluate_condition_rule(sub, context) for sub in config["any"])

    field_path = str(config.get("field", ""))
    operator = str(config.get("operator", "eq"))
    expected = config.get("value")
    actual = _resolve_field_value(context, field_path)

    if operator == "exists":
        return actual is not None and actual != ""
    if actual is None:
        return operator == "neq" and expected is not None

    if operator in {"gt", "gte", "lt", "lte"}:
        a_dec = _to_decimal(actual)
        e_dec = _to_decimal(expected)
        if a_dec is None or e_dec is None:
            return False
        if operator == "gt":
            return a_dec > e_dec
        if operator == "gte":
            return a_dec >= e_dec
        if operator == "lt":
            return a_dec < e_dec
        return a_dec <= e_dec

    if operator == "eq":
        a_dec, e_dec = _to_decimal(actual), _to_decimal(expected)
        if a_dec is not None and e_dec is not None:
            return a_dec == e_dec
        return str(actual).strip().lower() == str(expected).strip().lower()

    if operator == "neq":
        return not evaluate_condition_rule({**config, "operator": "eq"}, context)

    if operator == "in":
        items = expected if isinstance(expected, list) else [x.strip() for x in str(expected).split(",")]
        return str(actual).strip().lower() in {str(x).strip().lower() for x in items}

    if operator == "contains":
        return str(expected).lower() in str(actual).lower()

    if operator == "regex":
        try:
            return bool(re.search(str(expected), str(actual)))
        except re.error:
            return False

    return False


def simulate_workflow_dry_run(
    definition: dict[str, Any], sample_context: dict[str, Any]
) -> dict[str, Any]:
    """Execute a workflow DAG in memory without external side effects."""
    validation = validate_workflow_dag(definition)
    if not validation.is_valid:
        return {
            "valid": False,
            "errors": validation.errors,
            "trace": [],
            "final_status": "invalid",
        }

    nodes = {str(n["id"]): n for n in definition.get("nodes", [])}
    edges = definition.get("edges", [])
    trigger_node = next(n for n in nodes.values() if n.get("type") == "trigger")

    ctx = {
        "fields": sample_context.get("fields", sample_context),
        "document_type": sample_context.get("document_type", ""),
        "metadata": sample_context.get("metadata", {}),
    }
    trace: list[dict[str, Any]] = []
    curr_id: str | None = str(trigger_node["id"])
    visited: set[str] = set()
    final_status = "completed"

    while curr_id and curr_id not in visited:
        visited.add(curr_id)
        node = nodes[curr_id]
        ntype = str(node.get("type"))
        data = node.get("data") or {}
        label = str(data.get("label", ntype))
        cfg = data.get("config") or {}
        step_out: dict[str, Any] = {}
        branch_handle: str | None = None

        if ntype == "condition":
            matched = evaluate_condition_rule(cfg, ctx)
            branch_handle = "true" if matched else "false"
            step_out = {"matched": matched, "branch": branch_handle}
        elif ntype == "transformation":
            mappings = cfg.get("mappings") or {}
            mapped = {k: _resolve_field_value(ctx, str(v)) for k, v in mappings.items()}
            ctx["transformed"] = {**(ctx.get("transformed") or {}), **mapped}
            step_out = {"mapped": mapped}
        elif ntype == "human_approval":
            step_out = {"action": "would_pause_for_human_approval", "title": cfg.get("title", label)}
            final_status = "awaiting_approval"
            trace.append({"node_id": curr_id, "type": ntype, "label": label, "output": step_out})
            break
        elif ntype in {"power_automate", "external_api", "notification", "database_action", "delay"}:
            step_out = {"action": f"dry_run_{ntype}", "config": cfg}
        elif ntype == "end":
            step_out = {"result": cfg.get("outcome", "completed")}
            trace.append({"node_id": curr_id, "type": ntype, "label": label, "output": step_out})
            break

        trace.append({"node_id": curr_id, "type": ntype, "label": label, "output": step_out})

        # Select next edge
        outgoing = [e for e in edges if str(e.get("source")) == curr_id]
        if not outgoing:
            break
        if ntype == "condition" and branch_handle:
            chosen = next(
                (
                    e
                    for e in outgoing
                    if str(e.get("sourceHandle") or e.get("label") or "").lower() == branch_handle
                ),
                outgoing[0],
            )
            curr_id = str(chosen["target"])
        else:
            curr_id = str(outgoing[0]["target"])

    return {
        "valid": True,
        "errors": [],
        "warnings": validation.warnings,
        "trace": trace,
        "final_status": final_status,
    }
