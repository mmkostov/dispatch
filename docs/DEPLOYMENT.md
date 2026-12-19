# Dispatch — Cloud Deployment & Operational Runbook

## Execution Profiles

1. **Local Development (`DISPATCH_PROVIDER_MODE=fixture`)**: Docker Compose with PostgreSQL 18, Redis 7, API, Celery Worker, Celery Beat, MLflow, Prometheus, and Grafana. Uses local storage and a clearly badged fixture AI provider when Azure credentials are not supplied.
2. **Production (`DISPATCH_PROVIDER_MODE=azure`)**: Managed Azure infrastructure provisioned via `infrastructure/terraform/` with `ALLOW_LOCAL_AUTH=false`, Microsoft Entra ID OIDC, Managed Identities (`DefaultAzureCredential`), Azure Key Vault, Azure Blob Storage, Azure OpenAI, Azure AI Document Intelligence, Azure Database for PostgreSQL Flexible Server, and Azure Managed Redis.

## Provisioning with Terraform

```bash
cd infrastructure/terraform
terraform init
terraform plan \
  -var="environment=production" \
  -var="container_image=<acr>.azurecr.io/dispatch:<sha>" \
  -var="postgres_admin_password=<strong-password>"
terraform apply
```

## Controlled Database Migrations

Never use `create_all` in production. Apply Alembic migrations via a one-off container job before shifting traffic to new revisions:

```bash
alembic upgrade head
```

## Rollback Procedures

### Application Rollback (Azure Container Apps)
Container Apps uses `revision_mode = "Multiple"`. To roll back immediately to the previous healthy revision:

```bash
az containerapp ingress traffic set \
  --name ca-dispatch-api-production \
  --resource-group rg-dispatch-production \
  --revision-weight <previous-revision>=100
```

### Database Rollback
Downgrade a single revision only after confirming no destructive schema drop occurred:

```bash
alembic downgrade -1
```

## Backup & Restore (PostgreSQL Flexible Server)

- Automated backups are enabled with 14-day retention and geo-redundancy in production (`geo_redundant_backup_enabled = true`).
- Point-in-Time Restore (PITR):

```bash
az postgres flexible-server restore \
  --resource-group rg-dispatch-production \
  --name psql-dispatch-production-restored \
  --source-server psql-dispatch-production-001 \
  --restore-time "2026-12-18T12:00:00Z"
```

## Budget Alerts & Health Checks

- Monthly Azure Consumption Budget alert is provisioned in Terraform (`azurerm_consumption_budget_resource_group.monthly`) at 80% threshold.
- Health check endpoint: `GET /api/v1/health`
- Prometheus metrics endpoint: `GET /metrics`
