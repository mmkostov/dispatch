# AGENTS.md — Dispatch

## 1. Project Overview

Dispatch is an enterprise-grade, multi-tenant AI document intelligence and business process automation platform.

The platform transforms unstructured documents, emails and API events into validated structured information and executes configurable business workflows through external integrations.

Dispatch combines:

- Intelligent document processing.
- Traditional machine learning.
- Large language models.
- Dynamic structured data extraction.
- Configurable workflow orchestration.
- Microsoft Power Automate integration.
- Human-in-the-loop approval.
- Model evaluation and MLOps.
- Enterprise security and governance.
- Operational observability.

Dispatch is a standalone, industry-agnostic software product. It must not be implemented as a collection of hardcoded demonstration scripts.

The fundamental product principle is:

**AI interprets information. Deterministic business rules make decisions. The workflow engine executes authorised actions.**

## 2. Source of Truth

Before implementing any feature, inspect the following files where available:

- `AGENTS.md`: Mandatory engineering instructions.
- `SPEC.md`: Complete product and functional requirements.
- `ARCHITECTURE.md`: System architecture and technical decisions.
- `IMPLEMENTATION_PLAN.md`: Implementation phases and progress.
- `README.md`: Setup, development and operational instructions.
- `frontend/DESIGN.md` and `frontend/PRODUCT.md`: Mandatory UI/UX design system. All new frontend pages and components must follow them.
- `docs/adr/`: Architectural decision records.

Inspect the existing repository before creating or modifying files.

Do not assume the repository is empty.

Do not replace working infrastructure or dependencies without a documented technical reason.

If requirements conflict, identify the conflict and resolve it explicitly. Never silently omit requirements.

## 3. Agent Skills

Discover available project and environment skills before implementation.

Read the relevant `SKILL.md` files and follow their instructions when applicable.

Prioritise specialised skills covering:

- Software architecture and system design.
- Python and FastAPI.
- Pydantic and structured validation.
- PostgreSQL and database design.
- React and TypeScript.
- React Flow.
- Frontend design and accessibility.
- Azure architecture.
- Azure OpenAI.
- Azure AI Document Intelligence.
- Azure Identity.
- Azure Blob Storage.
- Azure Key Vault.
- Machine learning and MLOps.
- Application security.
- Automated testing.
- Debugging and verification.
- Docker and infrastructure.
- CI/CD and observability.

Use skills selectively according to the current implementation task.

Do not introduce unrelated technologies simply because an installed skill recommends them.

Repository requirements take precedence over generic skill recommendations.

## 4. Engineering Standards

Operate at the standard of an experienced senior software engineer.

Prioritise:

- Correctness.
- Security.
- Reliability.
- Maintainability.
- Testability.
- Operational simplicity.
- Performance.
- Cost efficiency.
- Developer experience.

Follow SOLID, DRY, KISS and separation-of-concerns principles pragmatically.

Avoid premature abstraction and unnecessary complexity.

Do not introduce design patterns merely to demonstrate knowledge of them.

Prefer straightforward, explicit implementations over clever or obscure solutions.

Use established libraries and standards instead of reinventing infrastructure.

Never compromise correctness or security to complete a feature faster.

## 5. Technology Stack

### Backend

- Python.
- FastAPI.
- Pydantic.
- SQLAlchemy or the existing SQLModel foundation.
- Alembic.
- PostgreSQL.
- Celery.
- Redis.

### Frontend

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- React Flow.
- TanStack Query.
- Zustand where justified for client-side state.

### AI and Machine Learning

- Azure OpenAI.
- Azure AI Document Intelligence.
- Scikit-learn.
- MLflow.

### Integrations

- Microsoft Power Automate.
- REST APIs.
- Webhooks.
- OAuth 2.0 and OpenID Connect.

### Infrastructure

- Docker.
- Docker Compose.
- Azure Container Apps.
- Azure Database for PostgreSQL.
- Azure Blob Storage.
- Azure Managed Redis.
- Azure Key Vault.
- Microsoft Entra ID.
- Terraform.
- GitHub Actions.

### Observability

- OpenTelemetry.
- Structured logging.
- Prometheus.
- Grafana.

### Testing

- pytest.
- Vitest.
- React Testing Library.
- Playwright.
- Testcontainers where appropriate.

Use compatible, supported dependency versions.

Inspect existing dependency manifests and lockfiles before installing packages.

Do not introduce alternative frameworks or duplicate libraries without documenting the justification.

## 6. System Architecture

Implement Dispatch as a modular monolith with independently scalable background workers.

Do not prematurely introduce microservices.

Maintain explicit domain boundaries so that modules can be extracted into independent services later if justified by operational requirements.

Core modules:

- Identity.
- Tenants.
- Documents.
- Document types.
- Classification.
- Extraction.
- Validation.
- Workflows.
- Executions.
- Approvals.
- Integrations.
- Evaluation.
- Model registry.
- Audit.
- Observability.

Each domain should contain appropriate:

- Domain entities.
- Application services.
- Repository interfaces.
- Infrastructure adapters.
- API schemas.
- API endpoints.
- Tests.

Apply dependency inversion.

Domain logic must not depend directly on Azure SDKs, FastAPI request objects, Celery tasks or frontend concerns.

