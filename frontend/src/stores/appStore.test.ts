import { describe, expect, it } from "vitest"
import { useTenantStore, useWorkflowEditorStore } from "./appStore"

describe("useTenantStore", () => {
  it("persists and updates activeTenantId", () => {
    useTenantStore.getState().setActiveTenantId("tenant-123")
    expect(useTenantStore.getState().activeTenantId).toBe("tenant-123")
    useTenantStore.getState().setActiveTenantId(null)
    expect(useTenantStore.getState().activeTenantId).toBeNull()
  })
})

describe("useWorkflowEditorStore", () => {
  it("loads graph, adds/updates/removes nodes, and tracks dirty state", () => {
    const store = useWorkflowEditorStore.getState()
    store.loadGraph(
      [
        {
          id: "trigger-1",
          type: "trigger",
          position: { x: 0, y: 0 },
          data: { label: "Start", config: {} },
        },
      ],
      [],
    )
    expect(useWorkflowEditorStore.getState().isDirty).toBe(false)

    store.addNode({
      id: "cond-1",
      type: "condition",
      position: { x: 0, y: 100 },
      data: { label: "Check Amount", config: { field: "total_amount", operator: "gt", value: 1000 } },
    })
    expect(useWorkflowEditorStore.getState().nodes).toHaveLength(2)
    expect(useWorkflowEditorStore.getState().isDirty).toBe(true)

    store.updateNodeData("cond-1", { label: "Amount > 1000" })
    expect(
      useWorkflowEditorStore.getState().nodes.find((n) => n.id === "cond-1")?.data.label,
    ).toBe("Amount > 1000")

    store.removeNode("cond-1")
    expect(useWorkflowEditorStore.getState().nodes).toHaveLength(1)
  })
})
