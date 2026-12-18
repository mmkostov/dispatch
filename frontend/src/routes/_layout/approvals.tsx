import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Check, ExternalLink, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusBadge } from "@/routes/_layout/inbox"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
        <h1 className="text-xl font-semibold tracking-tight">Human Approvals</h1>
        <p className="text-xs text-muted-foreground">
          Review paused workflows, verify extracted evidence, and authorise or reject downstream business actions
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-medium">Pending Queue ({pending.length})</h2>
        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading approvals...</p>
        ) : pending.length === 0 ? (
          <Card className="p-6 text-center text-xs text-muted-foreground">
            No pending human approvals. Workflows requiring review will appear here automatically.
          </Card>
        ) : (
          pending.map((item) => (
            <Card key={item.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-semibold">{item.title}</CardTitle>
                    <StatusBadge status={item.status} />
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Doc v{item.reviewed_document_version}
                    </Badge>
                  </div>
                  {item.document_id && (
                    <Link
                      to="/inbox/$documentId"
                      params={{ documentId: item.document_id }}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      Inspect Document &amp; Evidence
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
                <CardDescription className="text-xs">{item.summary}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2 pt-1">
                <Input
                  placeholder="Optional reviewer comment..."
                  className="h-8 max-w-md text-xs"
                  value={comments[item.id] ?? ""}
                  onChange={(e) =>
                    setComments((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                />
                <Button
                  size="sm"
                  disabled={approveMutation.isPending}
                  onClick={() =>
                    approveMutation.mutate({ id: item.id, comment: comments[item.id] })
                  }
                >
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Approve &amp; Resume
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={rejectMutation.isPending}
                  onClick={() =>
                    rejectMutation.mutate({ id: item.id, comment: comments[item.id] })
                  }
                >
                  <X className="mr-1.5 h-3.5 w-3.5" />
                  Reject
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {history.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-sm font-medium">Decision History ({history.length})</h2>
          <Card>
            <CardContent className="divide-y p-3 text-xs">
              {history.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-medium">{h.title}</span>
                    {h.comment && (
                      <span className="ml-2 text-muted-foreground">&ldquo;{h.comment}&rdquo;</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      v{h.reviewed_document_version}
                    </Badge>
                    <StatusBadge status={h.status} />
                    <span className="text-muted-foreground">
                      {h.decided_at ? new Date(h.decided_at).toLocaleString() : ""}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
