import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Ban, RefreshCw, RotateCcw } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusBadge } from "@/routes/_layout/inbox"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workflow Executions</h1>
          <p className="text-xs text-muted-foreground">
            Durable execution history, node-level step checkpoints, retries, and reconciliation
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
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Execution</TableHead>
                  <TableHead className="text-xs">Version</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                  <TableHead className="text-xs">Retries</TableHead>
                  <TableHead className="text-xs">Started</TableHead>
                  <TableHead className="text-xs text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!data?.items.length ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                      No executions recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.items.map((ex) => (
                    <TableRow
                      key={ex.id}
                      onClick={() => setSelectedId(ex.id)}
                      className={`cursor-pointer ${
                        selectedId === ex.id ? "bg-muted/60" : "hover:bg-muted/30"
                      }`}
                    >
                      <TableCell className="font-mono text-xs">
                        {ex.id.slice(0, 8)}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        v{ex.workflow_version}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={ex.status} />
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {ex.retry_count}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(ex.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {(ex.status === "failed" ||
                            ex.status === "awaiting_reconciliation") && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={(e) => {
                                e.stopPropagation()
                                retryMutation.mutate(ex.id)
                              }}
                            >
                              <RotateCcw className="mr-1 h-3 w-3" />
                              Retry
                            </Button>
                          )}
                          {ex.status !== "completed" && ex.status !== "cancelled" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-destructive"
                              onClick={(e) => {
                                e.stopPropagation()
                                cancelMutation.mutate(ex.id)
                              }}
                            >
                              <Ban className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Step Execution Trace</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {!detail ? (
              <p className="text-muted-foreground">
                Select an execution row to inspect node-level inputs, outputs, and errors.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="font-mono">{detail.id}</span>
                  <StatusBadge status={detail.status} />
                </div>
                {detail.error_message && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">
                    {detail.error_message}
                  </div>
                )}
                <div className="space-y-2">
                  {detail.steps.map((step) => (
                    <div key={step.id} className="rounded-md border p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          {step.node_label}{" "}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({step.node_type})
                          </span>
                        </span>
                        <StatusBadge status={step.status} />
                      </div>
                      <pre className="mt-1.5 max-h-28 overflow-auto rounded bg-muted/50 p-1.5 font-mono text-[10px]">
                        {JSON.stringify(step.output_json, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
