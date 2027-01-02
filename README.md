# Dispatch

**Enterprise AI Document Intelligence and Business Process Automation Platform**

Dispatch transforms unstructured documents, emails, and API events into validated structured data, applies deterministic business rules, and executes configurable automated workflows across external systems (including Microsoft Power Automate) with human-in-the-loop approvals, hybrid ML + LLM classification, MLflow model evaluation, multi-tenant isolation, and full observability.

> **Core Principle:** *AI interprets information. Deterministic business rules make decisions. The workflow engine executes authorised actions.*

https://github.com/user-attachments/assets/d76bd3ac-0512-45a1-a49a-e36d7b375729

---

## Platform Tour

### Operations Overview
Live operational telemetry across document ingestion, hybrid classification, human review queues, workflow automation rate, pipeline latency, and model health, with one-click sample scenarios to test the pipeline end to end.

![Operations Overview](docs/media/overview.png)

### Document Inbox & Split-Pane Evidence Reviewer
Ingest PDFs, images, DOCX, TXT, CSV, JSON, emails, and webhooks with MIME/magic-byte validation and SHA-256 deduplication. Reviewers inspect extracted fields side-by-side against line-numbered source text and source snippets, override classifications, or save versioned field corrections.

![Document Inbox](docs/media/inbox.png)

![Document Detail & Evidence Reviewer](docs/media/document-detail.png)

### Human-in-the-Loop Approvals
High-stakes workflow branches (such as invoices over €1,000 or enterprise contracts over €50,000) pause durably in the Approvals queue. Reviewers inspect the linked document evidence and approve or reject with comments, automatically resuming or terminating the workflow with a full decision audit trail.

![Human Approvals](docs/media/approvals.png)

### Visual DAG Workflow Studio
Compose, validate, dry-run, and publish immutable versioned business process workflows on a React Flow canvas supporting 10 node types (`trigger`, `condition`, `transformation`, `external_api`, `power_automate`, `human_approval`, `notification`, `database_action`, `delay`, `end`) with safe `Decimal` rule evaluation.

![Visual Workflow Studio](docs/media/workflow-editor.png)

### Durable Execution Traces
Inspect every workflow execution with node-level inputs, outputs, error messages, retry counts, and one-click retry or cancellation for failed and reconciling runs.

![Workflow Executions](docs/media/executions.png)

### Model Evaluation & MLOps
Train local `scikit-learn` classifiers (TF-IDF + Logistic Regression / Calibrated Linear SVM) on labelled multilingual datasets, run classification or end-to-end evaluation suites with per-item failure analysis, and promote quality-gated models to production.

![Model Evaluation & MLOps](docs/media/evaluation.png)

---

## System Architecture

```mermaid
flowchart LR
    subgraph UI["Frontend (React + TypeScript + React Flow)"]
        Web["10 Enterprise Views\nOverview | Inbox | Doc Types | Workflows\nExecutions | Approvals | Integrations\nModel Evaluation | Audit Logs | Settings"]
    end

    subgraph API["FastAPI Modular Monolith (/api/v1)"]
        Auth["Entra ID OIDC / Local Dev JWT\nRBAC (5 Roles) + Tenant Context"]
        Core["13 Domain Modules\nValidation · DAG Engine · Approvals\nHybrid ML/LLM · Evaluation · Audit"]
        Outbox["Transactional Outbox"]
    end

    subgraph Workers["Celery Workers + Beat (Redis)"]
        Pipeline["Document Pipeline\nOCR -> Hybrid Classify -> Extract -> Validate"]
        FlowExec["Durable Workflow Engine\n10 Node Types · Retries · Reconciliation"]
    end

    subgraph Data["Data & Observability"]
        PG["PostgreSQL 18\n(22 Tables + JSONB + RLS)"]
        MLflow["MLflow Tracking"]
        Obs["OpenTelemetry · Prometheus · Grafana"]
    end

    subgraph Providers["Provider Abstractions (Azure / Local Fixture)"]
        Azure["Azure Blob · Key Vault\nDoc Intelligence · Azure OpenAI"]
        Ext["Power Automate · REST · Webhooks\nTeams · Outlook · SharePoint"]
    end

    Web -->|REST API| Auth --> Core --> PG
    Core --> Outbox --> Workers
    Pipeline --> Azure & PG
    FlowExec --> Ext & PG
    Core & Workers --> MLflow & Obs
```

