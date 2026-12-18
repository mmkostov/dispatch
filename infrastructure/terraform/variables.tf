variable "project_name" {
  type    = string
  default = "dispatch"
}

variable "environment" {
  type    = string
  default = "staging"
}

variable "location" {
  type    = string
  default = "westeurope"
}

variable "openai_location" {
  type    = string
  default = "swedencentral"
}

variable "unique_suffix" {
  type    = string
  default = "001"
}

variable "container_image" {
  type        = string
  description = "Full container registry image URI for Dispatch"
}

variable "postgres_admin_login" {
  type    = string
  default = "dispatchadmin"
}

variable "postgres_admin_password" {
  type      = string
  sensitive = true
}

variable "postgres_sku" {
  type    = string
  default = "GP_Standard_D2s_v3"
}

variable "monthly_budget_usd" {
  type    = number
  default = 500
}

variable "budget_alert_emails" {
  type    = list(string)
  default = ["ops@dispatch.dev"]
}

variable "tags" {
  type = map(string)
  default = {
    application = "dispatch"
    managed_by  = "terraform"
  }
}
