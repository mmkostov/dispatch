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
    group: "Flow" | "Logic" | "Integrations" | "Governance"
    iconTint: string
    icon: React.ComponentType<{ className?: string }>
    defaultConfig: Record<string, unknown>
  }
> = {
  trigger: {
    label: "Trigger",
    group: "Flow",
    iconTint: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    icon: Play,
    defaultConfig: { event: "document.processed" },
  },
  end: {
    label: "End",
    group: "Flow",
    iconTint: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    icon: Flag,
    defaultConfig: { outcome: "completed" },
  },
  condition: {
    label: "Condition",
    group: "Logic",
    iconTint: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
    icon: GitFork,
    defaultConfig: { field: "total_amount", operator: "gt", value: 1000 },
  },
  transformation: {
    label: "Transformation",
    group: "Logic",
    iconTint: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    icon: Repeat,
    defaultConfig: { mappings: {} },
  },
  delay: {
    label: "Delay",
    group: "Logic",
    iconTint: "bg-muted text-muted-foreground",
    icon: Clock,
    defaultConfig: { delay_seconds: 60 },
  },
  power_automate: {
    label: "Power Automate",
    group: "Integrations",
    iconTint: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    icon: Zap,
    defaultConfig: { integration_id: "", event: "document.validated" },
  },
  external_api: {
    label: "External API",
    group: "Integrations",
    iconTint: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
    icon: Globe,
    defaultConfig: { integration_id: "" },
  },
  notification: {
    label: "Notification",
    group: "Integrations",
    iconTint: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
    icon: Bell,
    defaultConfig: { integration_id: "" },
  },
  database_action: {
    label: "Database Action",
    group: "Integrations",
    iconTint: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    icon: Database,
    defaultConfig: { action: "update_document_status", status: "approved" },
  },
  human_approval: {
    label: "Human Approval",
    group: "Governance",
    iconTint: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
    icon: UserCheck,
    defaultConfig: { title: "Approval required", summary: "" },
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
      className={`min-w-[205px] rounded-lg border bg-card px-3 py-2.5 text-card-foreground transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] ${
        selected
          ? "border-primary ring-2 ring-primary/25"
          : "border-border hover:border-foreground/25"
      }`}
    >
      {!isTrigger && <Handle type="target" position={Position.Top} />}

      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${meta.iconTint}`}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {meta.label}
          </div>
          <div className="truncate text-xs font-semibold tracking-tight">
            {data.label}
          </div>
        </div>
      </div>

      {isCondition && (
        <>
          <div className="mt-2 flex justify-between border-t border-border pt-1.5 font-mono text-[10px] text-muted-foreground">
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
          <div className="mt-2 flex justify-between border-t border-border pt-1.5 font-mono text-[10px] text-muted-foreground">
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
