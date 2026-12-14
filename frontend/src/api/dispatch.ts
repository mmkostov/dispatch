import axios from "axios"
import { useTenantStore } from "@/stores/appStore"

const API_BASE = import.meta.env.VITE_API_URL || ""

export const apiClient = axios.create({
  baseURL: `${API_BASE}/api/v1`,
  headers: {
    "Content-Type": "application/json",
  },
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token")
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const tenantId = useTenantStore.getState().activeTenantId
  if (tenantId) {
    config.headers["X-Tenant-ID"] = tenantId
  }
  return config
})

export interface TenantMembership {
  tenant_id: string
  tenant_name: string
  tenant_slug: string
  role: string
}

export interface MeResponse {
  id: string
  email: string
  full_name: string
  is_superuser: boolean
  provider_mode: "fixture" | "azure"
  allow_local_auth: boolean
  entra_enabled: boolean
  memberships: TenantMembership[]
}

export interface OverviewMetrics {
  provider_mode: string
  documents_processed: number
  documents_needs_review: number
  executions_succeeded: number
  executions_failed: number
  executions_awaiting_approval: number
  pending_approvals: number
  automation_rate: number
  avg_processing_latency_ms: number
  estimated_ai_cost_usd: string
  total_llm_tokens: number
  classification_performance: {
    total_predictions: number
    average_confidence: number
    latest_eval_accuracy: number | null
    latest_eval_macro_f1: number | null
  }
  documents_by_status: Record<string, number>
  executions_by_status: Record<string, number>
  recent_activity: Array<{
    id: string
    action: string
    resource_type: string
    resource_id: string
    actor_email: string
    created_at: string
  }>
}

export interface DocumentSummary {
  id: string
  tenant_id: string
  filename: string
  mime_type: string
  size_bytes: number
  sha256_checksum: string
  is_duplicate: boolean
  source_channel: string
  language: string | null
  status: string
  document_type_id: string | null
  current_version: number
  created_at: string
  updated_at: string
}

export interface DocumentDetail extends DocumentSummary {
  extracted_text: string
  structured_data: Record<string, unknown>
  validation_errors: Array<{
    category: string
    field: string | null
    message: string
  }>
  fields: Array<{
    id: string
    field_name: string
    field_type: string
    value_json: unknown
    source_evidence: { page?: number; line?: number; snippet?: string }
    validation_status: string
    validation_message: string | null
    is_human_edited: boolean
  }>
  predictions: Array<{
    id: string
    predicted_label: string
    confidence: number
    probabilities_json: Record<string, number>
    classifier_source: string
    model_version: string
    provider_mode: string
    is_human_override: boolean
    created_at: string
  }>
  processing_jobs: Array<{
    id: string
    status: string
    current_stage: string
    provider_mode: string
    ocr_provider: string
    llm_model: string
    prompt_version: string
    tokens_input: number
    tokens_output: number
    estimated_cost_usd: string
    latency_ms: number
    error_message: string | null
    created_at: string
    completed_at: string | null
  }>
  executions: Array<{
    id: string
    workflow_id: string
    workflow_version: number
    status: string
    created_at: string
  }>
}

