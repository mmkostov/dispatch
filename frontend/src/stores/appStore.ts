import { create } from "zustand"
import { subscribeWithSelector } from "zustand/middleware"
import type { Edge, Node } from "@xyflow/react"

export interface TenantState {
  activeTenantId: string | null
}

export interface TenantActions {
  setActiveTenantId: (tenantId: string | null) => void
}

export type TenantStore = TenantState & TenantActions

const hasLocalStorage = () =>
  typeof window !== "undefined" &&
  typeof window.localStorage !== "undefined" &&
  typeof window.localStorage.getItem === "function"

export const useTenantStore = create<TenantStore>()(
  subscribeWithSelector((set) => ({
    activeTenantId: hasLocalStorage()
      ? window.localStorage.getItem("dispatch_tenant_id")
      : null,
    setActiveTenantId: (tenantId) => {
      if (hasLocalStorage()) {
        if (tenantId) {
          window.localStorage.setItem("dispatch_tenant_id", tenantId)
        } else {
          window.localStorage.removeItem("dispatch_tenant_id")
        }
      }
      set({ activeTenantId: tenantId })
    },
  })),
)

export interface WorkflowNodeData extends Record<string, unknown> {
  label: string
  config: Record<string, unknown>
}

export type DispatchFlowNode = Node<WorkflowNodeData>

export interface WorkflowEditorState {
  nodes: DispatchFlowNode[]
  edges: Edge[]
  selectedNodeId: string | null
  isDirty: boolean
}

export interface WorkflowEditorActions {
  loadGraph: (nodes: DispatchFlowNode[], edges: Edge[]) => void
  setNodes: (nodes: DispatchFlowNode[]) => void
  setEdges: (edges: Edge[]) => void
  selectNode: (nodeId: string | null) => void
  updateNodeData: (nodeId: string, patch: Partial<WorkflowNodeData>) => void
  addNode: (node: DispatchFlowNode) => void
  removeNode: (nodeId: string) => void
  markClean: () => void
}

export type WorkflowEditorStore = WorkflowEditorState & WorkflowEditorActions

export const useWorkflowEditorStore = create<WorkflowEditorStore>()(
  subscribeWithSelector((set) => ({
    nodes: [],
    edges: [],
    selectedNodeId: null,
    isDirty: false,
    loadGraph: (nodes, edges) =>
      set({ nodes, edges, selectedNodeId: null, isDirty: false }),
    setNodes: (nodes) => set({ nodes, isDirty: true }),
    setEdges: (edges) => set({ edges, isDirty: true }),
    selectNode: (selectedNodeId) => set({ selectedNodeId }),
    updateNodeData: (nodeId, patch) =>
      set((state) => ({
        isDirty: true,
        nodes: state.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n,
        ),
      })),
    addNode: (node) =>
      set((state) => ({
        nodes: [...state.nodes, node],
        selectedNodeId: node.id,
        isDirty: true,
      })),
    removeNode: (nodeId) =>
      set((state) => ({
        nodes: state.nodes.filter((n) => n.id !== nodeId),
        edges: state.edges.filter(
          (e) => e.source !== nodeId && e.target !== nodeId,
        ),
        selectedNodeId:
          state.selectedNodeId === nodeId ? null : state.selectedNodeId,
        isDirty: true,
      })),
    markClean: () => set({ isDirty: false }),
  })),
)
