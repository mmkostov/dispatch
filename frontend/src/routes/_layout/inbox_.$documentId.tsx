import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { AlertTriangle, ArrowLeft, RefreshCw, Save } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusBadge } from "@/routes/_layout/inbox"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export const Route = createFileRoute("/_layout/inbox_/$documentId")({
  component: DocumentDetailPage,
})

function DocumentDetailPage() {
  const { documentId } = Route.useParams()
  const queryClient = useQueryClient()
  const [editedValues, setEditedValues] = useState<Record<string, string>>({})

  const { data: doc, isLoading } = useQuery({
    queryKey: ["document", documentId],
    queryFn: () => dispatchApi.getDocument(documentId),
  })

  const { data: docTypes } = useQuery({
    queryKey: ["document-types"],
    queryFn: dispatchApi.listDocumentTypes,
  })

  useEffect(() => {
    if (doc?.fields) {
      const next: Record<string, string> = {}
      for (const f of doc.fields) {
        next[f.field_name] =
          f.value_json === null || f.value_json === undefined
            ? ""
            : typeof f.value_json === "object"
              ? JSON.stringify(f.value_json)
              : String(f.value_json)
      }
      setEditedValues(next)
    }
  }, [doc])

  const saveFieldsMutation = useMutation({
    mutationFn: () => dispatchApi.updateDocumentFields(documentId, editedValues),
    onSuccess: () => {
      toast.success("Field corrections saved as new document version")
      queryClient.invalidateQueries({ queryKey: ["document", documentId] })
    },
    onError: () => toast.error("Failed to save corrections"),
  })

  const overrideTypeMutation = useMutation({
    mutationFn: (typeId: string) =>
      dispatchApi.overrideClassification(documentId, typeId),
    onSuccess: () => {
      toast.success("Classification updated")
      queryClient.invalidateQueries({ queryKey: ["document", documentId] })
    },
  })

  const reprocessMutation = useMutation({
    mutationFn: () => dispatchApi.reprocessDocument(documentId),
    onSuccess: () => {
      toast.success("Reprocessing queued")
      queryClient.invalidateQueries({ queryKey: ["document", documentId] })
    },
  })

  if (isLoading || !doc) {
    return <p className="text-xs text-muted-foreground">Loading document...</p>
  }

  const latestJob = doc.processing_jobs[0]
  const latestPred = doc.predictions[0]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/inbox"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border hover:bg-accent"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">{doc.filename}</h1>
              <StatusBadge status={doc.status} />
              <Badge variant="outline" className="font-mono text-[11px]">
                v{doc.current_version}
              </Badge>
            </div>
            <p className="font-mono text-[11px] text-muted-foreground">
              SHA-256: {doc.sha256_checksum.slice(0, 16)}... · {doc.mime_type} ·{" "}
              {(doc.size_bytes / 1024).toFixed(1)} KB
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={reprocessMutation.isPending}
            onClick={() => reprocessMutation.mutate()}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Reprocess
          </Button>
          <Button
            size="sm"
            disabled={saveFieldsMutation.isPending}
            onClick={() => saveFieldsMutation.mutate()}
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            Save Reviewer Corrections
          </Button>
        </div>
      </div>

      {/* Validation Errors */}
      {doc.validation_errors.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Validation Issues ({doc.validation_errors.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            {doc.validation_errors.map((err, i) => (
              <div key={i} className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {err.category}
                </Badge>
                <span>{err.message}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Split View: Original Text Preview + Structured Extraction */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Document Preview &amp; Extracted Text
            </CardTitle>
            <CardDescription className="text-xs">
              Language: {(doc.language || "unknown").toUpperCase()} · Source:{" "}
              {doc.source_channel}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
              {doc.extracted_text || "(No text extracted)"}
            </pre>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {/* Classification card */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Classification</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-muted-foreground">Predicted: </span>
                  <span className="font-semibold">
                    {latestPred?.predicted_label || "Unclassified"}
                  </span>
                  {latestPred && (
                    <span className="ml-2 font-mono text-muted-foreground">
                      ({(latestPred.confidence * 100).toFixed(1)}% ·{" "}
                      {latestPred.classifier_source} · {latestPred.model_version})
                    </span>
                  )}
                </div>
                {docTypes && (
                  <Select
                    value={doc.document_type_id || ""}
                    onValueChange={(val) => overrideTypeMutation.mutate(val)}
                  >
                    <SelectTrigger className="h-7 w-48 text-xs">
                      <SelectValue placeholder="Override type..." />
                    </SelectTrigger>
                    <SelectContent>
                      {docTypes.map((dt) => (
                        <SelectItem key={dt.id} value={dt.id}>
                          {dt.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Structured Fields & Source Evidence */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                Extracted Fields &amp; Source Evidence
              </CardTitle>
              <CardDescription className="text-xs">
                Review or edit fields below. Corrections create a new versioned snapshot.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {doc.fields.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No structured fields extracted for this document yet.
                </p>
              ) : (
                doc.fields.map((f) => (
                  <div
                    key={f.id}
                    className="space-y-1 rounded-md border bg-card p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium">
                        {f.field_name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary" className="text-[10px]">
                          {f.field_type}
                        </Badge>
                        {f.is_human_edited && (
                          <Badge variant="outline" className="text-[10px]">
                            Edited
                          </Badge>
                        )}
                        {f.validation_status !== "valid" && (
                          <Badge variant="destructive" className="text-[10px]">
                            {f.validation_status}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <Input
                      className="h-8 text-xs"
                      value={editedValues[f.field_name] ?? ""}
                      onChange={(e) =>
                        setEditedValues((prev) => ({
                          ...prev,
                          [f.field_name]: e.target.value,
                        }))
                      }
                    />
                    {f.source_evidence?.snippet && (
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        Evidence (p.{f.source_evidence.page ?? 1}, line{" "}
                        {f.source_evidence.line ?? "?"}): &ldquo;
                        {f.source_evidence.snippet}&rdquo;
                      </p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Processing Metadata & Linked Executions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Processing History &amp; Cost
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {latestJob ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-muted-foreground">OCR Provider:</span>{" "}
                  <span className="font-mono">{latestJob.ocr_provider || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Model / Prompt:</span>{" "}
                  <span className="font-mono">
                    {latestJob.llm_model} ({latestJob.prompt_version})
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Latency:</span>{" "}
                  <span className="font-mono">{latestJob.latency_ms} ms</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Tokens / Cost:</span>{" "}
                  <span className="font-mono">
                    {latestJob.tokens_input + latestJob.tokens_output} tok / $
                    {Number(latestJob.estimated_cost_usd).toFixed(4)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground">No processing jobs recorded.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Associated Workflow Executions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {doc.executions.length === 0 ? (
              <p className="text-muted-foreground">
                No workflow executions triggered for this document.
              </p>
            ) : (
              doc.executions.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <span className="font-mono">{ex.id.slice(0, 8)} (v{ex.workflow_version})</span>
                  <StatusBadge status={ex.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
