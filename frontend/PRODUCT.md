# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Operations teams & business reviewers** (finance, legal, procurement, customer operations) who triage incoming documents in the Inbox, inspect extracted fields against source evidence, correct anomalies, and approve or reject high-stakes workflow actions.
- **Workflow designers & IT/automation engineers** who define custom document types, author versioned extraction schemas, compose DAG automation workflows in the visual editor, wire Power Automate / REST / webhook connectors, and evaluate or promote classification models.
- **Compliance auditors & tenant administrators** who verify append-only audit trails, inspect execution histories, manage multi-tenant organisations, enforce retention policies, and assign least-privilege RBAC roles.

## Product Purpose

Dispatch transforms unstructured business documents, emails, and API events into validated structured data, evaluates deterministic business rules, and executes authorised external workflows with human-in-the-loop oversight.

Success means organisations move from manual document triage to auditable, high-automation operations where every automated action is backed by schema validation, source evidence, versioned workflow definitions, and measurable ML performance.

## Positioning

**AI interprets information. Deterministic business rules make decisions. The workflow engine executes authorised actions.**

Unlike brittle single-purpose OCR tools or unrestricted autonomous AI agents, Dispatch separates probabilistic extraction (hybrid traditional ML + Azure OpenAI) from deterministic rule evaluation (safe operator AST with `Decimal` precision, never `eval`), immutable DAG workflow snapshots, human approval gates, and quality-gated MLflow model promotion—without hardcoding any industry or business process.

## Operating Context

- **Primary workspace:** Desktop-first B2B SaaS control plane across 10 core operational sections: Overview, Inbox (+ Document Detail), Document Types, Workflows (+ React Flow Visual Editor), Executions, Approvals, Integrations, Model Evaluation, Audit Logs, and Settings.
- **External ecosystem:** Microsoft Power Automate (HTTP-triggered cloud flows), Microsoft Entra ID (OIDC), Azure OpenAI, Azure AI Document Intelligence, Azure Blob Storage, Azure Key Vault, Microsoft Teams/Outlook/SharePoint connectors, generic REST APIs, webhooks, MLflow, Prometheus, and Grafana.
- **Document formats & languages:** PDF, PNG, JPEG, DOCX, TXT, CSV, and JSON across English, German, and Bulgarian.

## Capabilities and Constraints

- **Multi-tenant isolation:** Strict organisation boundaries enforced via authenticated memberships and PostgreSQL Row-Level Security; every user session operates within an explicit active tenant context.
- **Role-based access control:** Five backend-enforced roles: `administrator`, `workflow_designer`, `operator`, `reviewer`, and `auditor`.
- **Execution truthfulness:** Local runs without live Azure credentials operate in explicitly badged **Fixture Mode** (`DISPATCH_PROVIDER_MODE=fixture`); simulated results must never be presented as live Azure AI or live external delivery.
- **No fabricated telemetry:** Every dashboard metric, chart, and evaluation score must be calculated from persisted system data.
- **No automatic production retraining:** Model promotion to production requires passing explicit quality gates and human authorisation.
- **Security posture:** Uploaded documents are treated as untrusted data; prompt-injection delimiters, magic-byte/MIME validation, malicious content scanning, PII log redaction, and SSRF egress allowlists are mandatory.

## Brand Commitments

- **Product name:** Dispatch (standalone, industry-agnostic enterprise software).
- **Voice & tone:** Crisp, factual, calm, and operational—written for domain experts and engineers. Prefer precise status terms (`awaiting approval`, `awaiting reconciliation`, `missing_field`, `v2 published`) over marketing copy or celebratory filler.
- **Binding visual constraint:** Follow `frontend/DESIGN.md` (Dispatch Desk): warm paper and ink, one vermilion signal, serif display titles, ledger rules instead of cards. Restrained, practical, distinctive; no generic SaaS card grids, gradients or decorative charts.

## Evidence on Hand

- Three configurable, editable/deletable seeded scenarios in `backend/app/core/seed.py`: Supplier Invoice Processing, Customer Request Routing, and Contract Deadline Management.
- Synthetic multilingual (EN/DE/BG) labelled dataset at `ml/datasets/synthetic_business_docs.json` for real `scikit-learn` training and evaluation.
- Power Automate flow template at `integrations/power-automate/supplier-invoice-flow.json`.
- **Absences not to fabricate:** No customer testimonials, logos, pricing tiers, or third-party benchmark claims exist; never invent them.

## Product Principles

1. **Evidence before automation:** Every extracted value surfaces its source snippet and validation status so reviewers can verify decisions in seconds.
2. **Deterministic authority:** Business routing, thresholds, and external side effects are governed by explicit, testable rules—never unchecked model confidence.
3. **Auditability as a first-class surface:** Versions, approvals, overrides, retries, and correlation IDs are visible inline where operators work, not buried in logs.
4. **Honest system state:** Surface real latency, token cost, provider mode (`Fixture Mode` vs `Azure Live`), and explicit failure/reconciliation states without hiding friction.
5. **Industry-agnostic configurability:** Document types, extraction schemas, workflows, and integrations are user-authored data, never hardcoded assumptions.

## Accessibility & Inclusion

- Enterprise keyboard-navigable controls, visible focus rings (`focus-visible`), WCAG AA contrast in both light and dark themes, tabular numeric alignment for financial/metric columns, and color-independent status labels (always pairing status text with color).