export interface DocumentTypeItem {
  id: string
  tenant_id: string
  name: string
  slug: string
  description: string
  classification_strategy: "traditional_ml_only" | "llm_only" | "hybrid" | "manual"
  confidence_threshold: number
  classification_examples: Array<Record<string, unknown>>
  validation_rules: Array<Record<string, unknown>>
  active_schema_id: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface SchemaFieldDef {
  name: string
  type:
    | "string"
    | "integer"
    | "decimal"
    | "boolean"
    | "date"
    | "currency"
    | "enum"
    | "array"
    | "object"
  required: boolean
  description?: string
  enum_values?: string[]
  item_type?: string
}

export interface ExtractionSchemaItem {
  id: string
  document_type_id: string
  name: string
  version: number
  status: string
  fields_definition: SchemaFieldDef[]
  json_schema: Record<string, unknown>
  published_at: string | null
  created_at: string
}

export interface WorkflowItem {
  id: string
  name: string
  description: string
  document_type_id: string | null
  trigger_event: string
  status: string
  active_version: number | null
  draft_definition: {
    nodes: Array<Record<string, unknown>>
    edges: Array<Record<string, unknown>>
  }
  retry_policy: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface ExecutionItem {
  id: string
  workflow_id: string
  workflow_version: number
  document_id: string | null
  correlation_id: string
  status: string
  current_node_id: string | null
  error_message: string | null
  retry_count: number
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface ExecutionDetail extends ExecutionItem {
  context_json: Record<string, unknown>
  steps: Array<{
    id: string
    node_id: string
    node_type: string
    node_label: string
    status: string
    attempt: number
    input_json: Record<string, unknown>
    output_json: Record<string, unknown>
    error_message: string | null
    started_at: string | null
    completed_at: string | null
  }>
}

export interface ApprovalItem {
  id: string
  execution_id: string
  document_id: string | null
  node_id: string
  title: string
  summary: string
  status: "pending" | "approved" | "rejected"
  reviewed_document_version: number
  decided_by: string | null
  comment: string | null
  decided_at: string | null
  created_at: string
}

export interface IntegrationItem {
  id: string
  name: string
  connector_type: string
  endpoint_url: string
  http_method: string
  auth_type: string
  has_secret: boolean
  timeout_seconds: number
  supports_idempotency: boolean
  headers_template: Record<string, string>
  payload_template: Record<string, unknown>
  is_active: boolean
  last_tested_at: string | null
  last_test_status: string | null
  created_at: string
}

export interface DatasetItem {
  id: string
  name: string
  description: string
  dataset_type: string
  sample_count: number
  leakage_checked: boolean
  leakage_warnings: string[]
  created_at: string
}

export interface ModelVersionItem {
  id: string
  name: string
  version: string
  model_type: string
  algorithm: string
  stage: "staging" | "production" | "archived"
  mlflow_run_id: string | null
  metrics_json: Record<string, unknown>
  quality_gate_passed: boolean
  promoted_at: string | null
  created_at: string
}

export interface EvaluationRunItem {
  id: string
  dataset_id: string
  model_version_id: string | null
  name: string
  evaluation_type: string
  status: string
  prompt_version: string
  provider_mode: string
  metrics_json: Record<string, unknown>
  item_results_json: Array<Record<string, unknown>>
  estimated_cost_usd: string
  completed_at: string | null
  created_at: string
}

export interface AuditEventItem {
  id: string
  actor_email: string
  action: string
  resource_type: string
  resource_id: string
  correlation_id: string
  details_json: Record<string, unknown>
  created_at: string
}

export interface MemberItem {
  membership_id: string
  user_id: string
  email: string
  full_name: string
  role: string
  is_active: boolean
  created_at: string
}

export const dispatchApi = {
  login: async (email: string, password: string) => {
    const form = new URLSearchParams()
    form.set("username", email)
    form.set("password", password)
    const { data } = await apiClient.post<{ access_token: string }>(
      "/auth/login",
      form,
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } },
    )
    return data
  },
  register: async (payload: {
    email: string
    password: string
    full_name: string
    organisation_name: string
  }) => {
    const { data } = await apiClient.post<{ access_token: string }>(
      "/auth/register",
      payload,
    )
    return data
  },
  me: async () => (await apiClient.get<MeResponse>("/auth/me")).data,
  metrics: async () => (await apiClient.get<OverviewMetrics>("/metrics")).data,

  // Documents
  listDocuments: async (params?: { status?: string; search?: string }) =>
    (
      await apiClient.get<{ items: DocumentSummary[]; total: number }>(
        "/documents",
        { params },
      )
    ).data,
  getDocument: async (id: string) =>
    (await apiClient.get<DocumentDetail>(`/documents/${id}`)).data,
  uploadDocument: async (file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return (
      await apiClient.post("/documents", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      })
    ).data
  },
  ingestText: async (payload: { title: string; content: string }) =>
    (await apiClient.post("/documents/text", payload)).data,
  updateDocumentFields: async (id: string, fields: Record<string, unknown>) =>
    (await apiClient.patch<DocumentDetail>(`/documents/${id}/fields`, { fields }))
      .data,
  overrideClassification: async (id: string, document_type_id: string) =>
    (
      await apiClient.patch<DocumentDetail>(`/documents/${id}/classification`, {
        document_type_id,
      })
    ).data,
  reprocessDocument: async (id: string) =>
    (await apiClient.post(`/documents/${id}/reprocess`)).data,

  // Document Types & Schemas
  listDocumentTypes: async () =>
    (await apiClient.get<DocumentTypeItem[]>("/document-types")).data,
  createDocumentType: async (payload: Record<string, unknown>) =>
    (await apiClient.post<DocumentTypeItem>("/document-types", payload)).data,
  deleteDocumentType: async (id: string) =>
    apiClient.delete(`/document-types/${id}`),
  listSchemas: async (document_type_id?: string) =>
    (
      await apiClient.get<ExtractionSchemaItem[]>("/schemas", {
        params: document_type_id ? { document_type_id } : undefined,
      })
    ).data,
  createSchema: async (payload: {
    document_type_id: string
    name: string
    fields_definition: SchemaFieldDef[]
    publish: boolean
  }) => (await apiClient.post<ExtractionSchemaItem>("/schemas", payload)).data,
  publishSchema: async (id: string) =>
    (await apiClient.post<ExtractionSchemaItem>(`/schemas/${id}/publish`)).data,

