# ADR 001: Modular Monolith Architecture and Provider Abstractions

- **Status:** Accepted
- **Date:** 2026-12-18

## Context
Dispatch combines document ingestion, OCR, hybrid ML/LLM classification, dynamic structured extraction, visual DAG workflow orchestration, human approvals, Power Automate integrations, MLOps evaluation, and multi-tenant governance.

## Decision
1. **Modular Monolith + Background Workers**: Keep all 13 domain modules inside a single deployable FastAPI codebase (`backend/app/modules/`) with explicit domain boundaries, backed by independently scalable Celery workers (`backend/app/workers/`) and a transactional outbox (`outbox_events`).
2. **Provider Abstraction Interfaces**: Isolate Azure Blob Storage, Azure Key Vault, Azure AI Document Intelligence, and Azure OpenAI behind Python `Protocol` interfaces in `backend/app/infrastructure/providers/` so services can be tested deterministically and swapped without rewriting domain logic.
3. **Deterministic Business Rules**: Workflow conditions are evaluated by a structured operator AST using `Decimal` arithmetic — arbitrary user-supplied Python/JS code is never executed.
4. **Defence-in-Depth Multi-Tenancy**: Every tenant-owned table enforces application-level `tenant_id` filtering derived from verified `memberships` plus PostgreSQL Row-Level Security (RLS) policies.

## Consequences
- Simple local development (`docker compose up`) and straightforward end-to-end testing without premature microservice operational overhead.
- Clear extraction seams if high-throughput ingestion or ML evaluation workloads later justify independent service deployment.
