import uuid
from typing import Any

from sqlmodel import Session, select

from app.core.observability import PENDING_APPROVALS_GAUGE, WORKFLOW_EXECUTIONS_TOTAL
from app.db.models import (
    Approval,
    Document,
    Execution,
    ExecutionStep,
    Integration,
    Workflow,
    WorkflowVersion,
    utcnow,
)
from app.modules.audit.router import record_audit_event
from app.modules.integrations.service import invoke_integration, render_payload_template
from app.modules.workflows.engine import _resolve_field_value, evaluate_condition_rule


def start_workflow_execution(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    workflow: Workflow,
    document: Document | None,
    initial_context: dict[str, Any],
    correlation_id: str = "",
    idempotency_key: str | None = None,
) -> Execution:
    """Create a durable Execution from the workflow's active published snapshot and run it."""
    if idempotency_key:
        existing = session.exec(
            select(Execution).where(
                Execution.tenant_id == tenant_id,
                Execution.idempotency_key == idempotency_key,
            )
        ).first()
        if existing:
            return existing

    if workflow.active_version is None:
        raise ValueError("Workflow has no published version")

    version_row = session.exec(
        select(WorkflowVersion).where(
            WorkflowVersion.workflow_id == workflow.id,
            WorkflowVersion.version_number == workflow.active_version,
            WorkflowVersion.tenant_id == tenant_id,
        )
    ).first()
    if not version_row:
        raise ValueError("Published workflow snapshot not found")

    execution = Execution(
        tenant_id=tenant_id,
        workflow_id=workflow.id,
        workflow_version=version_row.version_number,
        document_id=document.id if document else None,
        idempotency_key=idempotency_key,
        correlation_id=correlation_id,
        status="queued",
        workflow_snapshot=version_row.definition_json,
        context_json=initial_context,
    )
    session.add(execution)
    session.flush()
    return run_execution(session, execution)


