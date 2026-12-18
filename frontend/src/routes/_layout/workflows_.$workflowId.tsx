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
import { ArrowLeft, FlaskConical, Rocket, Save, SlidersHorizontal, Trash2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { dispatchNodeTypes, NODE_META } from "@/components/Workflows/WorkflowNodes"
import { Button } from "@/components/ui/button"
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

const PALETTE_GROUPS = ["Flow", "Logic", "Integrations", "Governance"] as const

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

  const [inspectorTab, setInspectorTab] = useState<"config" | "dryrun">("config")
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
          { ...connection, label: connection.sourceHandle || undefined },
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
      position: { x: 180 + (nodes.length % 4) * 50, y: 80 + nodes.length * 45 },
      data: { label: meta.label, config: { ...meta.defaultConfig } },
    })
    setInspectorTab("config")
  }

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/workflows"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Back to Workflows"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">
                {workflow?.name || "Workflow Editor"}
              </h1>
              {workflow && <StatusPill status={workflow.status} />}
              {workflow?.active_version && (
                <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  v{workflow.active_version}
                </span>
              )}
              {isDirty && (
                <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  Unsaved changes
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{workflow?.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </Button>
          <Button
            disabled={publishMutation.isPending}
            onClick={() => publishMutation.mutate()}
          >
            <Rocket className="h-3.5 w-3.5" />
            Publish Version
          </Button>
        </div>
      </div>

      {/* Unified 3-Pane Studio Shell */}
      <div className="atlas-panel grid h-[calc(100vh-12rem)] min-h-[540px] overflow-hidden lg:grid-cols-12">
        {/* Left: Grouped Node Palette */}
        <aside className="overflow-y-auto border-b border-border bg-muted/40 p-3 lg:col-span-2 lg:border-r lg:border-b-0">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Node Palette
          </div>
          <div className="space-y-3">
            {PALETTE_GROUPS.map((group) => (
              <div key={group} className="space-y-1">
                <div className="px-1 text-[10px] font-medium text-muted-foreground/80">
                  {group}
                </div>
                {Object.entries(NODE_META)
                  .filter(([, meta]) => meta.group === group)
                  .map(([type, meta]) => {
                    const Icon = meta.icon
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => handleAddNode(type)}
                        className="flex w-full items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-left text-xs transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-border hover:bg-card active:scale-[0.98]"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${meta.iconTint}`}
                        >
                          <Icon className="h-3 w-3" />
                        </span>
                        <span className="truncate font-medium">{meta.label}</span>
                      </button>
                    )
                  })}
              </div>
            ))}
          </div>
        </aside>

        {/* Center: React Flow Canvas */}
        <div className="relative h-full min-h-[380px] lg:col-span-7">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={dispatchNodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_e, node) => {
              selectNode(node.id)
              setInspectorTab("config")
            }}
            onPaneClick={() => selectNode(null)}
            fitView
          >
            <Background gap={20} size={1} />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>

        {/* Right: Tabbed Inspector (Configure | Dry-Run) */}
        <aside className="flex flex-col overflow-y-auto border-t border-border bg-card lg:col-span-3 lg:border-t-0 lg:border-l">
          <div className="grid grid-cols-2 border-b border-border text-xs">
            <button
              type="button"
              onClick={() => setInspectorTab("config")}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 font-medium transition-colors ${
                inspectorTab === "config"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Inspector
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("dryrun")}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 font-medium transition-colors ${
                inspectorTab === "dryrun"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Dry-Run
            </button>
          </div>

          {inspectorTab === "config" ? (
            <div className="flex-1 space-y-3 p-3.5 text-xs">
              {!selectedNode ? (
                <div className="py-8 text-center text-muted-foreground">
                  Select a node on the canvas to configure its rules, connector, or approval prompt.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {selectedNode.type}
                    </span>
                    {selectedNode.type !== "trigger" && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeNode(selectedNode.id)}
                        title="Remove node"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Node Label</Label>
                    <Input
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
                          className="font-mono"
                          value={String(selectedNode.data.config.field || "")}
                          onChange={(e) =>
                            updateNodeData(selectedNode.id, {
                              config: { ...selectedNode.data.config, field: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Deterministic Operator</Label>
                        <Select
                          value={String(selectedNode.data.config.operator || "eq")}
                          onValueChange={(val) =>
                            updateNodeData(selectedNode.id, {
                              config: { ...selectedNode.data.config, operator: val },
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {["eq", "neq", "gt", "gte", "lt", "lte", "in", "contains", "exists"].map(
                              (op) => (
                                <SelectItem key={op} value={op} className="font-mono text-xs">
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
                          className="font-mono"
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
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Select integration..." />
                        </SelectTrigger>
                        <SelectContent>
                          {integrations?.map((integ) => (
                            <SelectItem key={integ.id} value={integ.id} className="text-xs">
                              {integ.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {selectedNode.type === "human_approval" && (
                    <div className="space-y-1">
                      <Label className="text-xs">Approval Title</Label>
                      <Input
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
            </div>
          ) : (
            <div className="flex-1 space-y-3 p-3.5 text-xs">
              <div className="space-y-1">
                <Label className="text-xs">Sample Document Fields (JSON)</Label>
                <textarea
                  rows={6}
                  className="w-full rounded-md border border-input bg-muted/30 p-2 font-mono text-[11px] outline-none focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-[3px]"
                  value={sampleJson}
                  onChange={(e) => setSampleJson(e.target.value)}
                />
              </div>
              <Button
                className="w-full"
                disabled={dryRunMutation.isPending}
                onClick={() => dryRunMutation.mutate()}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Run Dry-Run Simulation
              </Button>
              {dryRunResult && (
                <div className="space-y-1.5 rounded-md border border-border bg-muted/35 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-muted-foreground">Outcome</span>
                    <StatusPill status={String(dryRunResult.final_status)} />
                  </div>
                  <div className="divide-y divide-border pt-1">
                    {(
                      (dryRunResult.trace as Array<{ label: string; type: string }>) || []
                    ).map((step, i) => (
                      <div key={i} className="py-1 font-mono text-[10px] text-foreground">
                        {i + 1}. [{step.type}] {step.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