---

## Key Capabilities

- **Multi-Tenant Security & RBAC**: Strict organisation isolation enforced in application queries and PostgreSQL Row-Level Security (RLS), Microsoft Entra ID OIDC support (plus dev-only local auth), 5 RBAC roles (`administrator`, `workflow_designer`, `operator`, `reviewer`, `auditor`), PII log redaction, and SSRF egress URL validation.
- **Intelligent Document Ingestion**: File upload (PDF, PNG, JPEG, DOCX, TXT, CSV, JSON), manual text, and webhook/Power Automate/email endpoints with MIME + magic-byte validation, malicious content scanning, SHA-256 deduplication, and `202 Accepted` async processing.
- **Hybrid ML + Generative AI**: Local `scikit-learn` TF-IDF + calibrated Logistic Regression / Linear SVM classifier with dataset leakage checks and MLflow tracking, paired with Azure OpenAI structured outputs and Azure AI Document Intelligence (using local parsing for machine-readable files to minimise cost).
- **Dynamic Extraction & Validation**: Visual schema builder supporting 9 field types (`string`, `integer`, `decimal`, `boolean`, `date`, `currency`, `enum`, `array`, `object`), compiled to JSON Schema with independent validation (`missing_field`, `invalid_value`, `unsupported_document_type`, `conflicting_information`, `uncertain_extraction`) and source evidence tracking.
- **Visual Workflow Builder & Durable Engine**: React Flow canvas supporting all 10 node types (`trigger`, `condition`, `transformation`, `external_api`, `power_automate`, `human_approval`, `notification`, `database_action`, `delay`, `end`), DAG cycle validation, safe `Decimal` rule evaluation (no `eval`), dry-run testing, immutable published versions, pause/resume approvals, retries, and reconciliation.
- **3 Seeded Configurable Scenarios** (stored as normal editable/deletable tenant data, with zero hardcoded business logic): Supplier Invoice Processing, Customer Request Routing, and Contract Deadline Management.

---

## How to Run

### Option 1: Full Docker Compose Stack (Recommended)

Starts PostgreSQL 18, Redis 7, Dispatch API + Frontend, Celery Worker, Celery Beat, MLflow, Prometheus, and Grafana (all bound to `127.0.0.1` only):

```bash
make setup
docker compose up -d --build
```

`make setup` generates a local `.env` with unique random credentials for PostgreSQL, JWT signing, the seeded admin account, and Grafana, enables local-dev opt-ins (`ALLOW_LOCAL_AUTH=true`, `ALLOW_PRIVATE_EGRESS_URLS=true`), and prints your Dispatch and Grafana logins once in the terminal. Compose fails closed if required secrets are missing.

Once healthy:
- **Dispatch Web App & API**: http://localhost:8010 (Swagger/OpenAPI: http://localhost:8010/docs)
- **MLflow Tracking UI**: http://localhost:5000
- **Prometheus**: http://localhost:9090
- **Grafana**: http://localhost:3002 (anonymous access disabled; sign in with the credentials printed by `make setup`)

### Option 2: Direct Local Development (Hot Reload)

Requires local PostgreSQL (`dispatch` database) and Redis (or run `docker compose up -d db redis`):

```bash
# 1. Backend
uv sync --package app --dev
cd backend
uv run alembic upgrade head
uv run python -m app.initial_data
uv run fastapi dev app/main.py

# 2. Frontend (separate terminal)
bun install
cd frontend
bun run dev
```

Frontend dev server runs at http://localhost:5173 (pointing to backend on http://localhost:8000).

