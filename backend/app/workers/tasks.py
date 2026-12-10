import uuid

import structlog
from sqlmodel import Session, select

from app.core.database import engine, set_tenant_rls_context
from app.db.models import Execution, OutboxEvent, utcnow
from app.modules.documents.pipeline import process_document_pipeline
from app.modules.executions.service import run_execution
from app.workers.celery_app import celery_app

logger = structlog.get_logger("dispatch.worker")


@celery_app.task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_jitter=True,
    retry_kwargs={"max_retries": 3},
)
def process_document_task(
    self, tenant_id: str, document_id: str, job_id: str
) -> dict[str, str]:
    tid = uuid.UUID(tenant_id)
    did = uuid.UUID(document_id)
    jid = uuid.UUID(job_id)
    logger.info("worker_process_document_start", tenant_id=tenant_id, document_id=document_id)
    with Session(engine) as session:
        set_tenant_rls_context(session, tid)
        job = process_document_pipeline(
            session, tenant_id=tid, document_id=did, job_id=jid
        )
        return {"job_id": str(job.id), "status": job.status}


@celery_app.task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_jitter=True,
    retry_kwargs={"max_retries": 3},
)
def execute_workflow_task(self, tenant_id: str, execution_id: str) -> dict[str, str]:
    tid = uuid.UUID(tenant_id)
    eid = uuid.UUID(execution_id)
    with Session(engine) as session:
        set_tenant_rls_context(session, tid)
        execution = session.exec(
            select(Execution).where(Execution.id == eid, Execution.tenant_id == tid)
        ).first()
        if not execution:
            return {"execution_id": execution_id, "status": "not_found"}
        updated = run_execution(session, execution)
        session.commit()
        return {"execution_id": str(updated.id), "status": updated.status}


@celery_app.task
def relay_outbox_events_task() -> int:
    """Reliable transactional outbox relay ensuring at-least-once event delivery."""
    dispatched = 0
    with Session(engine) as session:
        pending = session.exec(
            select(OutboxEvent)
            .where(OutboxEvent.published_at == None)  # noqa: E711
            .limit(50)
        ).all()
        for event in pending:
            try:
                if event.event_type == "document.ingested":
                    payload = event.payload_json or {}
                    doc_id = payload.get("document_id")
                    job_id = payload.get("job_id")
                    if doc_id and job_id:
                        process_document_task.delay(str(event.tenant_id), str(doc_id), str(job_id))
                event.published_at = utcnow()
                session.add(event)
                dispatched += 1
            except Exception as exc:
                event.retry_count += 1
                event.last_error = str(exc)
                session.add(event)
        session.commit()
    return dispatched
