terraform {
  required_version = ">= 1.7.0"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.14"
    }
  }
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy = false
    }
  }
}

data "azurerm_client_config" "current" {}

resource "azurerm_resource_group" "dispatch" {
  name     = "rg-${var.project_name}-${var.environment}"
  location = var.location
  tags     = var.tags
}

resource "azurerm_user_assigned_identity" "dispatch" {
  name                = "id-${var.project_name}-${var.environment}"
  resource_group_name = azurerm_resource_group.dispatch.name
  location            = azurerm_resource_group.dispatch.location
  tags                = var.tags
}

resource "azurerm_log_analytics_workspace" "dispatch" {
  name                = "log-${var.project_name}-${var.environment}"
  location            = azurerm_resource_group.dispatch.location
  resource_group_name = azurerm_resource_group.dispatch.name
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = var.tags
}

resource "azurerm_application_insights" "dispatch" {
  name                = "appi-${var.project_name}-${var.environment}"
  location            = azurerm_resource_group.dispatch.location
  resource_group_name = azurerm_resource_group.dispatch.name
  workspace_id        = azurerm_log_analytics_workspace.dispatch.id
  application_type    = "web"
  tags                = var.tags
}

resource "azurerm_storage_account" "documents" {
  name                            = replace("st${var.project_name}${var.environment}${var.unique_suffix}", "-", "")
  resource_group_name             = azurerm_resource_group.dispatch.name
  location                        = azurerm_resource_group.dispatch.location
  account_tier                    = "Standard"
  account_replication_type        = "GRS"
  min_tls_version                 = "TLS1_2"
  allow_nested_items_to_be_public = false
  tags                            = var.tags
}

resource "azurerm_storage_container" "documents" {
  name                  = "dispatch-documents"
  storage_account_id    = azurerm_storage_account.documents.id
  container_access_type = "private"
}

resource "azurerm_key_vault" "dispatch" {
  name                       = "kv-${var.project_name}-${var.environment}-${var.unique_suffix}"
  location                   = azurerm_resource_group.dispatch.location
  resource_group_name        = azurerm_resource_group.dispatch.name
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  enable_rbac_authorization  = true
  soft_delete_retention_days = 90
  purge_protection_enabled   = true
  tags                       = var.tags
}

resource "azurerm_postgresql_flexible_server" "dispatch" {
  name                   = "psql-${var.project_name}-${var.environment}-${var.unique_suffix}"
  resource_group_name    = azurerm_resource_group.dispatch.name
  location               = azurerm_resource_group.dispatch.location
  version                = "16"
  administrator_login    = var.postgres_admin_login
  administrator_password = var.postgres_admin_password
  sku_name               = var.postgres_sku
  storage_mb             = 32768
  backup_retention_days  = 14
  geo_redundant_backup_enabled = var.environment == "production"
  tags                   = var.tags
}

resource "azurerm_postgresql_flexible_server_database" "dispatch" {
  name      = "dispatch"
  server_id = azurerm_postgresql_flexible_server.dispatch.id
  charset   = "UTF8"
  collation = "en_US.utf8"
}

resource "azurerm_redis_cache" "dispatch" {
  name                 = "redis-${var.project_name}-${var.environment}-${var.unique_suffix}"
  location             = azurerm_resource_group.dispatch.location
  resource_group_name  = azurerm_resource_group.dispatch.name
  capacity             = 1
  family               = "C"
  sku_name             = "Standard"
  minimum_tls_version  = "1.2"
  non_ssl_port_enabled = false
  tags                 = var.tags
}

resource "azurerm_cognitive_account" "openai" {
  name                  = "oai-${var.project_name}-${var.environment}-${var.unique_suffix}"
  location              = var.openai_location
  resource_group_name   = azurerm_resource_group.dispatch.name
  kind                  = "OpenAI"
  sku_name              = "S0"
  custom_subdomain_name = "oai-${var.project_name}-${var.environment}-${var.unique_suffix}"
  tags                  = var.tags
}

resource "azurerm_cognitive_account" "doc_intelligence" {
  name                  = "docint-${var.project_name}-${var.environment}-${var.unique_suffix}"
  location              = azurerm_resource_group.dispatch.location
  resource_group_name   = azurerm_resource_group.dispatch.name
  kind                  = "FormRecognizer"
  sku_name              = "S0"
  custom_subdomain_name = "docint-${var.project_name}-${var.environment}-${var.unique_suffix}"
  tags                  = var.tags
}