### Option 3: Live Azure Mode

By default, local runs use `DISPATCH_PROVIDER_MODE=fixture` (clearly badged as **Fixture Mode** in the UI) so you can test the entire platform without paid cloud keys. To connect live Azure services, set in `.env`:

```bash
DISPATCH_PROVIDER_MODE=azure
AZURE_STORAGE_ACCOUNT_URL=https://<account>.blob.core.windows.net
AZURE_KEYVAULT_URL=https://<vault>.vault.azure.net/
AZURE_OPENAI_ENDPOINT=https://<resource>.openai.azure.com/
AZURE_OPENAI_DEPLOYMENT=gpt-4o
AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT=https://<resource>.cognitiveservices.azure.com/
```

Authenticate locally with `az login` (`DefaultAzureCredential`) or Managed Identity in Azure Container Apps.

---

## Baseline Classifier Benchmark

Evaluated with `tfidf_logreg` on the 60-document multilingual benchmark ([ml/datasets/synthetic_business_docs.json](ml/datasets/synthetic_business_docs.json): 20 per class, ~35% German/Bulgarian, stratified 42 train / 18 held-out test, zero cross-split leakage warnings). **Synthetic dataset — real-world performance will differ.**

- **5-fold Train CV Macro F1**: `0.9271`
- **Held-out Test (18 docs)**: **Macro F1 `0.8821`** · Accuracy `0.8889` · Macro Precision `0.9048` · Macro Recall `0.8889`

| Class | Precision | Recall | F1 | Support |
| :--- | :---: | :---: | :---: | :---: |
| `customer-request` | 1.0000 | 0.6667 | 0.8000 | 6 |
| `service-contract` | 0.8571 | 1.0000 | 0.9231 | 6 |
| `supplier-invoice` | 0.8571 | 1.0000 | 0.9231 | 6 |

**Confusion Matrix (rows = true, cols = predicted):** `customer-request` confused once with `supplier-invoice` and once with `service-contract`; `service-contract` (6/6) and `supplier-invoice` (6/6) had zero false negatives.

**Named Held-Out Failures (2 / 18):**
- `req-test-04` (`customer-request` → `supplier-invoice`, conf `0.41`): Pro-forma budget quote request containing line items, VAT, and Net 30 billing vocabulary.
- `req-test-05` (`customer-request` → `service-contract`, conf `0.44`): Customer SLA inquiry quoting an MSA renewal deadline and auto-renewal clause.

Both misclassifications fall well below the `0.75` hybrid confidence threshold, triggering LLM escalation in Dispatch's hybrid classification pipeline. Reproduce locally:

```bash
uv run python ml/training/train_classifier.py --dataset ml/datasets/synthetic_business_docs.json --tenant-id benchmark --model-name dispatch-clf --version v1
uv run python ml/evaluation/run_eval.py --dataset ml/datasets/synthetic_business_docs.json --artifact /tmp/dispatch-models/benchmark/dispatch-clf_v1.joblib
```

---

## Running Tests & Quality Checks

```bash
# Backend unit, integration, ML, and multi-tenant security tests
cd backend && uv run pytest -v

# Backend linting & static type checking
cd backend && uv run ruff check app tests && uv run mypy app

# Frontend unit tests & TypeScript/Vite production build
cd frontend && bun run test:unit && bun run build

# End-to-end Playwright tests (defaults to http://localhost:5173, or pass PLAYWRIGHT_BASE_URL=http://localhost:8010 for Docker Compose)
cd frontend && bun run test
```

---

## Documentation

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Azure Terraform provisioning, migrations, rollback, backup/restore, and budget alerts.
- [docs/adr/001-modular-monolith-and-provider-abstractions.md](docs/adr/001-modular-monolith-and-provider-abstractions.md): Architecture decision record.
- [integrations/power-automate/README.md](integrations/power-automate/README.md): Microsoft Power Automate HTTP trigger setup.