  // Workflows
  listWorkflows: async () =>
    (await apiClient.get<WorkflowItem[]>("/workflows")).data,
  getWorkflow: async (id: string) =>
    (await apiClient.get<WorkflowItem>(`/workflows/${id}`)).data,
  createWorkflow: async (payload: Record<string, unknown>) =>
    (await apiClient.post<WorkflowItem>("/workflows", payload)).data,
  updateWorkflow: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<WorkflowItem>(`/workflows/${id}`, payload)).data,
  publishWorkflow: async (id: string) =>
    (await apiClient.post(`/workflows/${id}/publish`)).data,
  testWorkflow: async (
    id: string,
    payload: {
      sample_context: Record<string, unknown>
      definition_override?: Record<string, unknown>
    },
  ) => (await apiClient.post(`/workflows/${id}/test`, payload)).data,

  // Executions
  listExecutions: async (params?: { status?: string }) =>
    (
      await apiClient.get<{ items: ExecutionItem[]; total: number }>(
        "/executions",
        { params },
      )
    ).data,
  getExecution: async (id: string) =>
    (await apiClient.get<ExecutionDetail>(`/executions/${id}`)).data,
  retryExecution: async (id: string) =>
    (await apiClient.post<ExecutionItem>(`/executions/${id}/retry`)).data,
  cancelExecution: async (id: string) =>
    (await apiClient.post<ExecutionItem>(`/executions/${id}/cancel`)).data,

  // Approvals
  listApprovals: async (status?: string) =>
    (
      await apiClient.get<ApprovalItem[]>("/approvals", {
        params: status ? { status } : undefined,
      })
    ).data,
  approve: async (id: string, comment?: string) =>
    (await apiClient.post<ApprovalItem>(`/approvals/${id}/approve`, { comment }))
      .data,
  reject: async (id: string, comment?: string) =>
    (await apiClient.post<ApprovalItem>(`/approvals/${id}/reject`, { comment }))
      .data,

  // Integrations
  listIntegrations: async () =>
    (await apiClient.get<IntegrationItem[]>("/integrations")).data,
  createIntegration: async (payload: Record<string, unknown>) =>
    (await apiClient.post<IntegrationItem>("/integrations", payload)).data,
  testIntegration: async (id: string, sample_context: Record<string, unknown>) =>
    (
      await apiClient.post(`/integrations/${id}/test`, { sample_context })
    ).data,

  // Evaluation & MLOps
  listDatasets: async () =>
    (await apiClient.get<DatasetItem[]>("/datasets")).data,
  createDataset: async (payload: Record<string, unknown>) =>
    (await apiClient.post<DatasetItem>("/datasets", payload)).data,
  listModels: async () =>
    (await apiClient.get<ModelVersionItem[]>("/models")).data,
  trainModel: async (payload: {
    dataset_id: string
    name: string
    algorithm: "tfidf_logreg" | "tfidf_svm"
    min_macro_f1_gate?: number
  }) => (await apiClient.post<ModelVersionItem>("/models/train", payload)).data,
  promoteModel: async (id: string) =>
    (await apiClient.post<ModelVersionItem>(`/models/${id}/promote`)).data,
  listEvaluations: async () =>
    (await apiClient.get<EvaluationRunItem[]>("/evaluations")).data,
  runEvaluation: async (payload: {
    name: string
    dataset_id: string
    model_version_id?: string | null
    evaluation_type: "classification" | "extraction" | "end_to_end"
    prompt_version?: string
  }) => (await apiClient.post<EvaluationRunItem>("/evaluations", payload)).data,

  // Audit & Tenants
  listAuditEvents: async (params?: { action?: string; correlation_id?: string }) =>
    (
      await apiClient.get<{ items: AuditEventItem[]; total: number }>(
        "/audit-events",
        { params },
      )
    ).data,
  createTenant: async (payload: { name: string; retention_days?: number }) =>
    (await apiClient.post("/tenants", payload)).data,
  updateCurrentTenant: async (payload: { name?: string; retention_days?: number }) =>
    (await apiClient.patch("/tenants/current", payload)).data,
  listMembers: async () =>
    (await apiClient.get<MemberItem[]>("/tenants/current/members")).data,
  addMember: async (payload: {
    email: string
    full_name?: string
    role: string
    password?: string
  }) => (await apiClient.post<MemberItem>("/tenants/current/members", payload)).data,
  updateMemberRole: async (membershipId: string, role: string) =>
    (
      await apiClient.patch<MemberItem>(
        `/tenants/current/members/${membershipId}`,
        { role },
      )
    ).data,
}
