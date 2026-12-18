import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { GitBranch, Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workflows</h1>
          <p className="text-xs text-muted-foreground">
            Design, validate, test, and publish versioned DAG automation workflows
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Workflow
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Workflow</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Purchase Order Approval"
                />
              </div>
              <div className="space-y-1">
                <Label>Description</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Associated Document Type</Label>
                <Select value={docTypeId} onValueChange={setDocTypeId}>
                  <SelectTrigger>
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

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Loading workflows...</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workflows?.map((wf) => (
            <Card key={wf.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm font-semibold">{wf.name}</CardTitle>
                  </div>
                  <Badge
                    variant={wf.status === "published" ? "default" : "secondary"}
                    className="text-[10px]"
                  >
                    {wf.status}
                    {wf.active_version ? ` v${wf.active_version}` : ""}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  {wf.description || "No description"}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-2">
                <span className="font-mono text-[11px] text-muted-foreground">
                  {(wf.draft_definition?.nodes ?? []).length} nodes
                </span>
                <Link
                  to="/workflows/$workflowId"
                  params={{ workflowId: wf.id }}
                  className="inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium hover:bg-accent"
                >
                  Open Visual Editor
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
