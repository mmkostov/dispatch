import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ArrowUpRight, GitBranch, Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export const Route = createFileRoute("/_layout/workflows")({
  component: WorkflowsPage,
})

function WorkflowsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [docTypeId, setDocTypeId] = useState<string>("none")

  const { data: workflows, isLoading } = useQuery({
    queryKey: ["workflows"],
    queryFn: dispatchApi.listWorkflows,
  })

  const { data: docTypes } = useQuery({
    queryKey: ["document-types"],
    queryFn: dispatchApi.listDocumentTypes,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      dispatchApi.createWorkflow({
        name,
        description,
        document_type_id: docTypeId === "none" ? null : docTypeId,
      }),
    onSuccess: () => {
      toast.success("Workflow created")
      setOpen(false)
      setName("")
      setDescription("")
      queryClient.invalidateQueries({ queryKey: ["workflows"] })
    },
    onError: () => toast.error("Failed to create workflow"),
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Workflows</h1>
          <p className="text-xs text-muted-foreground">
            Design, validate, dry-run, and publish immutable DAG business process workflows
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-3.5 w-3.5" />
              New Workflow
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Workflow</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-1">
                <Label className="text-xs">Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Purchase Order Approval"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Associated Document Type</Label>
                <Select value={docTypeId} onValueChange={setDocTypeId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Any / Unbound</SelectItem>
                    {docTypes?.map((dt) => (
                      <SelectItem key={dt.id} value={dt.id}>
                        {dt.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                disabled={!name.trim() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Create Workflow
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="atlas-panel overflow-hidden">
        <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
          Configured Workflows ({workflows?.length ?? 0})
        </div>
        {isLoading ? (
          <div className="space-y-2 p-4">
            <div className="h-12 animate-pulse rounded bg-muted" />
            <div className="h-12 animate-pulse rounded bg-muted" />
          </div>
        ) : !workflows?.length ? (
          <div className="px-4 py-10 text-center text-xs text-muted-foreground">
            No workflows created yet. Click New Workflow to launch the visual DAG editor.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted/35"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-3.5 w-3.5 text-primary" />
                    <span className="text-sm font-semibold tracking-tight">
                      {wf.name}
                    </span>
                    <StatusPill status={wf.status} />
                    {wf.active_version && (
                      <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        v{wf.active_version}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {wf.description || "No description provided"}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {(wf.draft_definition?.nodes ?? []).length} nodes
                  </span>
                  <Button variant="outline" asChild>
                    <Link
                      to="/workflows/$workflowId"
                      params={{ workflowId: wf.id }}
                    >
                      Open Visual Editor
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