resource "azurerm_container_app_environment" "dispatch" {
  name                       = "cae-${var.project_name}-${var.environment}"
  location                   = azurerm_resource_group.dispatch.location
  resource_group_name        = azurerm_resource_group.dispatch.name
  log_analytics_workspace_id = azurerm_log_analytics_workspace.dispatch.id
  tags                       = var.tags
}

resource "azurerm_container_app" "api" {
  name                         = "ca-${var.project_name}-api-${var.environment}"
  container_app_environment_id = azurerm_container_app_environment.dispatch.id
  resource_group_name          = azurerm_resource_group.dispatch.name
  revision_mode                = "Multiple"

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.dispatch.id]
  }

  ingress {
    external_enabled = true
    target_port      = 8000
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = var.environment == "production" ? 2 : 1
    max_replicas = 10

    container {
      name   = "dispatch-api"
      image  = var.container_image
      cpu    = 1.0
      memory = "2Gi"

      env {
        name  = "ENVIRONMENT"
        value = var.environment
      }
      env {
        name  = "DISPATCH_PROVIDER_MODE"
        value = "azure"
      }
      env {
        name  = "ALLOW_LOCAL_AUTH"
        value = "false"
      }
      env {
        name  = "AZURE_CLIENT_ID"
        value = azurerm_user_assigned_identity.dispatch.client_id
      }
      env {
        name  = "AZURE_STORAGE_ACCOUNT_URL"
        value = azurerm_storage_account.documents.primary_blob_endpoint
      }
      env {
        name  = "AZURE_KEYVAULT_URL"
        value = azurerm_key_vault.dispatch.vault_uri
      }
      env {
        name  = "AZURE_OPENAI_ENDPOINT"
        value = azurerm_cognitive_account.openai.endpoint
      }
      env {
        name  = "AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT"
        value = azurerm_cognitive_account.doc_intelligence.endpoint
      }
      env {
        name  = "APPLICATIONINSIGHTS_CONNECTION_STRING"
        value = azurerm_application_insights.dispatch.connection_string
      }
    }
  }
}

resource "azurerm_container_app" "worker" {
  name                         = "ca-${var.project_name}-worker-${var.environment}"
  container_app_environment_id = azurerm_container_app_environment.dispatch.id
  resource_group_name          = azurerm_resource_group.dispatch.name
  revision_mode                = "Single"

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.dispatch.id]
  }

  template {
    min_replicas = 1
    max_replicas = 8

    container {
      name    = "dispatch-worker"
      image   = var.container_image
      cpu     = 1.0
      memory  = "2Gi"
      command = ["celery", "-A", "app.workers.celery_app:celery_app", "worker", "--loglevel=info"]

      env {
        name  = "ENVIRONMENT"
        value = var.environment
      }
      env {
        name  = "DISPATCH_PROVIDER_MODE"
        value = "azure"
      }
      env {
        name  = "AZURE_CLIENT_ID"
        value = azurerm_user_assigned_identity.dispatch.client_id
      }
    }
  }
}

# Least-privilege RBAC for Managed Identity
resource "azurerm_role_assignment" "blob_contributor" {
  scope                = azurerm_storage_account.documents.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_user_assigned_identity.dispatch.principal_id
}

resource "azurerm_role_assignment" "kv_secrets_officer" {
  scope                = azurerm_key_vault.dispatch.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.dispatch.principal_id
}

resource "azurerm_role_assignment" "openai_user" {
  scope                = azurerm_cognitive_account.openai.id
  role_definition_name = "Cognitive Services OpenAI User"
  principal_id         = azurerm_user_assigned_identity.dispatch.principal_id
}

resource "azurerm_role_assignment" "docint_user" {
  scope                = azurerm_cognitive_account.doc_intelligence.id
  role_definition_name = "Cognitive Services User"
  principal_id         = azurerm_user_assigned_identity.dispatch.principal_id
}

resource "azurerm_consumption_budget_resource_group" "monthly" {
  name              = "budget-${var.project_name}-${var.environment}"
  resource_group_id = azurerm_resource_group.dispatch.id
  amount            = var.monthly_budget_usd
  time_grain        = "Monthly"

  time_period {
    start_date = "2026-01-01T00:00:00Z"
  }

  notification {
    enabled        = true
    threshold      = 80.0
    operator       = "GreaterThan"
    contact_emails = var.budget_alert_emails
  }
}
