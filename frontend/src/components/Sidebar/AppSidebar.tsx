import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import { Check, ChevronsUpDown, LogOut } from "lucide-react"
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
      { title: "Overview", path: "/" },
      { title: "Inbox", path: "/inbox" },
      { title: "Approvals", path: "/approvals", badgeKey: "approvals" as const },
    ],
  },
  {
    label: "Automation",
    items: [
      { title: "Document Types", path: "/document-types" },
      { title: "Workflows", path: "/workflows" },
      { title: "Executions", path: "/executions" },
      { title: "Integrations", path: "/integrations" },
    ],
  },
  {
    label: "Governance",
    items: [
      { title: "Model Evaluation", path: "/evaluation" },
      { title: "Audit Logs", path: "/audit-logs" },
      { title: "Settings", path: "/settings" },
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

  const handleTenantChange = (tid: string) => {
    setActiveTenantId(tid)
    queryClient.invalidateQueries()
  }

  return (
    <Sidebar
      collapsible="offcanvas"
      className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <SidebarHeader className="gap-5 px-5 pt-6 pb-4">
        <Link to="/" className="display text-[1.7rem] leading-none text-foreground">
          Dispatch<span className="text-primary">.</span>
        </Link>

        {activeMembership && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="tactile group flex w-full min-w-0 items-center justify-between gap-2 border-y border-sidebar-border py-2.5 text-left hover:border-foreground/40"
              >
                <div className="min-w-0">
                  <div className="truncate text-[0.82rem] font-semibold leading-tight text-foreground">
                    {activeMembership.tenant_name}
                  </div>
                  <div className="truncate text-[0.7rem] capitalize text-muted-foreground">
                    {activeMembership.role.replace(/_/g, " ")}
                  </div>
                </div>
                <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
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
                    <div className="text-[10px] capitalize text-muted-foreground">
                      {m.role.replace(/_/g, " ")}
                    </div>
                  </div>
                  {m.tenant_id === activeMembership.tenant_id && (
                    <Check className="size-3.5 shrink-0 text-primary" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </SidebarHeader>

      <SidebarContent className="px-3 py-2">
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label} className="py-2">
            <SidebarGroupLabel className="caption-label h-6 px-2.5">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-px">
                {group.items.map((item) => {
                  const isActive =
                    item.path === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.path)
                  const pendingCount =
                    "badgeKey" in item && item.badgeKey === "approvals"
                      ? (metrics?.pending_approvals ?? 0)
                      : 0

                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        className={`h-8 rounded-md px-2.5 text-[0.86rem] transition-[background-color,color] duration-150 ${
                          isActive
                            ? "bg-transparent font-semibold text-foreground hover:bg-transparent"
                            : "font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-foreground"
                        }`}
                      >
                        <Link to={item.path} className="flex w-full items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={`size-1.5 shrink-0 rounded-full transition-[background-color,transform] duration-200 ease-[var(--ease-out)] ${
                              isActive ? "scale-100 bg-primary" : "scale-50 bg-transparent"
                            }`}
                          />
                          <span className="flex-1">{item.title}</span>
                          {pendingCount > 0 && (
                            <span className="rounded-full bg-primary px-1.5 text-[0.68rem] font-semibold leading-[1.2rem] tabular-nums text-primary-foreground">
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

      <SidebarFooter className="border-t border-sidebar-border px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[0.82rem] font-semibold leading-tight text-foreground">
              {user?.full_name || "Operator"}
            </p>
            <p className="truncate text-[0.7rem] text-muted-foreground">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="tactile inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="size-3.5" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

export default AppSidebar
