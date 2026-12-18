output "api_fqdn" {
  value = azurerm_container_app.api.ingress[0].fqdn
}

output "storage_account_url" {
  value = azurerm_storage_account.documents.primary_blob_endpoint
}

output "key_vault_uri" {
  value = azurerm_key_vault.dispatch.vault_uri
}

output "openai_endpoint" {
  value = azurerm_cognitive_account.openai.endpoint
}

output "document_intelligence_endpoint" {
  value = azurerm_cognitive_account.doc_intelligence.endpoint
}

output "managed_identity_client_id" {
  value = azurerm_user_assigned_identity.dispatch.client_id
}
