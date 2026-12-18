import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ArrowUpRight, Check, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const Route = createFileRoute("/_layout/approvals")({
  component: ApprovalsPage,
})

function ApprovalsPage() {
  const queryClient = useQueryClient()
  const [comments, setComments] = useState<Record<string, string>>({})

  const { data: approvals, isLoading } = useQuery({
    queryKey: ["approvals"],
    queryFn: () => dispatchApi.listApprovals(),
  })

  const approveMutation = useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) =>
      dispatchApi.approve(id, comment),
    onSuccess: () => {
      toast.success("Approval granted — workflow execution resumed")
      queryClient.invalidateQueries({ queryKey: ["approvals"] })
      queryClient.invalidateQueries({ queryKey: ["executions"] })
      queryClient.invalidateQueries({ queryKey: ["overview-metrics"] })
    },
    onError: () => toast.error("Failed to approve request"),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) =>
      dispatchApi.reject(id, comment),
    onSuccess: () => {
      toast.success("Request rejected and recorded")
      queryClient.invalidateQueries({ queryKey: ["approvals"] })
      queryClient.invalidateQueries({ queryKey: ["executions"] })
      queryClient.invalidateQueries({ queryKey: ["overview-metrics"] })
    },
    onError: () => toast.error("Failed to reject request"),
  })

  const pending = approvals?.filter((a) => a.status === "pending") ?? []
  const history = approvals?.filter((a) => a.status !== "pending") ?? []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Human Approvals</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Verify extracted evidence and authorise or reject paused workflow executions
        </p>
      </div>

      <section className="atlas-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pending Queue ({pending.length})
          </span>
        </div>
        {isLoading ? (
          <div className="p-5">
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : pending.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-xs font-semibold text-foreground">All clear — no pending approvals</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              When a document crosses a workflow approval threshold (e.g. Supplier Invoice &gt; €1,000), it pauses here for sign-off.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {pending.map((item) => (
              <div key={item.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{item.title}</span>
                      <StatusPill status={item.status} />
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        Doc v{item.reviewed_document_version}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{item.summary}</p>
                  </div>
                  {item.document_id && (
                    <Link
                      to="/inbox/$documentId"
                      params={{ documentId: item.document_id }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      Inspect Document &amp; Evidence
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    placeholder="Optional reviewer comment..."
                    className="max-w-md"
                    value={comments[item.id] ?? ""}
                    onChange={(e) =>
                      setComments((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                  />
                  <Button
                    disabled={approveMutation.isPending}
                    onClick={() =>
                      approveMutation.mutate({ id: item.id, comment: comments[item.id] })
                    }
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve &amp; Resume
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={rejectMutation.isPending}
                    onClick={() =>
                      rejectMutation.mutate({ id: item.id, comment: comments[item.id] })
                    }
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="atlas-panel overflow-hidden">
          <div className="border-b border-border px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Decision History ({history.length})
          </div>
          <div className="divide-y divide-border text-xs">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 transition-colors hover:bg-accent/40"
              >
                <div>
                  <span className="font-medium">{h.title}</span>
                  {h.comment && (
                    <span className="ml-2 text-muted-foreground">&ldquo;{h.comment}&rdquo;</span>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    v{h.reviewed_document_version}
                  </span>
                  <StatusPill status={h.status} />
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {h.decided_at ? new Date(h.decided_at).toLocaleString() : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
