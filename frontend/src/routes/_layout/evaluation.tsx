import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Award, Cpu, Play } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
        <h1 className="text-xl font-semibold tracking-tight">
          Model Evaluation &amp; MLOps
        </h1>
        <p className="text-xs text-muted-foreground">
          Train traditional ML classifiers, prevent split leakage, run real classification &amp; extraction evaluations, and promote quality-gated models
        </p>
      </div>

      {/* Action Cards: Train + Evaluate */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Cpu className="h-4 w-4 text-primary" />
              Train Traditional ML Classifier
            </CardTitle>
            <CardDescription className="text-xs">
              TF-IDF vectorisation with calibrated Logistic Regression or Linear SVM + MLflow tracking
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Model Name</Label>
                <Input
                  className="h-8 text-xs"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                />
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
                    <SelectItem key={ds.id} value={ds.id}>
                      {ds.name} ({ds.sample_count} samples)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              disabled={!activeDatasetId || trainMutation.isPending}
              onClick={() => trainMutation.mutate()}
            >
              {trainMutation.isPending ? "Training..." : "Train Model Version"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Play className="h-4 w-4 text-primary" />
              Run Evaluation Suite
            </CardTitle>
            <CardDescription className="text-xs">
              Measure real accuracy, macro-F1, field exact match, p50/p95 latency, and token cost
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Run Name</Label>
                <Input
                  className="h-8 text-xs"
                  value={evalName}
                  onChange={(e) => setEvalName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Evaluation Scope</Label>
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
                    <SelectItem key={m.id} value={m.id}>
                      {m.name} {m.version} ({m.stage})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              disabled={!activeDatasetId || evalMutation.isPending}
              onClick={() => evalMutation.mutate()}
            >
              {evalMutation.isPending ? "Evaluating..." : "Execute Evaluation"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Model Registry */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">
            Model Registry ({models?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Model</TableHead>
                <TableHead className="text-xs">Algorithm</TableHead>
                <TableHead className="text-xs">Accuracy</TableHead>
                <TableHead className="text-xs">Macro-F1</TableHead>
                <TableHead className="text-xs">Quality Gate</TableHead>
                <TableHead className="text-xs">Stage</TableHead>
                <TableHead className="text-xs text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!models?.length ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-6 text-center text-xs text-muted-foreground">
                    No trained models yet. Train a classifier above to register v1.
                  </TableCell>
                </TableRow>
              ) : (
                models.map((mv) => (
                  <TableRow key={mv.id}>
                    <TableCell className="text-xs font-medium">
                      {mv.name}{" "}
                      <span className="font-mono text-muted-foreground">{mv.version}</span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{mv.algorithm}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {((Number(mv.metrics_json.accuracy) || 0) * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {((Number(mv.metrics_json.macro_f1) || 0) * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={mv.quality_gate_passed ? "default" : "destructive"}
                        className="text-[10px]"
                      >
                        {mv.quality_gate_passed ? "Passed" : "Failed"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {mv.stage}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {mv.stage !== "production" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={!mv.quality_gate_passed || promoteMutation.isPending}
                          onClick={() => promoteMutation.mutate(mv.id)}
                        >
                          <Award className="mr-1 h-3 w-3" />
                          Promote
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Evaluation Runs + Failure Inspector */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Evaluation Runs ({evaluations?.length ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {evaluations?.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => setInspectRunId(run.id)}
                className={`w-full rounded-md border p-3 text-left transition-colors ${
                  inspectedRun?.id === run.id ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{run.name}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {run.provider_mode}
                  </Badge>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px] text-muted-foreground">
                  <span>Acc: {((Number(run.metrics_json.accuracy) || 0) * 100).toFixed(1)}%</span>
                  <span>F1: {((Number(run.metrics_json.macro_f1) || 0) * 100).toFixed(1)}%</span>
                  {run.metrics_json.field_accuracy !== undefined && (
                    <span>
                      Field Acc: {((Number(run.metrics_json.field_accuracy) || 0) * 100).toFixed(1)}%
                    </span>
                  )}
                  <span>p95: {String(run.metrics_json.p95_latency_ms ?? 0)}ms</span>
                </div>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Per-Item Evaluation Results
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {!inspectedRun ? (
              <p className="text-muted-foreground">
                Run an evaluation to inspect item-level predictions and failures.
              </p>
            ) : (
              inspectedRun.item_results_json.map((item, idx) => (
                <div key={idx} className="rounded-md border p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px]">
                      Expected: <strong>{String(item.expected_label)}</strong> → Predicted:{" "}
                      <strong>{String(item.predicted_label)}</strong>
                    </span>
                    <Badge
                      variant={item.correct ? "default" : "destructive"}
                      className="text-[10px]"
                    >
                      {item.correct ? "Pass" : "Mismatch"}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {String(item.text_preview || "")}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
