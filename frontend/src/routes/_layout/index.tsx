import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  FileSearch,
  FileText,
  GitBranch,
  Play,
  ShieldCheck,
  Sparkles,
  Upload,
  Zap,
} from "lucide-react"
import { useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Button } from "@/components/ui/button"

export const Route = createFileRoute("/_layout/")({
  component: OverviewPage,
})

const QUICK_SCENARIOS = [
  {
    id: "invoice",
    label: "Run Supplier Invoice (€2,450)",
    title: "nordisk-invoice-2027-001.txt",
    content: `INVOICE
Invoice Number: INV-2027-001
Supplier Name: Nordisk Industrial GmbH
Invoice Date: 2026-12-10
Due Date: 2027-01-10
Total Amount: 2450.00
Currency: EUR
Line Items: Industrial Sensor Array, Calibration Pack`,
  },
  {
    id: "request",
    label: "Run Customer Request (High)",
    title: "customer-request-billing-urgent.txt",
    content: `Customer Name: Elena Petrova
Customer Email: elena.petrova@nordiclogistics.eu
Category: billing
Priority: high
Department: finance
Summary: Requesting urgent credit note for duplicate freight charge on November statement`,
  },
  {
    id: "contract",
    label: "Run Service Contract",
    title: "msa-cloudbridge-2026.txt",
    content: `MASTER SERVICES AGREEMENT
Contract Number: MSA-2026-088
Counterparty: CloudBridge Systems Ltd
Effective Date: 2026-01-15
Renewal Deadline: 2027-01-15
Auto Renew: true
Contract Value: 48000.00
Currency: EUR`,
  },
]

