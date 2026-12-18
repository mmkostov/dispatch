import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { AlertTriangle, ArrowLeft, RefreshCw, Save } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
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
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded bg-muted" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="atlas-panel h-96 animate-pulse" />
          <div className="atlas-panel h-96 animate-pulse" />
        </div>
      </div>
    )
  }

  const latestJob = doc.processing_jobs[0]
  const latestPred = doc.predictions[0]
  const textLines = (doc.extracted_text || "(No text extracted)").split("\n")

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/inbox"
            className="tactile inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Back to Inbox"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{doc.filename}</h1>
              <StatusPill status={doc.status} />
              <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                v{doc.current_version}
              </span>
            </div>
            <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
              SHA-256 {doc.sha256_checksum.slice(0, 16)} · {doc.mime_type} ·{" "}
              {(doc.size_bytes / 1024).toFixed(1)} KB
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={reprocessMutation.isPending}
            onClick={() => reprocessMutation.mutate()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reprocess
          </Button>
          <Button
            disabled={saveFieldsMutation.isPending}
            onClick={() => saveFieldsMutation.mutate()}
          >
            <Save className="h-3.5 w-3.5" />
            Save Corrections
          </Button>
        </div>
      </div>

      {doc.validation_errors.length > 0 && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/8 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Validation Issues ({doc.validation_errors.length})
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {doc.validation_errors.map((err, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                  {err.category}
                </span>
                <span>{err.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Split-Pane Reviewer Workbench */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="atlas-panel flex flex-col overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Source Document Text
            </h2>
            <span className="font-mono text-[11px] uppercase text-muted-foreground">
              {doc.language || "unknown"} · {doc.source_channel}
            </span>
          </div>
          <div className="max-h-[520px] flex-1 overflow-auto bg-background/60 p-3 font-mono text-xs leading-relaxed">
            {textLines.map((line, idx) => (
              <div key={idx} className="flex gap-3 rounded px-1 hover:bg-accent/50">
                <span className="w-7 shrink-0 select-none text-right text-[11px] tabular-nums text-muted-foreground/55">
                  {idx + 1}
                </span>
                <span className="whitespace-pre-wrap break-words text-foreground">
                  {line || " "}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="atlas-panel flex flex-col overflow-hidden lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="text-xs">
              <span className="text-muted-foreground">Classification: </span>
              <span className="font-semibold text-foreground">
                {latestPred?.predicted_label || "Unclassified"}
              </span>
              {latestPred && (
                <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-primary">
                  {(latestPred.confidence * 100).toFixed(1)}% · {latestPred.classifier_source}
                </span>
              )}
            </div>
            {docTypes && (
              <Select
                value={doc.document_type_id || ""}
                onValueChange={(val) => overrideTypeMutation.mutate(val)}
              >
                <SelectTrigger className="h-7 w-44 text-xs">
                  <SelectValue placeholder="Override type..." />
                </SelectTrigger>
                <SelectContent>
                  {docTypes.map((dt) => (
                    <SelectItem key={dt.id} value={dt.id} className="text-xs">
                      {dt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="max-h-[470px] flex-1 divide-y divide-border overflow-auto">
            {doc.fields.length === 0 ? (
              <div className="px-4 py-12 text-center text-xs text-muted-foreground">
                No structured fields extracted for this document yet.
              </div>
            ) : (
              doc.fields.map((f) => (
                <div key={f.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {f.field_name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {f.field_type}
                      </span>
                      {f.is_human_edited && (
                        <span className="rounded bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          edited
                        </span>
                      )}
                      {f.validation_status !== "valid" && (
                        <StatusPill status={f.validation_status} />
                      )}
                    </div>
                  </div>
                  <Input
                    value={editedValues[f.field_name] ?? ""}
                    onChange={(e) =>
                      setEditedValues((prev) => ({
                        ...prev,
                        [f.field_name]: e.target.value,
                      }))
                    }
                  />
                  {f.source_evidence?.snippet && (
                    <p className="truncate rounded-md border border-border bg-background/70 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
                      p.{f.source_evidence.page ?? 1} · L{f.source_evidence.line ?? "?"}: &ldquo;
                      {f.source_evidence.snippet}&rdquo;
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Telemetry Strip */}
      <div className="atlas-panel grid divide-y divide-border text-xs sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
        <div className="px-4 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            OCR Provider
          </div>
          <div className="mt-1 font-mono text-xs">{latestJob?.ocr_provider || "—"}</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Model &amp; Prompt
          </div>
          <div className="mt-1 truncate font-mono text-xs">
            {latestJob ? `${latestJob.llm_model} (${latestJob.prompt_version})` : "—"}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Latency
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums">
            {latestJob ? `${latestJob.latency_ms} ms` : "—"}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Tokens &amp; Cost
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums">
            {latestJob
              ? `${latestJob.tokens_input + latestJob.tokens_output} tok · $${Number(latestJob.estimated_cost_usd).toFixed(4)}`
              : "—"}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Workflow Runs
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {doc.executions.length === 0 ? (
              <span className="text-muted-foreground">None</span>
            ) : (
              doc.executions.map((ex) => <StatusPill key={ex.id} status={ex.status} />)
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
