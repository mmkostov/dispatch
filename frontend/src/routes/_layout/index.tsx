import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  Activity,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Gauge,
  TrendingUp,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { dispatchApi } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const Route = createFileRoute("/_layout/")({
  component: OverviewPage,
})

function OverviewPage() {
  const { data: metrics, isLoading } = useQuery({
    queryKey: ["overview-metrics"],
    queryFn: dispatchApi.metrics,
    refetchInterval: 15_000,
  })

  if (isLoading || !metrics) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-28 animate-pulse bg-muted/40" />
          ))}
        </div>
      </div>
    )
  }

  const docChartData = Object.entries(metrics.documents_by_status).map(
    ([status, count]) => ({ status, count }),
  )
  const execChartData = Object.entries(metrics.executions_by_status).map(
    ([status, count]) => ({ status, count }),
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
          <p className="text-xs text-muted-foreground">
            Live operational metrics calculated directly from platform state
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/inbox"
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Submit Document
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Documents Processed"
          value={metrics.documents_processed.toLocaleString()}
          sub={`${metrics.documents_needs_review} awaiting review`}
          icon={FileText}
        />
        <KpiCard
          title="Workflow Executions"
          value={`${metrics.executions_succeeded} ok / ${metrics.executions_failed} failed`}
          sub={`${metrics.executions_awaiting_approval} awaiting approval`}
          icon={Activity}
        />
        <KpiCard
          title="Pending Approvals"
          value={metrics.pending_approvals.toLocaleString()}
          sub="Human-in-the-loop queue"
          icon={CheckCircle2}
        />
        <KpiCard
          title="Automation Rate"
          value={`${metrics.automation_rate.toFixed(1)}%`}
          sub="Processed without manual intervention"
          icon={TrendingUp}
        />
        <KpiCard
          title="Avg Processing Latency"
          value={`${metrics.avg_processing_latency_ms} ms`}
          sub="End-to-end pipeline average"
          icon={Clock}
        />
        <KpiCard
          title="Estimated AI Cost"
          value={`$${Number(metrics.estimated_ai_cost_usd).toFixed(4)}`}
          sub={`${metrics.total_llm_tokens.toLocaleString()} tokens (${metrics.provider_mode})`}
          icon={Coins}
        />
        <KpiCard
          title="Classification Confidence"
          value={
            metrics.classification_performance.total_predictions > 0
              ? `${(metrics.classification_performance.average_confidence * 100).toFixed(1)}%`
              : "—"
          }
          sub={`${metrics.classification_performance.total_predictions} total predictions`}
          icon={Gauge}
        />
        <KpiCard
          title="Latest Eval Macro-F1"
          value={
            metrics.classification_performance.latest_eval_macro_f1 !== null
              ? `${(metrics.classification_performance.latest_eval_macro_f1 * 100).toFixed(1)}%`
              : "Not run"
          }
          sub={
            metrics.classification_performance.latest_eval_accuracy !== null
              ? `Accuracy ${(metrics.classification_performance.latest_eval_accuracy * 100).toFixed(1)}%`
              : "Run evaluation in Model Evaluation"
          }
          icon={TrendingUp}
        />
      </div>

      {/* Real-Data Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Documents by Status</CardTitle>
            <CardDescription className="text-xs">
              Current document lifecycle distribution
            </CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {docChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No documents ingested yet. Upload a document in Inbox to see live distribution.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={docChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Workflow Executions by State</CardTitle>
            <CardDescription className="text-xs">
              Durable execution engine state breakdown
            </CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {execChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No workflow executions recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={execChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-medium">Recent Activity</CardTitle>
              <CardDescription className="text-xs">
                Latest append-only audit trail events
              </CardDescription>
            </div>
            <Link to="/audit-logs" className="text-xs text-primary hover:underline">
              View all audit logs
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {metrics.recent_activity.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No activity recorded yet.
            </p>
          ) : (
            <div className="divide-y text-xs">
              {metrics.recent_activity.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      {ev.action}
                    </Badge>
                    <span className="text-muted-foreground">{ev.resource_type}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {ev.resource_id.slice(0, 8)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <span>{ev.actor_email}</span>
                    <span>{new Date(ev.created_at).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
}: {
  title: string
  value: string
  sub: string
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
        <CardTitle className="text-xs font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-xl font-semibold tracking-tight">{value}</div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  )
}
