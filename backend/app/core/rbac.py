from enum import StrEnum


class Role(StrEnum):
    ADMINISTRATOR = "administrator"
    WORKFLOW_DESIGNER = "workflow_designer"
    OPERATOR = "operator"
    REVIEWER = "reviewer"
    AUDITOR = "auditor"


class Permission(StrEnum):
    TENANT_MANAGE = "tenant:manage"
    MEMBERS_MANAGE = "members:manage"
    DOCUMENT_TYPES_READ = "document_types:read"
    DOCUMENT_TYPES_WRITE = "document_types:write"
    DOCUMENTS_READ = "documents:read"
    DOCUMENTS_WRITE = "documents:write"
    DOCUMENTS_REVIEW = "documents:review"
    WORKFLOWS_READ = "workflows:read"
    WORKFLOWS_WRITE = "workflows:write"
    EXECUTIONS_READ = "executions:read"
    EXECUTIONS_MANAGE = "executions:manage"
    APPROVALS_READ = "approvals:read"
    APPROVALS_DECIDE = "approvals:decide"
    INTEGRATIONS_READ = "integrations:read"
    INTEGRATIONS_WRITE = "integrations:write"
    EVALUATION_READ = "evaluation:read"
    EVALUATION_WRITE = "evaluation:write"
    MODELS_PROMOTE = "models:promote"
    AUDIT_READ = "audit:read"
    METRICS_READ = "metrics:read"


ROLE_PERMISSIONS: dict[Role, set[Permission]] = {
    Role.ADMINISTRATOR: set(Permission),
    Role.WORKFLOW_DESIGNER: {
        Permission.DOCUMENT_TYPES_READ,
        Permission.DOCUMENT_TYPES_WRITE,
        Permission.DOCUMENTS_READ,
        Permission.WORKFLOWS_READ,
        Permission.WORKFLOWS_WRITE,
        Permission.EXECUTIONS_READ,
        Permission.EXECUTIONS_MANAGE,
        Permission.APPROVALS_READ,
        Permission.INTEGRATIONS_READ,
        Permission.INTEGRATIONS_WRITE,
        Permission.EVALUATION_READ,
        Permission.EVALUATION_WRITE,
        Permission.METRICS_READ,
    },
    Role.OPERATOR: {
        Permission.DOCUMENT_TYPES_READ,
        Permission.DOCUMENTS_READ,
        Permission.DOCUMENTS_WRITE,
        Permission.WORKFLOWS_READ,
        Permission.EXECUTIONS_READ,
        Permission.EXECUTIONS_MANAGE,
        Permission.APPROVALS_READ,
        Permission.INTEGRATIONS_READ,
        Permission.EVALUATION_READ,
        Permission.METRICS_READ,
    },
    Role.REVIEWER: {
        Permission.DOCUMENT_TYPES_READ,
        Permission.DOCUMENTS_READ,
        Permission.DOCUMENTS_REVIEW,
        Permission.WORKFLOWS_READ,
        Permission.EXECUTIONS_READ,
        Permission.APPROVALS_READ,
        Permission.APPROVALS_DECIDE,
        Permission.METRICS_READ,
    },
    Role.AUDITOR: {
        Permission.DOCUMENT_TYPES_READ,
        Permission.DOCUMENTS_READ,
        Permission.WORKFLOWS_READ,
        Permission.EXECUTIONS_READ,
        Permission.APPROVALS_READ,
        Permission.INTEGRATIONS_READ,
        Permission.EVALUATION_READ,
        Permission.AUDIT_READ,
        Permission.METRICS_READ,
    },
}


def role_has_permission(role: str | Role, permission: Permission) -> bool:
    try:
        role_enum = Role(role)
    except ValueError:
        return False
    return permission in ROLE_PERMISSIONS.get(role_enum, set())
