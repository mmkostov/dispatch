import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  FileCode2,
  GitBranch,
  Inbox,
  LayoutDashboard,
  LogOut,
  Plug,
  ScrollText,
  Settings,
} from "lucide-react"
import { dispatchApi } from "@/api/dispatch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { useAuth } from "@/hooks/useAuth"
import { useTenantStore } from "@/stores/appStore"

const NAV_GROUPS = [
  {
    label: "Operations",
    items: [
      { title: "Overview", path: "/", icon: LayoutDashboard },
      { title: "Inbox", path: "/inbox", icon: Inbox },
      { title: "Approvals", path: "/approvals", icon: CheckCircle2, badgeKey: "approvals" as const },
    ],
  },
  {
    label: "Automation",
    items: [
      { title: "Document Types", path: "/document-types", icon: FileCode2 },
      { title: "Workflows", path: "/workflows", icon: GitBranch },
      { title: "Executions", path: "/executions", icon: Activity },
      { title: "Integrations", path: "/integrations", icon: Plug },
    ],
  },
  {
    label: "Governance",
    items: [
      { title: "Model Evaluation", path: "/evaluation", icon: BarChart3 },
      { title: "Audit Logs", path: "/audit-logs", icon: ScrollText },
      { title: "Settings", path: "/settings", icon: Settings },
    ],
  },
]

export function AppSidebar() {
  const { user, logout } = useAuth()
  const queryClient = useQueryClient()
  const activeTenantId = useTenantStore((s) => s.activeTenantId)
  const setActiveTenantId = useTenantStore((s) => s.setActiveTenantId)
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const { data: metrics } = useQuery({
    queryKey: ["overview-metrics"],
    queryFn: dispatchApi.metrics,
    staleTime: 15_000,
    retry: false,
  })

  const activeMembership =
    user?.memberships.find((m) => m.tenant_id === activeTenantId) ??
    user?.memberships[0]

  const initials = (activeMembership?.tenant_name || "D")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("")

  const handleTenantChange = (tid: string) => {
    setActiveTenantId(tid)
    queryClient.invalidateQueries()
  }

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      {/* Brand + Zero-Overflow Organisation Switcher */}
      <SidebarHeader className="gap-3 border-b border-sidebar-border px-3 py-3.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
              <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M3 3.25h4.75a4.5 4.5 0 0 1 0 9H3v-9Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <circle cx="12.5" cy="12" r="1.25" fill="currentColor" />
              </svg>
            </div>
            <div className="flex flex-col leading-none group-data-[collapsible=icon]:hidden">
              <span className="text-[13.5px] font-semibold tracking-tight text-white">
                Dispatch
              </span>
              <span className="mt-0.5 font-mono text-[10px] tracking-wide text-slate-400">
                ATLAS ENGINE
              </span>
            </div>
          </div>
        </div>

        {/* Custom fitted zero-overflow org switcher */}
        {activeMembership && (
          <div className="w-full min-w-0 group-data-[collapsible=icon]:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="tactile flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-left hover:border-white/20 hover:bg-white/[0.07]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-500/20 font-mono text-[10px] font-semibold text-blue-300">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-100 leading-tight">
                        {activeMembership.tenant_name}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-400 capitalize">
                        {activeMembership.role.replace(/_/g, " ")}
                      </div>
                    </div>
                  </div>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                  Organisations
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {user?.memberships.map((m) => (
                  <DropdownMenuItem
                    key={m.tenant_id}
                    onClick={() => handleTenantChange(m.tenant_id)}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{m.tenant_name}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {m.role}
                      </div>
                    </div>
                    {m.tenant_id === activeMembership.tenant_id && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </SidebarHeader>

      {/* Grouped Navigation */}
      <SidebarContent className="px-2 py-2.5">
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label} className="py-1.5">
            <SidebarGroupLabel className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map((item) => {
                  const isActive =
                    item.path === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.path)
                  const pendingCount =
                    "badgeKey" in item && item.badgeKey === "approvals"
                      ? metrics?.pending_approvals ?? 0
                      : 0

                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.title}
                        className={`relative h-8.5 rounded-md px-2.5 text-[12.5px] font-medium transition-[background-color,color] duration-150 ${
                          isActive
                            ? "bg-blue-500/15 text-white hover:bg-blue-500/20 hover:text-white"
                            : "text-slate-300/85 hover:bg-white/[0.05] hover:text-white"
                        }`}
                      >
                        <Link to={item.path} className="flex w-full items-center justify-between">
                          <span className="flex items-center gap-2.5">
                            {isActive && (
                              <span
                                className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r bg-blue-400"
                                aria-hidden="true"
                              />
                            )}
                            <item.icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? "text-blue-400" : "text-slate-400"
                              }`}
                            />
                            <span>{item.title}</span>
                          </span>
                          {pendingCount > 0 && (
                            <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-amber-300 group-data-[collapsible=icon]:hidden">
                              {pendingCount}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/* Footer Operator Strip */}
      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 group-data-[collapsible=icon]:hidden">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-[11px] font-semibold text-slate-200 ring-1 ring-white/10">
              {(user?.full_name || user?.email || "U")[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-100 leading-tight">
                {user?.full_name || "Operator"}
              </p>
              <p className="truncate font-mono text-[10px] text-slate-400">
                {user?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="tactile inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.08] hover:text-white"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

export default AppSidebar