External services must be accessed through clearly defined provider interfaces.

Avoid circular dependencies between modules.

Use explicit application services to coordinate cross-domain operations.

Keep deployment boundaries separate from domain boundaries.

## 7. Repository Structure

Maintain a consistent structure aligned with the existing scaffold.

Target organisation:

```text
dispatch/
├── apps/
│   ├── api/
│   │   ├── core/
│   │   ├── modules/
│   │   ├── infrastructure/
│   │   └── main.py
│   ├── workers/
│   └── web/
│       └── src/
│           ├── features/
│           ├── components/
│           ├── routes/
│           ├── api/
│           ├── hooks/
│           └── lib/
├── packages/
│   └── contracts/
├── ml/
│   ├── datasets/
│   ├── training/
│   ├── evaluation/
│   └── pipelines/
├── integrations/
│   └── power-automate/
├── infrastructure/
│   ├── docker/
│   └── terraform/
├── migrations/
├── tests/
├── docs/
│   └── adr/
├── .github/
│   └── workflows/
├── AGENTS.md
├── SPEC.md
├── ARCHITECTURE.md
├── IMPLEMENTATION_PLAN.md
├── README.md
├── docker-compose.yml
└── .env.example
```

Adapt this structure to the existing repository where necessary.

Do not perform destructive restructuring solely to match this example.

## 8. Backend Development

Use explicit type annotations throughout Python code.

Use Pydantic models for API requests, responses, configuration and structured validation.

Separate API schemas from persistence models and domain entities where appropriate.

Keep FastAPI route handlers thin.

Route handlers should delegate business operations to application services.

Do not place substantial business logic inside controllers, database models or Celery task definitions.

Use dependency injection for repositories, services and external providers.

Use asynchronous I/O where it provides a genuine benefit.

Never perform blocking network or CPU-intensive operations directly inside asynchronous request handlers.

Long-running document processing, model training and workflow execution must run through background workers.

Implement consistent exception handling and structured error responses.

Never expose internal stack traces, credentials or sensitive infrastructure details through public API responses.

## 9. API Design

Use versioned REST APIs under `/api/v1`.

Maintain accurate OpenAPI documentation.

Implement:

- Consistent resource naming.
- Appropriate HTTP methods.
- Correct HTTP status codes.
- Pagination.
- Filtering.
- Sorting.
- Request validation.
- Response validation.
- Correlation identifiers.
- Idempotency keys for applicable mutations.
- Structured error responses.
- Authentication and authorisation.

Use HTTP 202 Accepted for asynchronous operations where appropriate.

Return durable processing identifiers for background jobs.

Avoid exposing database implementation details through API contracts.

Maintain backwards compatibility where practical.

Generate or validate frontend API types against backend OpenAPI contracts.

## 10. Database Engineering

PostgreSQL is the authoritative source of durable application state.

Use:

- UUID primary identifiers.
- Foreign key constraints.
- Appropriate indexes.
- Unique constraints.
- Explicit transaction boundaries.
- UTC timestamps.
- Tenant-aware queries.
- Versioned Alembic migrations.

Use relational columns for core business state.

Use JSONB for configurable schemas, workflow definitions and variable extraction payloads where appropriate.

Use decimal-compatible database types for monetary values.

Do not use floating-point arithmetic for financial calculations.

Prevent N+1 query patterns.

Use connection pooling and bounded query execution.

Never modify production database schemas outside controlled migrations.

Do not use automatic table creation as the production migration strategy.

Migrations must preserve existing data unless destructive changes are explicitly authorised.

Implement PostgreSQL row-level security where appropriate as defence in depth.

Application-level tenant authorisation remains mandatory.

## 11. Multi-Tenancy

Dispatch must support multiple organisations with strict isolation.

Every tenant-owned resource must be associated with an organisation identifier.

Tenant context must be derived from authenticated and authorised membership, not trusted directly from client-provided identifiers.

Enforce tenant isolation across:

- Database queries.
- Object storage.
- Background jobs.
- Workflow executions.
- Integration credentials.
- Model datasets.
- Evaluation results.
- Audit logs.
- Caches.

Background workers must explicitly restore and validate tenant context.

Prevent cross-tenant access through direct object references, search endpoints, exports and asynchronous callbacks.

Include automated cross-tenant security tests.

## 12. Authentication and Authorisation

Use Microsoft Entra ID through standard OpenID Connect flows for production enterprise authentication.

Use established authentication libraries.

Do not implement custom cryptographic authentication protocols.

Validate token signatures, issuers, audiences, expiry and relevant claims.

Implement role-based access control.

Initial roles:

- Administrator.
- Workflow designer.
- Operator.
- Reviewer.
- Auditor.

Enforce permissions on the backend for every protected operation.

Frontend visibility controls are not security controls.

Use least-privilege access.

Support a clearly documented local development authentication mechanism where necessary.

Development authentication must be explicitly disabled in production.

## 13. Document Ingestion

Support configurable ingestion through:

- File uploads.
- REST APIs.
- Incoming webhooks.
- Power Automate.
- Manual text input.
- External email ingestion workflows.

Validate:

- File size.
- MIME type.
- File signatures.
- Supported formats