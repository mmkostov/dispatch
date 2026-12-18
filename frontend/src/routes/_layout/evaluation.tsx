import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Award, Cpu, Play } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export const Route = createFileRoute("/_layout/evaluation")({
  component: EvaluationPage,
})

function EvaluationPage() {
  const queryClient = useQueryClient()
  const [modelName, setModelName] = useState("dispatch-tfidf-classifier")
  const [algorithm, setAlgorithm] = useState<"tfidf_logreg" | "tfidf_svm">("tfidf_logreg")
  const [evalName, setEvalName] = useState("Baseline Evaluation Run")
  const [evalType, setEvalType] = useState<"classification" | "extraction" | "end_to_end">(
    "end_to_end",
  )
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>("")
  const [selectedModelId, setSelectedModelId] = useState<string>("llm")
  const [inspectRunId, setInspectRunId] = useState<string | null>(null)

  const { data: datasets } = useQuery({
    queryKey: ["datasets"],
    queryFn: dispatchApi.listDatasets,
  })
  const { data: models } = useQuery({
    queryKey: ["models"],
    queryFn: dispatchApi.listModels,
  })
  const { data: evaluations } = useQuery({
    queryKey: ["evaluations"],
    queryFn: dispatchApi.listEvaluations,
  })

  const activeDatasetId = selectedDatasetId || datasets?.[0]?.id || ""

  const trainMutation = useMutation({
    mutationFn: () =>
      dispatchApi.trainModel({
        dataset_id: activeDatasetId,
        name: modelName,
        algorithm,
        min_macro_f1_gate: 0.65,
      }),
    onSuccess: (mv) => {
      toast.success(
        `Trained ${mv.name} ${mv.version} (Macro-F1: ${Number(mv.metrics_json.macro_f1 ?? 0).toFixed(2)})`,
      )
      queryClient.invalidateQueries({ queryKey: ["models"] })
    },
    onError: () => toast.error("Model training failed"),
  })

  const promoteMutation = useMutation({
    mutationFn: dispatchApi.promoteModel,
    onSuccess: (mv) => {
      toast.success(`Promoted ${mv.name} ${mv.version} to production`)
      queryClient.invalidateQueries({ queryKey: ["models"] })
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Promotion failed quality gate"
      toast.error(msg)
    },
  })

  const evalMutation = useMutation({
    mutationFn: () =>
      dispatchApi.runEvaluation({
        name: evalName,
        dataset_id: activeDatasetId,
        model_version_id: selectedModelId === "llm" ? null : selectedModelId,
        evaluation_type: evalType,
      }),
    onSuccess: (run) => {
      toast.success(
        `Evaluation complete — Accuracy: ${((Number(run.metrics_json.accuracy) || 0) * 100).toFixed(1)}%`,
      )
      setInspectRunId(run.id)
      queryClient.invalidateQueries({ queryKey: ["evaluations"] })
      queryClient.invalidateQueries({ queryKey: ["overview-metrics"] })
    },
    onError: () => toast.error("Evaluation failed"),
  })

  const inspectedRun =
    evaluations?.find((r) => r.id === inspectRunId) ?? evaluations?.[0] ?? null

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Model Evaluation &amp; MLOps
        </h1>
        <p className="text-xs text-muted-foreground">
          Train traditional ML classifiers, detect split leakage, run real evaluations, and promote quality-gated models
        </p>
      </div>

      {/* Unified Train & Evaluate Control Strip */}
      <div className="atlas-panel grid divide-y divide-border overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="space-y-3 p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Cpu className="h-3.5 w-3.5 text-primary" />
            Train Traditional ML Classifier
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Model Name</Label>
              <Input value={modelName} onChange={(e) => setModelName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Algorithm</Label>
              <Select
                value={algorithm}
                onValueChange={(v) => setAlgorithm(v as "tfidf_logreg" | "tfidf_svm")}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="tfidf_logreg">TF-IDF + Logistic Regression</SelectItem>
                  <SelectItem value="tfidf_svm">TF-IDF + Calibrated Linear SVM</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Labelled Dataset</Label>
            <Select value={activeDatasetId} onValueChange={setSelectedDatasetId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select dataset..." />
              </SelectTrigger>
              <SelectContent>
                {datasets?.map((ds) => (
                  <SelectItem key={ds.id} value={ds.id} className="text-xs">
                    {ds.name} ({ds.sample_count} samples)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            disabled={!activeDatasetId || trainMutation.isPending}
            onClick={() => trainMutation.mutate()}
          >
            {trainMutation.isPending ? "Training..." : "Train Model Version"}
          </Button>
        </div>

        <div className="space-y-3 p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Play className="h-3.5 w-3.5 text-primary" />
            Run Evaluation Suite
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Run Name</Label>
              <Input value={evalName} onChange={(e) => setEvalName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Scope</Label>
              <Select
                value={evalType}
                onValueChange={(v) =>
                  setEvalType(v as "classification" | "extraction" | "end_to_end")
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="classification">Classification Only</SelectItem>
                  <SelectItem value="extraction">Extraction Only</SelectItem>
                  <SelectItem value="end_to_end">End-to-End (Classify + Extract)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Model Under Test</Label>
            <Select value={selectedModelId} onValueChange={setSelectedModelId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="llm">Configured LLM Provider</SelectItem>
                {models?.map((m) => (
                  <SelectItem key={m.id} value={m.id} className="text-xs">
                    {m.name} {m.version} ({m.stage})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            disabled={!activeDatasetId || evalMutation.isPending}
            onClick={() => evalMutation.mutate()}
          >
            {evalMutation.isPending ? "Evaluating..." : "Execute Evaluation"}
          </Button>
        </div>
      </div>

      {/* Model Registry */}
      <section className="atlas-panel overflow-hidden">
        <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
          Model Registry ({models?.length ?? 0})
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Model</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Algorithm</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Accuracy</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Macro-F1</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Quality Gate</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Stage</TableHead>
              <TableHead className="h-9 text-right text-[11px] font-medium text-muted-foreground">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!models?.length ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                  No trained models yet. Train a classifier above to register v1.
                </TableCell>
              </TableRow>
            ) : (
              models.map((mv) => (
                <TableRow key={mv.id}>
                  <TableCell className="py-2.5 text-xs font-medium">
                    {mv.name}{" "}
                    <span className="font-mono text-muted-foreground">{mv.version}</span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{mv.algorithm}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">
                    {((Number(mv.metrics_json.accuracy) || 0) * 100).toFixed(1)}%
                  </TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">
                    {((Number(mv.metrics_json.macro_f1) || 0) * 100).toFixed(1)}%
                  </TableCell>
                  <TableCell>
                    <StatusPill status={mv.quality_gate_passed ? "approved" : "failed"} />
                  </TableCell>
                  <TableCell>
                    <StatusPill status={mv.stage} />
                  </TableCell>
                  <TableCell className="text-right">
                    {mv.stage !== "production" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!mv.quality_gate_passed || promoteMutation.isPending}
                        onClick={() => promoteMutation.mutate(mv.id)}
                      >
                        <Award className="h-3 w-3" />
                        Promote
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      {/* Evaluation Runs + Per-Item Inspector */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="atlas-panel overflow-hidden lg:col-span-6">
          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
            Evaluation Runs ({evaluations?.length ?? 0})
          </div>
          <div className="divide-y divide-border text-xs">
            {evaluations?.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => setInspectRunId(run.id)}
                className={`w-full px-4 py-3 text-left transition-colors ${
                  inspectedRun?.id === run.id ? "bg-primary/6" : "hover:bg-muted/35"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{run.name}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {run.provider_mode}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px] tabular-nums text-muted-foreground">
                  <span>Acc {((Number(run.metrics_json.accuracy) || 0) * 100).toFixed(1)}%</span>
                  <span>F1 {((Number(run.metrics_json.macro_f1) || 0) * 100).toFixed(1)}%</span>
                  {run.metrics_json.field_accuracy !== undefined && (
                    <span>
                      Fields {((Number(run.metrics_json.field_accuracy) || 0) * 100).toFixed(1)}%
                    </span>
                  )}
                  <span>p95 {String(run.metrics_json.p95_latency_ms ?? 0)}ms</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="atlas-panel overflow-hidden lg:col-span-6">
          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
            Per-Item Results &amp; Failure Analysis
          </div>
          <div className="divide-y divide-border text-xs">
            {!inspectedRun ? (
              <div className="px-4 py-8 text-center text-muted-foreground">
                Execute an evaluation run to inspect item-level predictions.
              </div>
            ) : (
              inspectedRun.item_results_json.map((item, idx) => (
                <div key={idx} className="space-y-1 px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px]">
                      {String(item.expected_label)} → <strong>{String(item.predicted_label)}</strong>
                    </span>
                    <StatusPill status={item.correct ? "approved" : "failed"} />
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {String(item.text_preview || "")}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