def run_execution(
    session: Session,
    execution: Execution,
    *,
    resume_after_node_id: str | None = None,
    approval_decision: str | None = None,
) -> Execution:
    """Durable DAG interpreter with step checkpoints, approval pausing, and reconciliation."""
    definition = execution.workflow_snapshot or {}
    nodes = {str(n["id"]): n for n in definition.get("nodes", [])}
    edges = definition.get("edges", [])

    if not nodes:
        execution.status = "failed"
        execution.error_message = "Workflow snapshot contains no nodes"
        execution.completed_at = utcnow()
        session.add(execution)
        return execution

    if execution.started_at is None:
        execution.started_at = utcnow()
    execution.status = "running"
    execution.error_message = None
    execution.updated_at = utcnow()
    session.add(execution)
    session.flush()

    ctx: dict[str, Any] = dict(execution.context_json or {})
    if approval_decision:
        ctx["last_approval_decision"] = approval_decision

    # Determine starting node
    curr_id: str | None = None
    if resume_after_node_id:
        outgoing = [e for e in edges if str(e.get("source")) == resume_after_node_id]
        if approval_decision == "rejected":
            # Look for explicit rejected branch, otherwise cancel/fail cleanly
            rej_edge = next(
                (
                    e
                    for e in outgoing
                    if str(e.get("sourceHandle") or e.get("label") or "").lower()
                    in {"rejected", "false"}
                ),
                None,
            )
            if rej_edge:
                curr_id = str(rej_edge["target"])
            else:
                execution.status = "cancelled"
                execution.completed_at = utcnow()
                execution.updated_at = utcnow()
                execution.context_json = ctx
                session.add(execution)
                WORKFLOW_EXECUTIONS_TOTAL.labels(status="cancelled").inc()
                return execution
        else:
            app_edge = next(
                (
                    e
                    for e in outgoing
                    if str(e.get("sourceHandle") or e.get("label") or "").lower()
                    in {"approved", "true", ""}
                ),
                outgoing[0] if outgoing else None,
            )
            curr_id = str(app_edge["target"]) if app_edge else None
    elif execution.current_node_id and execution.current_node_id in nodes:
        curr_id = execution.current_node_id
    else:
        trigger_node = next((n for n in nodes.values() if n.get("type") == "trigger"), None)
        curr_id = str(trigger_node["id"]) if trigger_node else None

    visited: set[str] = set()
    while curr_id and curr_id not in visited and curr_id in nodes:
        visited.add(curr_id)
        node = nodes[curr_id]
        ntype = str(node.get("type"))
        data = node.get("data") or {}
        label = str(data.get("label", ntype))
        cfg = data.get("config") or {}

        execution.current_node_id = curr_id
        step = ExecutionStep(
            tenant_id=execution.tenant_id,
            execution_id=execution.id,
            node_id=curr_id,
            node_type=ntype,
            node_label=label,
            status="running",
            attempt=execution.retry_count + 1,
            input_json={"config": cfg, "fields": ctx.get("fields", {})},
            started_at=utcnow(),
        )
        session.add(step)
        session.flush()

        branch_handle: str | None = None

        if ntype == "trigger":
            step.output_json = {"event": cfg.get("event", "document.processed")}
            step.status = "completed"
            step.completed_at = utcnow()

        elif ntype == "condition":
            matched = evaluate_condition_rule(cfg, ctx)
            branch_handle = "true" if matched else "false"
            step.output_json = {"matched": matched, "branch": branch_handle}
            step.status = "completed"
            step.completed_at = utcnow()

        elif ntype == "transformation":
            mappings = cfg.get("mappings") or {}
            mapped = {k: _resolve_field_value(ctx, str(v)) for k, v in mappings.items()}
            ctx["transformed"] = {**(ctx.get("transformed") or {}), **mapped}
            step.output_json = {"mapped": mapped}
            step.status = "completed"
            step.completed_at = utcnow()

        elif ntype == "human_approval":
            doc_ver = 1
            if execution.document_id:
                doc = session.get(Document, execution.document_id)
                if doc:
                    doc_ver = doc.current_version
            approval = Approval(
                tenant_id=execution.tenant_id,
                execution_id=execution.id,
                document_id=execution.document_id,
                node_id=curr_id,
                title=str(cfg.get("title") or label or "Human approval required"),
                summary=str(
                    cfg.get("summary")
                    or "Workflow execution requires authorised review before proceeding."
                ),
                status="pending",
                reviewed_document_version=doc_ver,
            )
            session.add(approval)
            step.status = "awaiting_approval"
            step.output_json = {"approval_id": str(approval.id)}
            execution.status = "awaiting_approval"
            execution.context_json = ctx
            execution.updated_at = utcnow()
            session.add(step)
            session.add(execution)
            PENDING_APPROVALS_GAUGE.inc()
            record_audit_event(
                session,
                tenant_id=execution.tenant_id,
                action="approval.requested",
                resource_type="approval",
                resource_id=str(approval.id),
                correlation_id=execution.correlation_id,
                details={"execution_id": str(execution.id), "node_id": curr_id},
            )
            return execution

        elif ntype in {"power_automate", "external_api", "notification"}:
            integration_id_raw = cfg.get("integration_id")
            integration: Integration | None = None
            if integration_id_raw:
                try:
                    integration = session.exec(
                        select(Integration).where(
                            Integration.id == uuid.UUID(str(integration_id_raw)),
                            Integration.tenant_id == execution.tenant_id,
                        )
                    ).first()
                except ValueError:
                    integration = None

            if not integration:
                # Try matching first active integration of compatible connector_type
                connector_pref = (
                    "power_automate"
                    if ntype == "power_automate"
                    else ("microsoft_teams" if ntype == "notification" else "rest_api")
                )
                integration = session.exec(
                    select(Integration).where(
                        Integration.tenant_id == execution.tenant_id,
                        Integration.connector_type == connector_pref,
                        Integration.is_active == True,  # noqa: E712
                    )
                ).first()

            if not integration:
                step.status = "completed"
                step.output_json = {
                    "skipped": True,
                    "reason": f"No active integration configured for node '{label}'.",
                }
                step.completed_at = utcnow()
            else:
                tpl = cfg.get("payload_template") or integration.payload_template or {
                    "event": cfg.get("event", f"dispatch.{ntype}"),
                    "execution_id": str(execution.id),
                    "data": ctx.get("fields", {}),
                }
                rendered = render_payload_template(
                    tpl,
                    {
                        "execution_id": str(execution.id),
                        "document_id": str(execution.document_id or ""),
                        "fields": ctx.get("fields", {}),
                        "data": ctx.get("fields", {}),
                        "transformed": ctx.get("transformed", {}),
                    },
                )
                call_res = invoke_integration(
                    integration,
                    payload=rendered if isinstance(rendered, dict) else {"payload": rendered},
                    idempotency_key=f"{execution.id}:{curr_id}",
                    correlation_id=execution.correlation_id,
                )
                if call_res.success:
                    step.status = "completed"
                    step.output_json = {
                        "integration_id": str(integration.id),
                        "status_code": call_res.status_code,
                        "provider_mode": call_res.provider_mode,
                        "response": call_res.response_body,
                    }
                    step.completed_at = utcnow()
                elif call_res.uncertain_completion:
                    step.status = "awaiting_reconciliation"
                    step.error_message = call_res.error_message
                    step.completed_at = utcnow()
                    execution.status = "awaiting_reconciliation"
                    execution.error_message = call_res.error_message
                    execution.context_json = ctx
                    execution.updated_at = utcnow()
                    session.add(step)
                    session.add(execution)
                    WORKFLOW_EXECUTIONS_TOTAL.labels(status="awaiting_reconciliation").inc()
                    return execution
                else:
                    step.status = "failed"
                    step.error_message = call_res.error_message
                    step.completed_at = utcnow()
                    execution.status = "failed"
                    execution.error_message = call_res.error_message
                    execution.context_json = ctx
                    execution.updated_at = utcnow()
                    session.add(step)
                    session.add(execution)
                    WORKFLOW_EXECUTIONS_TOTAL.labels(status="failed").inc()
                    return execution

        elif ntype == "database_action":
            action = str(cfg.get("action", "update_document_status"))
            target_status = str(cfg.get("status", "approved"))
            if execution.document_id and action == "update_document_status":
                doc = session.get(Document, execution.document_id)
                if doc and doc.tenant_id == execution.tenant_id:
                    doc.status = target_status
                    doc.updated_at = utcnow()
                    session.add(doc)
            step.status = "completed"
            step.output_json = {"action": action, "status": target_status}
            step.completed_at = utcnow()

        elif ntype == "delay":
            delay_seconds = int(cfg.get("delay_seconds", 0))
            step.status = "completed"
            step.output_json = {"scheduled_delay_seconds": delay_seconds}
            step.completed_at = utcnow()

        elif ntype == "end":
            step.status = "completed"
            step.output_json = {"outcome": cfg.get("outcome", "completed")}
            step.completed_at = utcnow()
            session.add(step)
            break

        session.add(step)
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

    execution.status = "completed"
    execution.context_json = ctx
    execution.completed_at = utcnow()
    execution.updated_at = utcnow()
    session.add(execution)
    WORKFLOW_EXECUTIONS_TOTAL.labels(status="completed").inc()
    record_audit_event(
        session,
        tenant_id=execution.tenant_id,
        action="execution.completed",
        resource_type="execution",
        resource_id=str(execution.id),
        correlation_id=execution.correlation_id,
        details={"workflow_id": str(execution.workflow_id), "version": execution.workflow_version},
    )
    return execution
