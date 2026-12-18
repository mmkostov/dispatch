import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  type Connection,
  Controls,
  type Edge,
  type EdgeChange,
  MiniMap,
  type NodeChange,
  ReactFlow,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { ArrowLeft, FlaskConical, Rocket, Save, Trash2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { dispatchNodeTypes, NODE_META } from "@/components/Workflows/WorkflowNodes"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { type DispatchFlowNode, useWorkflowEditorStore } from "@/stores/appStore"

export const Route = createFileRoute("/_layout/workflows_/$workflowId")({
  component: WorkflowBuilderPage,
})

function WorkflowBuilderPage() {
  const { workflowId } = Route.useParams()
  const queryClient = useQueryClient()

  const nodes = useWorkflowEditorStore((s) => s.nodes)
  const edges = useWorkflowEditorStore((s) => s.edges)
  const selectedNodeId = useWorkflowEditorStore((s) => s.selectedNodeId)
  const isDirty = useWorkflowEditorStore((s) => s.isDirty)
  const loadGraph = useWorkflowEditorStore((s) => s.loadGraph)
  const setNodes = useWorkflowEditorStore((s) => s.setNodes)
  const setEdges = useWorkflowEditorStore((s) => s.setEdges)
  const selectNode = useWorkflowEditorStore((s) => s.selectNode)
  const updateNodeData = useWorkflowEditorStore((s) => s.updateNodeData)
  const addNode = useWorkflowEditorStore((s) => s.addNode)
  const removeNode = useWorkflowEditorStore((s) => s.removeNode)
  const markClean = useWorkflowEditorStore((s) => s.markClean)

  const [sampleJson, setSampleJson] = useState(
    JSON.stringify({ total_amount: 2450, currency: "EUR", priority: "high" }, null, 2),
  )
  const [dryRunResult, setDryRunResult] = useState<Record<string, unknown> | null>(null)

  const { data: workflow } = useQuery({
    queryKey: ["workflow", workflowId],
    queryFn: () => dispatchApi.getWorkflow(workflowId),
  })

  const { data: integrations } = useQuery({
    queryKey: ["integrations"],
    queryFn: dispatchApi.listIntegrations,
  })

  useEffect(() => {
    if (workflow?.draft_definition) {
      const wfNodes = (workflow.draft_definition.nodes || []) as unknown as DispatchFlowNode[]
      const wfEdges = (workflow.draft_definition.edges || []) as unknown as Edge[]
      loadGraph(wfNodes, wfEdges)
    }
  }, [workflow, loadGraph])

  const onNodesChange = useCallback(
    (changes: NodeChange<DispatchFlowNode>[]) => {
      setNodes(applyNodeChanges(changes, useWorkflowEditorStore.getState().nodes))
    },
    [setNodes],
  )

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setEdges(applyEdgeChanges(changes, useWorkflowEditorStore.getState().edges))
    },
    [setEdges],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges(
        addEdge(
          {
            ...connection,
            label: connection.sourceHandle || undefined,
          },
          useWorkflowEditorStore.getState().edges,
        ),
      )
    },
    [setEdges],
  )

  const saveMutation = useMutation({
    mutationFn: () =>
      dispatchApi.updateWorkflow(workflowId, {
        draft_definition: { nodes, edges },
      }),
    onSuccess: () => {
      markClean()
      toast.success("Workflow draft saved")
      queryClient.invalidateQueries({ queryKey: ["workflow", workflowId] })
    },
    onError: () => toast.error("Failed to save draft"),
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      await dispatchApi.updateWorkflow(workflowId, {
        draft_definition: { nodes, edges },
      })
      return dispatchApi.publishWorkflow(workflowId)
    },
    onSuccess: (ver: { version_number: number }) => {
      markClean()
      toast.success(`Published immutable version v${ver.version_number}`)
      queryClient.invalidateQueries({ queryKey: ["workflow", workflowId] })
      queryClient.invalidateQueries({ queryKey: ["workflows"] })
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "DAG validation failed"
      toast.error(msg)
    },
  })

  const dryRunMutation = useMutation({
    mutationFn: () => {
      const parsed = JSON.parse(sampleJson)
      return dispatchApi.testWorkflow(workflowId, {
        sample_context: { fields: parsed },
        definition_override: { nodes, edges },
      })
    },
    onSuccess: (res) => {
      setDryRunResult(res)
      toast.success(`Dry-run completed: ${res.final_status}`)
    },
    onError: () => toast.error("Invalid JSON or dry-run error"),
  })

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null

  const handleAddNode = (nodeType: string) => {
    const meta = NODE_META[nodeType]
    const id = `${nodeType}-${Date.now().toString(36)}`
    addNode({
      id,
      type: nodeType,
      position: { x: 160 + (nodes.length % 4) * 50, y: 80 + nodes.length * 45 },
      data: { label: meta.label, config: { ...meta.defaultConfig } },
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            to="/workflows"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border hover:bg-accent"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">
                {workflow?.name || "Workflow Editor"}
              </h1>
              {workflow && (
                <Badge variant="outline" className="text-[11px]">
                  {workflow.status}
                  {workflow.active_version ? ` v${workflow.active_version}` : ""}
                </Badge>
              )}
              {isDirty && (
                <Badge variant="secondary" className="text-[10px]">
                  Unsaved
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {workflow?.description}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            Save Draft
          </Button>
          <Button
            size="sm"
            disabled={publishMutation.isPending}
            onClick={() => publishMutation.mutate()}
          >
            <Rocket className="mr-1.5 h-3.5 w-3.5" />
            Publish Version
          </Button>
        </div>
      </div>

      {/* Main 3-column Editor */}
      <div className="grid gap-3 lg:grid-cols-12">
        {/* Node Palette */}
        <Card className="lg:col-span-2">
          <CardHeader className="p-3 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Node Palette
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 p-2.5 pt-0">
            {Object.entries(NODE_META).map(([type, meta]) => {
              const Icon = meta.icon
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddNode(type)}
                  className="flex w-full items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                >
                  <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate">{meta.label}</span>
                </button>
              )
            })}
          </CardContent>
        </Card>

        {/* React Flow Canvas */}
        <Card className="h-[540px] overflow-hidden lg:col-span-7">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={dispatchNodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_e, node) => selectNode(node.id)}
            onPaneClick={() => selectNode(null)}
            fitView
          >
            <Background gap={16} size={1} />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </Card>

        {/* Right: Node Inspector & Dry-Run Tester */}
        <div className="space-y-3 lg:col-span-3">
          <Card>
            <CardHeader className="p-3 pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Node Inspector
                </CardTitle>
                {selectedNode && selectedNode.type !== "trigger" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-destructive"
                    onClick={() => removeNode(selectedNode.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 p-3 pt-0 text-xs">
              {!selectedNode ? (
                <p className="text-muted-foreground">
                  Click a node on the canvas to edit its deterministic rules and configuration.
                </p>
              ) : (
                <>
                  <div className="space-y-1">
                    <Label className="text-xs">Label</Label>
                    <Input
                      className="h-7 text-xs"
                      value={selectedNode.data.label}
                      onChange={(e) =>
                        updateNodeData(selectedNode.id, { label: e.target.value })
                      }
                    />
                  </div>

                  {selectedNode.type === "condition" && (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs">Field Name</Label>
                        <Input
                          className="h-7 font-mono text-xs"
                          value={String(selectedNode.data.config.field || "")}
                          onChange={(e) =>
                            updateNodeData(selectedNode.id, {
                              config: { ...selectedNode.data.config, field: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Operator</Label>
                        <Select
                          value={String(selectedNode.data.config.operator || "eq")}
                          onValueChange={(val) =>
                            updateNodeData(selectedNode.id, {
                              config: { ...selectedNode.data.config, operator: val },
                            })
                          }
                        >
                          <SelectTrigger className="h-7 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {["eq", "neq", "gt", "gte", "lt", "lte", "in", "contains", "exists"].map(
                              (op) => (
                                <SelectItem key={op} value={op}>
                                  {op}
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Comparison Value</Label>
                        <Input
                          className="h-7 font-mono text-xs"
                          value={String(selectedNode.data.config.value ?? "")}
                          onChange={(e) =>
                            updateNodeData(selectedNode.id, {
                              config: { ...selectedNode.data.config, value: e.target.value },
                            })
                          }
                        />
                      </div>
                    </>
                  )}

                  {(selectedNode.type === "power_automate" ||
                    selectedNode.type === "external_api" ||
                    selectedNode.type === "notification") && (
                    <div className="space-y-1">
                      <Label className="text-xs">Connector Integration</Label>
                      <Select
                        value={String(selectedNode.data.config.integration_id || "")}
                        onValueChange={(val) =>
                          updateNodeData(selectedNode.id, {
                            config: { ...selectedNode.data.config, integration_id: val },
                          })
                        }
                      >
                        <SelectTrigger className="h-7 text-xs">
                          <SelectValue placeholder="Select integration..." />
                        </SelectTrigger>
                        <SelectContent>
                          {integrations?.map((integ) => (
                            <SelectItem key={integ.id} value={integ.id}>
                              {integ.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {selectedNode.type === "human_approval" && (
                    <div className="space-y-1">
                      <Label className="text-xs">Approval Prompt Title</Label>
                      <Input
                        className="h-7 text-xs"
                        value={String(selectedNode.data.config.title || "")}
                        onChange={(e) =>
                          updateNodeData(selectedNode.id, {
                            config: { ...selectedNode.data.config, title: e.target.value },
                          })
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {/* Dry-Run Tester */}
          <Card>
            <CardHeader className="p-3 pb-2">
              <CardTitle className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <FlaskConical className="h-3.5 w-3.5" />
                Dry-Run Test
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-3 pt-0">
              <textarea
                rows={4}
                className="w-full rounded-md border bg-background p-2 font-mono text-[11px]"
                value={sampleJson}
                onChange={(e) => setSampleJson(e.target.value)}
              />
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                disabled={dryRunMutation.isPending}
                onClick={() => dryRunMutation.mutate()}
              >
                Run Dry-Run Simulation
              </Button>
              {dryRunResult && (
                <div className="space-y-1 rounded-md border bg-muted/40 p-2 text-[11px]">
                  <div className="font-semibold">
                    Result: {String(dryRunResult.final_status)}
                  </div>
                  {(
                    (dryRunResult.trace as Array<{ label: string; type: string }>) || []
                  ).map((step, i) => (
                    <div key={i} className="font-mono text-muted-foreground">
                      {i + 1}. [{step.type}] {step.label}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
