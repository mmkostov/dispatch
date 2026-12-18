import { Handle, type NodeProps, Position } from "@xyflow/react"
import {
  Bell,
  Clock,
  Database,
  Flag,
  GitFork,
  Globe,
  Play,
  Repeat,
  UserCheck,
  Zap,
} from "lucide-react"
import { memo } from "react"
import type { DispatchFlowNode } from "@/stores/appStore"

export const NODE_META: Record<
  string,
  {
    label: string
    accent: string
    icon: React.ComponentType<{ className?: string }>
    defaultConfig: Record<string, unknown>
  }
> = {
  trigger: {
    label: "Trigger",
    accent: "border-l-blue-600",
    icon: Play,
    defaultConfig: { event: "document.processed" },
  },
  condition: {
    label: "Condition",
    accent: "border-l-amber-500",
    icon: GitFork,
    defaultConfig: { field: "total_amount", operator: "gt", value: 1000 },
  },
  transformation: {
    label: "Transformation",
    accent: "border-l-indigo-500",
    icon: Repeat,
    defaultConfig: { mappings: {} },
  },
  external_api: {
    label: "External API",
    accent: "border-l-cyan-600",
    icon: Globe,
    defaultConfig: { integration_id: "" },
  },
  power_automate: {
    label: "Power Automate",
    accent: "border-l-sky-600",
    icon: Zap,
    defaultConfig: { integration_id: "", event: "document.validated" },
  },
  human_approval: {
    label: "Human Approval",
    accent: "border-l-orange-500",
    icon: UserCheck,
    defaultConfig: { title: "Approval required", summary: "" },
  },
  notification: {
    label: "Notification",
    accent: "border-l-violet-500",
    icon: Bell,
    defaultConfig: { integration_id: "" },
  },
  database_action: {
    label: "Database Action",
    accent: "border-l-emerald-600",
    icon: Database,
    defaultConfig: { action: "update_document_status", status: "approved" },
  },
  delay: {
    label: "Delay",
    accent: "border-l-slate-500",
    icon: Clock,
    defaultConfig: { delay_seconds: 60 },
  },
  end: {
    label: "End",
    accent: "border-l-emerald-700",
    icon: Flag,
    defaultConfig: { outcome: "completed" },
  },
}

const BaseDispatchNode = memo(function BaseDispatchNode({
  type,
  data,
  selected,
}: NodeProps<DispatchFlowNode>) {
  const meta = NODE_META[type || "trigger"] ?? NODE_META.trigger
  const Icon = meta.icon
  const isCondition = type === "condition"
  const isApproval = type === "human_approval"
  const isTrigger = type === "trigger"
  const isEnd = type === "end"

  return (
    <div
      className={`min-w-[190px] rounded-md border border-l-4 bg-card px-3 py-2 text-card-foreground shadow-xs transition-shadow ${meta.accent} ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      {!isTrigger && <Handle type="target" position={Position.Top} />}

      <div className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {meta.label}
          </div>
          <div className="truncate text-xs font-semibold">{data.label}</div>
        </div>
      </div>

      {isCondition && (
        <>
          <div className="mt-1.5 flex justify-between text-[10px] font-mono text-muted-foreground">
            <span>true</span>
            <span>false</span>
          </div>
          <Handle
            id="true"
            type="source"
            position={Position.Bottom}
            style={{ left: "25%" }}
          />
          <Handle
            id="false"
            type="source"
            position={Position.Bottom}
            style={{ left: "75%" }}
          />
        </>
      )}

      {isApproval && (
        <>
          <div className="mt-1.5 flex justify-between text-[10px] font-mono text-muted-foreground">
            <span>approved</span>
            <span>rejected</span>
          </div>
          <Handle
            id="approved"
            type="source"
            position={Position.Bottom}
            style={{ left: "25%" }}
          />
          <Handle
            id="rejected"
            type="source"
            position={Position.Bottom}
            style={{ left: "75%" }}
          />
        </>
      )}

      {!isCondition && !isApproval && !isEnd && (
        <Handle type="source" position={Position.Bottom} />
      )}
    </div>
  )
})

export const dispatchNodeTypes = {
  trigger: BaseDispatchNode,
  condition: BaseDispatchNode,
  transformation: BaseDispatchNode,
  external_api: BaseDispatchNode,
  power_automate: BaseDispatchNode,
  human_approval: BaseDispatchNode,
  notification: BaseDispatchNode,
  database_action: BaseDispatchNode,
  delay: BaseDispatchNode,
  end: BaseDispatchNode,
}
