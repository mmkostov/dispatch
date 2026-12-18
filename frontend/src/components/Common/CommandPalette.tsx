import { useNavigate } from "@tanstack/react-router"
import {
  Activity,
  BarChart3,
  CheckCircle2,
  FileCode2,
  GitBranch,
  Inbox,
  LayoutDashboard,
  Moon,
  Plug,
  ScrollText,
  Search,
  Settings,
  Sun,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { useTheme } from "@/components/theme-provider"

interface CommandItem {
  id: string
  label: string
  group: string
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  action: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const commands = useMemo<CommandItem[]>(
    () => [
      {
        id: "nav-overview",
        label: "Overview",
        group: "Navigation",
        hint: "Operational command center",
        icon: LayoutDashboard,
        action: () => navigate({ to: "/" }),
      },
      {
        id: "nav-inbox",
        label: "Document Inbox",
        group: "Navigation",
        hint: "Upload & review documents",
        icon: Inbox,
        action: () => navigate({ to: "/inbox" }),
      },
      {
        id: "nav-approvals",
        label: "Human Approvals",
        group: "Navigation",
        hint: "Pending sign-off queue",
        icon: CheckCircle2,
        action: () => navigate({ to: "/approvals" }),
      },
      {
        id: "nav-doctypes",
        label: "Document Types & Schemas",
        group: "Automation",
        hint: "Visual schema builder",
        icon: FileCode2,
        action: () => navigate({ to: "/document-types" }),
      },
      {
        id: "nav-workflows",
        label: "Visual Workflows",
        group: "Automation",
        hint: "React Flow DAG builder",
        icon: GitBranch,
        action: () => navigate({ to: "/workflows" }),
      },
      {
        id: "nav-executions",
        label: "Workflow Executions",
        group: "Automation",
        hint: "Step traces & retries",
        icon: Activity,
        action: () => navigate({ to: "/executions" }),
      },
      {
        id: "nav-integrations",
        label: "Integrations & Power Automate",
        group: "Automation",
        hint: "Connectors & webhooks",
        icon: Plug,
        action: () => navigate({ to: "/integrations" }),
      },
      {
        id: "nav-eval",
        label: "Model Evaluation & MLOps",
        group: "Governance",
        hint: "Train, evaluate & promote",
        icon: BarChart3,
        action: () => navigate({ to: "/evaluation" }),
      },
      {
        id: "nav-audit",
        label: "Audit Logs",
        group: "Governance",
        hint: "Append-only compliance ledger",
        icon: ScrollText,
        action: () => navigate({ to: "/audit-logs" }),
      },
      {
        id: "nav-settings",
        label: "Organisation Settings & RBAC",
        group: "Governance",
        hint: "Tenants, roles & retention",
        icon: Settings,
        action: () => navigate({ to: "/settings" }),
      },
      {
        id: "act-theme",
        label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        group: "Preferences",
        hint: "Toggle Atlas appearance",
        icon: theme === "dark" ? Sun : Moon,
        action: () => setTheme(theme === "dark" ? "light" : "dark"),
      },
    ],
    [navigate, theme, setTheme],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint && c.hint.toLowerCase().includes(q)),
    )
  }, [commands, query])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        onOpenChange(!open)
      } else if (e.key === "Escape" && open) {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (open) {
      setQuery("")
      setActiveIndex(0)
      inputRef.current?.focus()
    }
  }, [open])

  if (!open) return null

  const execute = (item: CommandItem) => {
    onOpenChange(false)
    item.action()
  }

  return (
    /* Emil Kowalski rule: zero open/close animation on keyboard-initiated command palette */
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 pt-[14vh] px-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false)
      }}
    >
      <div
        role="dialog"
        aria-label="Command Palette"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault()
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1))
              } else if (e.key === "ArrowUp") {
                e.preventDefault()
                setActiveIndex((i) => Math.max(0, i - 1))
              } else if (e.key === "Enter" && filtered[activeIndex]) {
                e.preventDefault()
                execute(filtered[activeIndex])
              }
            }}
            placeholder="Jump to view or run action..."
            className="h-7 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No matching views or commands.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon
              const isSelected = idx === activeIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(item)}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs ${
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground hover:bg-accent"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        isSelected ? "text-primary-foreground" : "text-muted-foreground"
                      }`}
                    />
                    <span className="font-medium">{item.label}</span>
                  </div>
                  {item.hint && (
                    <span
                      className={`text-[11px] ${
                        isSelected
                          ? "text-primary-foreground/80"
                          : "text-muted-foreground"
                      }`}
                    >
                      {item.hint}
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
