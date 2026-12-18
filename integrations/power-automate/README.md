# Microsoft Power Automate Integration for Dispatch

Dispatch connects to Microsoft Power Automate through authenticated HTTP Request triggers so business teams can orchestrate Microsoft Teams approvals, SharePoint records, Outlook emails, Dynamics 365 / CRM updates, and ERP actions without hardcoding business processes in Dispatch.

## Setup Steps

1. In Power Automate, create an **Instant cloud flow** with the trigger **When an HTTP request is received**.
2. Restrict **Who can trigger the flow** to authenticated Microsoft Entra ID principals in your tenant (preferred over anonymous SAS URLs).
3. Paste the schema from `supplier-invoice-flow.json` into the trigger's **Request Body JSON Schema**.
4. Add your downstream actions (e.g. *Post adaptive card in Teams*, *Create item in SharePoint*, *Create ERP invoice*).
5. Copy the generated HTTP POST URL and register it in **Dispatch -> Integrations -> Add Integration** (`connector_type = power_automate`).
6. Configure authentication (`bearer` / OAuth 2.0) — secrets are stored in Azure Key Vault and never exposed to the frontend or LLM.
7. Click **Test Connection** to verify delivery, then bind the integration to any `Power Automate` node in the visual workflow editor.
