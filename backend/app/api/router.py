from fastapi import APIRouter

from app.core.config import settings
from app.modules.approvals.router import router as approvals_router
from app.modules.audit.router import router as audit_router
from app.modules.document_types.router import doc_types_router, schemas_router
from app.modules.documents.router import router as documents_router
from app.modules.evaluation.router import datasets_router, eval_router, models_router
from app.modules.executions.router import router as executions_router
from app.modules.identity.router import router as identity_router
from app.modules.integrations.router import router as integrations_router
from app.modules.metrics.router import router as metrics_router
from app.modules.tenants.router import router as tenants_router
from app.modules.workflows.router import router as workflows_router

api_router = APIRouter()


@api_router.get("/health", tags=["system"])
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "dispatch-api",
        "provider_mode": settings.DISPATCH_PROVIDER_MODE,
    }


api_router.include_router(identity_router)
api_router.include_router(tenants_router)
api_router.include_router(doc_types_router)
api_router.include_router(schemas_router)
api_router.include_router(documents_router)
api_router.include_router(workflows_router)
api_router.include_router(executions_router)
api_router.include_router(approvals_router)
api_router.include_router(integrations_router)
api_router.include_router(datasets_router)
api_router.include_router(models_router)
api_router.include_router(eval_router)
api_router.include_router(audit_router)
api_router.include_router(metrics_router)
