import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Ban, RefreshCw, RotateCcw } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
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

export const Route = createFileRoute("/_layout/executions")({
  component: ExecutionsPage,
})

function ExecutionsPage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data, refetch } = useQuery({
    queryKey: ["executions", statusFilter],
    queryFn: () =>
      dispatchApi.listExecutions({
        status: statusFilter === "all" ? undefined : statusFilter,
      }),
  })

  const { data: detail } = useQuery({
    queryKey: ["execution-detail", selectedId],
    queryFn: () => dispatchApi.getExecution(selectedId!),
    enabled: !!selectedId,
  })

  const retryMutation = useMutation({
    mutationFn: dispatchApi.retryExecution,
    onSuccess: () => {
      toast.success("Execution retry triggered")
      queryClient.invalidateQueries({ queryKey: ["executions"] })
      queryClient.invalidateQueries({ queryKey: ["execution-detail", selectedId] })
    },
    onError: () => toast.error("Failed to retry execution"),
  })

  const cancelMutation = useMutation({
    mutationFn: dispatchApi.cancelExecution,
    onSuccess: () => {
      toast.success("Execution cancelled")
      queryClient.invalidateQueries({ queryKey: ["executions"] })
      queryClient.invalidateQueries({ queryKey: ["execution-detail", selectedId] })
    },
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Workflow Executions</h1>
          <p className="text-xs text-muted-foreground">
            Durable execution history, node-level checkpoints, retries, and reconciliation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              <SelectItem value="queued">Queued</SelectItem>
              <SelectItem value="running">Running</SelectItem>
              <SelectItem value="awaiting_approval">Awaiting Approval</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="retrying">Retrying</SelectItem>
              <SelectItem value="awaiting_reconciliation">Awaiting Reconciliation</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="atlas-panel overflow-hidden lg:col-span-7">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Execution</TableHead>
                <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Version</TableHead>
                <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Status</TableHead>
                <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Retries</TableHead>
                <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Started</TableHead>
                <TableHead className="h-9 text-right text-[11px] font-medium text-muted-foreground">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data?.items.length ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                    No executions recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.items.map((ex) => (
                  <TableRow
                    key={ex.id}
                    onClick={() => setSelectedId(ex.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedId === ex.id ? "bg-primary/6" : "hover:bg-muted/35"
                    }`}
                  >
                    <TableCell className="py-2.5 font-mono text-xs">{ex.id.slice(0, 8)}</TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">v{ex.workflow_version}</TableCell>
                    <TableCell><StatusPill status={ex.status} /></TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">{ex.retry_count}</TableCell>
                    <TableCell className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {new Date(ex.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {(ex.status === "failed" || ex.status === "awaiting_reconciliation") && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              retryMutation.mutate(ex.id)
                            }}
                          >
                            <RotateCcw className="h-3 w-3" />
                            Retry
                          </Button>
                        )}
                        {ex.status !== "completed" && ex.status !== "cancelled" && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation()
                              cancelMutation.mutate(ex.id)
                            }}
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>

        <section className="atlas-panel overflow-hidden lg:col-span-5">
          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
            Step Execution Trace
          </div>
          <div className="p-4 text-xs">
            {!detail ? (
              <p className="py-6 text-center text-muted-foreground">
                Select an execution row to inspect node-level inputs, outputs, and errors.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <span className="font-mono text-[11px] text-muted-foreground">{detail.id}</span>
                  <StatusPill status={detail.status} />
                </div>
                {detail.error_message && (
                  <div className="rounded-md border border-destructive/30 bg-destructive/8 p-2.5 text-destructive">
                    {detail.error_message}
                  </div>
                )}
                <div className="divide-y divide-border rounded-md border border-border">
                  {detail.steps.map((step) => (
                    <div key={step.id} className="space-y-1.5 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          {step.node_label}{" "}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({step.node_type})
                          </span>
                        </span>
                        <StatusPill status={step.status} />
                      </div>
                      <pre className="max-h-28 overflow-auto rounded bg-muted/40 p-2 font-mono text-[10px]">
                        {JSON.stringify(step.output_json, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