function OverviewPage() {
  const queryClient = useQueryClient()
  const [chartTab, setChartTab] = useState<"documents" | "executions">("documents")

  const { data: metrics, isLoading } = useQuery({
    queryKey: ["overview-metrics"],
    queryFn: dispatchApi.metrics,
    refetchInterval: 15_000,
  })

  const runScenarioMutation = useMutation({
    mutationFn: (s: (typeof QUICK_SCENARIOS)[number]) =>
      dispatchApi.ingestText({ title: s.title, content: s.content }),
    onSuccess: (_ack, scenario) => {
      toast.success(`Processed "${scenario.title}" through live pipeline`)
      queryClient.invalidateQueries({ queryKey: ["overview-metrics"] })
      queryClient.invalidateQueries({ queryKey: ["documents"] })
      queryClient.invalidateQueries({ queryKey: ["approvals"] })
      queryClient.invalidateQueries({ queryKey: ["executions"] })
    },
    onError: () => toast.error("Failed to ingest sample scenario"),
  })

  if (isLoading || !metrics) {
    return (
      <div className="space-y-5">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="atlas-panel h-32 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="atlas-panel h-28 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  const docChartData = Object.entries(metrics.documents_by_status).map(
    ([status, count]) => ({ status: status.replace(/_/g, " "), count }),
  )
  const execChartData = Object.entries(metrics.executions_by_status).map(
    ([status, count]) => ({ status: status.replace(/_/g, " "), count }),
  )
  const activeChartData = chartTab === "documents" ? docChartData : execChartData

  const pipelineStations = [
    {
      label: "Ingested",
      metric: metrics.documents_processed,
      unit: "docs",
      icon: FileSearch,
      active: metrics.documents_processed > 0,
    },
    {
      label: "Classified",
      metric: metrics.classification_performance.total_predictions,
      unit: "preds",
      icon: Cpu,
      active: metrics.classification_performance.total_predictions > 0,
    },
    {
      label: "Review Queue",
      metric: metrics.documents_needs_review,
      unit: "flagged",
      icon: ShieldCheck,
      warn: metrics.documents_needs_review > 0,
    },
    {
      label: "Human Gate",
      metric: metrics.pending_approvals,
      unit: "pending",
      icon: CheckCircle2,
      warn: metrics.pending_approvals > 0,
    },
    {
      label: "Automated",
      metric: metrics.executions_succeeded,
      unit: "completed",
      icon: Zap,
      good: metrics.executions_succeeded > 0,
    },
  ]

  const avgConfPct =
    metrics.classification_performance.total_predictions > 0
      ? Math.round(metrics.classification_performance.average_confidence * 100)
      : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Operations Overview
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Live telemetry across document intelligence, deterministic workflow runs, approvals, and ML accuracy
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/approvals">
              <CheckCircle2 className="h-3.5 w-3.5 text-amber-500" />
              Approvals
              {metrics.pending_approvals > 0 && (
                <span className="ml-1 rounded-full bg-amber-500/15 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                  {metrics.pending_approvals}
                </span>
              )}
            </Link>
          </Button>
          <Button asChild>
            <Link to="/inbox">
              <Upload className="h-3.5 w-3.5" />
              Submit Document
            </Link>
          </Button>
        </div>
      </div>

      {/* SIGNATURE MOVE: Live Pipeline Transit Schematic */}
      <section className="atlas-panel overflow-hidden">
        <div className="atlas-rail-line h-0.5 w-full" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-primary" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Live Pipeline Transit
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-muted-foreground">
              Quick-run real scenario:
            </span>
            {QUICK_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                disabled={runScenarioMutation.isPending}
                onClick={() => runScenarioMutation.mutate(sc)}
                className="tactile inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary disabled:opacity-50"
              >
                <Play className="h-2.5 w-2.5 fill-current text-primary" />
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative px-5 py-5">
          {/* Horizontal transit rail track */}
          <div
            className="pointer-events-none absolute top-[42px] right-14 left-14 hidden h-px bg-border lg:block"
            aria-hidden="true"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {pipelineStations.map((st, idx) => {
              const Icon = st.icon
              const ringStyle = st.good
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : st.warn
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : st.active
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-muted text-muted-foreground"
              return (
                <div
                  key={st.label}
                  className="relative flex items-center gap-3 rounded-lg border border-border bg-background/60 px-3.5 py-3"
                >
                  <div
                    className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${ringStyle}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      <span className="font-mono">0{idx + 1}</span>
                      <span>{st.label}</span>
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="font-mono text-lg font-semibold tracking-tight tabular-nums text-foreground">
                        {st.metric.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {st.unit}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 4 Primary Operational KPI Panels */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AtlasKpi
          icon={FileText}
          label="Documents Processed"
          value={metrics.documents_processed.toLocaleString()}
          sub={`${metrics.documents_needs_review} awaiting human review`}
          accent="blue"
        />
        <AtlasKpi
          icon={Activity}
          label="Automation Rate"
          value={`${metrics.automation_rate.toFixed(1)}%`}
          sub={`${metrics.executions_succeeded} completed · ${metrics.executions_failed} failed`}
          accent="emerald"
        />
        <AtlasKpi
          icon={Clock}
          label="Avg Pipeline Latency"
          value={`${metrics.avg_processing_latency_ms} ms`}
          sub="OCR + hybrid ML + validation"
          accent="sky"
          mono
        />
        <AtlasKpi
          icon={Sparkles}
          label="Estimated AI Spend"
          value={`$${Number(metrics.estimated_ai_cost_usd).toFixed(4)}`}
          sub={`${metrics.total_llm_tokens.toLocaleString()} tokens (${metrics.provider_mode})`}
          accent="amber"
          mono
        />
      </div>

      {/* Asymmetric 7/5 Analytical Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="atlas-panel overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Lifecycle Distribution
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Real-time PostgreSQL status distribution
              </p>
            </div>
            <div className="inline-flex rounded-md border border-border bg-muted/60 p-0.5">
              {(["documents", "executions"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setChartTab(tab)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize transition-[background-color,color] duration-150 ${
                    chartTab === tab
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <div className="h-60 p-5">
            {activeChartData.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background/50 p-6 text-center">
                <p className="text-xs font-semibold text-foreground">
                  No {chartTab} in this workspace yet
                </p>
                <p className="max-w-xs text-[11px] text-muted-foreground">
                  Click any Quick-Run scenario above or upload a file in Inbox to see live status metrics.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeChartData} barSize={36}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    className="stroke-border"
                  />
                  <XAxis
                    dataKey="status"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                    width={30}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="var(--primary)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Intelligence Health */}
        <section className="atlas-panel flex flex-col overflow-hidden lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Model &amp; Classification Health
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Hybrid ML confidence &amp; evaluation gate status
              </p>
            </div>
            <Link
              to="/evaluation"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Open Lab
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex-1 space-y-4 p-5">
            {/* Confidence Meter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Average Classifier Confidence</span>
                <span className="font-mono font-semibold tabular-nums">
                  {metrics.classification_performance.total_predictions > 0
                    ? `${avgConfPct}%`
                    : "—"}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-[var(--ease-out)]"
                  style={{ width: `${avgConfPct}%` }}
                />
              </div>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border bg-background/60 px-3.5 text-xs">
              <MetricLine
                label="Total Predictions"
                value={metrics.classification_performance.total_predictions.toLocaleString()}
              />
              <MetricLine
                label="Latest Eval Accuracy"
                value={
                  metrics.classification_performance.latest_eval_accuracy !== null
                    ? `${(metrics.classification_performance.latest_eval_accuracy * 100).toFixed(1)}%`
                    : "Not evaluated yet"
                }
              />
              <MetricLine
                label="Latest Eval Macro-F1"
                value={
                  metrics.classification_performance.latest_eval_macro_f1 !== null
                    ? `${(metrics.classification_performance.latest_eval_macro_f1 * 100).toFixed(1)}%`
                    : "Not evaluated yet"
                }
              />
              <MetricLine label="Inference Provider" value={metrics.provider_mode} />
            </div>
          </div>
        </section>
      </div>

      {/* Recent Audit Activity */}
      <section className="atlas-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Recent Audit Activity</h2>
            <p className="text-[11px] text-muted-foreground">
              Append-only compliance ledger for this organisation
            </p>
          </div>
          <Link
            to="/audit-logs"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            View full log
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {metrics.recent_activity.length === 0 ? (
          <div className="px-5 py-9 text-center text-xs text-muted-foreground">
            No audit events recorded yet. Run a scenario above to generate traceable ingestion, workflow, and approval events.
          </div>
        ) : (
          <div className="divide-y divide-border text-xs">
            {metrics.recent_activity.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 transition-colors hover:bg-accent/50"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md border border-border bg-muted/70 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
                    {ev.action}
                  </span>
                  <span className="text-muted-foreground">{ev.resource_type}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {ev.resource_id.slice(0, 8)}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-muted-foreground tabular-nums">
                  <span>{ev.actor_email}</span>
                  <span className="font-mono">
                    {new Date(ev.created_at).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function AtlasKpi({
  icon: Icon,
  label,
  value,
  sub,
  accent,
  mono = false,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  sub: string
  accent: "blue" | "emerald" | "sky" | "amber"
  mono?: boolean
}) {
  const accentMap = {
    blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  }
  return (
    <div className="atlas-panel p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className={`flex h-7 w-7 items-center justify-center rounded-md ${accentMap[accent]}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div
        className={`mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground ${
          mono ? "font-mono text-xl" : ""
        }`}
      >
        {value}
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">{sub}</div>
    </div>
  )
}

function MetricLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-medium tabular-nums text-foreground">{value}</span>
    </div>
  )
}
