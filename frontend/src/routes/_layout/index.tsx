import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ArrowUpRight, CheckCircle2, GitBranch, Upload } from "lucide-react"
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
      <div className="space-y-8">
        <div className="h-12 w-64 animate-pulse rounded bg-muted" />
        <div className="h-24 animate-pulse rounded bg-muted/60" />
        <div className="h-20 animate-pulse rounded bg-muted/60" />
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
    { label: "Ingested", metric: metrics.documents_processed, unit: "docs", tone: metrics.documents_processed > 0 ? "on" : "off" },
    { label: "Classified", metric: metrics.classification_performance.total_predictions, unit: "predictions", tone: metrics.classification_performance.total_predictions > 0 ? "on" : "off" },
    { label: "In review", metric: metrics.documents_needs_review, unit: "flagged", tone: metrics.documents_needs_review > 0 ? "warn" : "off" },
    { label: "Awaiting sign-off", metric: metrics.pending_approvals, unit: "pending", tone: metrics.pending_approvals > 0 ? "warn" : "off" },
    { label: "Automated", metric: metrics.executions_succeeded, unit: "completed", tone: metrics.executions_succeeded > 0 ? "good" : "off" },
  ] as const

  const avgConfPct =
    metrics.classification_performance.total_predictions > 0
      ? Math.round(metrics.classification_performance.average_confidence * 100)
      : 0

  const waiting = metrics.pending_approvals + metrics.documents_needs_review

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <h1>Overview</h1>
          <p className="mt-3 text-[1.05rem] leading-snug text-muted-foreground">
            <span className="font-semibold text-foreground">
              {metrics.documents_processed.toLocaleString()} documents
            </span>{" "}
            processed.{" "}
            {waiting > 0 ? (
              <>
                <span className="font-semibold text-primary">{waiting} need a human</span>:{" "}
                {metrics.pending_approvals} awaiting approval, {metrics.documents_needs_review} flagged
                for review.
              </>
            ) : (
              "Nothing is waiting on you."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/approvals">
              <CheckCircle2 className="size-3.5" />
              Approvals
            </Link>
          </Button>
          <Button asChild>
            <Link to="/inbox">
              <Upload className="size-3.5" />
              Submit document
            </Link>
          </Button>
        </div>
      </header>

      {/* Pipeline: one line, five stops */}
      <section className="atlas-panel px-6 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-[0.95rem] font-semibold">
            <GitBranch className="size-3.5 text-muted-foreground" />
            Pipeline
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.78rem] text-muted-foreground">
            <span>Run a sample:</span>
            {QUICK_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                disabled={runScenarioMutation.isPending}
                onClick={() => runScenarioMutation.mutate(sc)}
                className="tactile font-medium text-foreground underline decoration-border decoration-2 underline-offset-4 hover:decoration-primary disabled:opacity-50"
              >
                {sc.label.replace("Run ", "")}
              </button>
            ))}
          </div>
        </div>
        <ol className="relative mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          <span
            aria-hidden="true"
            className="absolute top-[0.42rem] right-0 left-0 hidden h-px bg-border lg:block"
          />
          {pipelineStations.map((st) => {
            const dot =
              st.tone === "good"
                ? "bg-emerald-600"
                : st.tone === "warn"
                  ? "bg-primary"
                  : st.tone === "on"
                    ? "bg-foreground"
                    : "bg-input"
            return (
              <li key={st.label} className="relative">
                <span className={`relative z-10 block size-[0.85rem] rounded-full border-[3px] border-card ${dot}`} />
                <div className="mt-3 text-[0.78rem] text-muted-foreground">{st.label}</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="display text-[2.4rem] leading-none tabular-nums">
                    {st.metric.toLocaleString()}
                  </span>
                  <span className="text-[0.75rem] text-muted-foreground">{st.unit}</span>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      {/* Key figures: raised desk card divided by hairlines */}
      <dl className="desk-card grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <Stat
          label="Automation rate"
          value={`${metrics.automation_rate.toFixed(1)}%`}
          sub={`${metrics.executions_succeeded} completed, ${metrics.executions_failed} failed`}
        />
        <Stat
          label="Pipeline latency"
          value={`${metrics.avg_processing_latency_ms} ms`}
          sub="OCR, hybrid ML and validation"
        />
        <Stat
          label="Classifier confidence"
          value={metrics.classification_performance.total_predictions > 0 ? `${avgConfPct}%` : "—"}
          sub={`${metrics.classification_performance.total_predictions.toLocaleString()} predictions`}
        />
        <Stat
          label="Estimated AI spend"
          value={`$${Number(metrics.estimated_ai_cost_usd).toFixed(4)}`}
          sub={`${metrics.total_llm_tokens.toLocaleString()} tokens, ${metrics.provider_mode}`}
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="atlas-panel px-6 py-5">
          <div className="flex items-baseline justify-between gap-2 pb-4">
            <h2 className="text-[0.95rem] font-semibold">Status distribution</h2>
            <div className="flex gap-4 text-[0.8rem]">
              {(["documents", "executions"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setChartTab(tab)}
                  className={`border-b-2 pb-0.5 capitalize transition-[color,border-color] duration-150 ${
                    chartTab === tab
                      ? "border-primary font-semibold text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <div className="h-56">
            {activeChartData.length === 0 ? (
              <div className="flex h-full items-center border-y border-dashed border-border text-[0.85rem] text-muted-foreground">
                No {chartTab} yet. Run a sample above or upload in Inbox.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeChartData} barSize={28}>
                  <CartesianGrid strokeDasharray="2 4" vertical={false} className="stroke-border" />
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
                    width={28}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "6px",
                      fontSize: "12px",
                      boxShadow: "none",
                    }}
                  />
                  <Bar dataKey="count" fill="var(--foreground)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="atlas-panel px-6 py-5">
          <div className="flex items-baseline justify-between pb-4">
            <h2 className="text-[0.95rem] font-semibold">Model health</h2>
            <Link
              to="/evaluation"
              className="inline-flex items-center gap-0.5 text-[0.8rem] font-medium hover:text-primary"
            >
              Open lab
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-border border-y border-border text-[0.85rem]">
            <MetricLine
              label="Latest accuracy"
              value={
                metrics.classification_performance.latest_eval_accuracy !== null
                  ? `${(metrics.classification_performance.latest_eval_accuracy * 100).toFixed(1)}%`
                  : "Not evaluated"
              }
            />
            <MetricLine
              label="Latest macro-F1"
              value={
                metrics.classification_performance.latest_eval_macro_f1 !== null
                  ? `${(metrics.classification_performance.latest_eval_macro_f1 * 100).toFixed(1)}%`
                  : "Not evaluated"
              }
            />
            <MetricLine label="Inference provider" value={metrics.provider_mode} />
          </div>
        </section>
      </div>

      <section className="atlas-panel px-6 py-5">
        <div className="flex items-baseline justify-between pb-3">
          <h2 className="text-[0.95rem] font-semibold">Recent activity</h2>
          <Link
            to="/audit-logs"
            className="inline-flex items-center gap-0.5 text-[0.8rem] font-medium hover:text-primary"
          >
            Full audit log
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        {metrics.recent_activity.length === 0 ? (
          <div className="border-y border-border py-8 text-[0.85rem] text-muted-foreground">
            No events yet. Run a sample above to generate ingestion, workflow and approval events.
          </div>
        ) : (
          <ul className="divide-y divide-border border-y border-border text-[0.82rem]">
            {metrics.recent_activity.map((ev) => (
              <li
                key={ev.id}
                className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-0.5 py-2.5 transition-colors hover:bg-accent/40 sm:grid-cols-[14rem_1fr_auto_auto]"
              >
                <span className="font-mono text-[0.76rem] font-medium">{ev.action}</span>
                <span className="text-muted-foreground">
                  {ev.resource_type}{" "}
                  <span className="font-mono text-[0.72rem]">{ev.resource_id.slice(0, 8)}</span>
                </span>
                <span className="hidden text-muted-foreground sm:inline">{ev.actor_email}</span>
                <span className="font-mono text-[0.72rem] text-muted-foreground">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="px-6 py-5">
      <dt className="text-[0.78rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-[1.7rem] font-semibold leading-none tracking-tight tabular-nums">
        {value}
      </dd>
      <dd className="mt-2 text-[0.75rem] text-muted-foreground">{sub}</dd>
    </div>
  )
}

function MetricLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums first-letter:uppercase">{value}</span>
    </div>
  )
}
