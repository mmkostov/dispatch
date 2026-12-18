import { useQueryClient } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import {
  Activity,
  BarChart3,
  Building2,
  CheckCircle2,
  FileCode2,
  GitBranch,
  Inbox,
  LayoutDashboard,
  LogOut,
  Plug,
  ScrollText,
  Settings,
  Workflow,
} from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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

const NAV_ITEMS = [
  { title: "Overview", path: "/", icon: LayoutDashboard },
  { title: "Inbox", path: "/inbox", icon: Inbox },
  { title: "Document Types", path: "/document-types", icon: FileCode2 },
  { title: "Workflows", path: "/workflows", icon: GitBranch },
  { title: "Executions", path: "/executions", icon: Activity },
  { title: "Approvals", path: "/approvals", icon: CheckCircle2 },
  { title: "Integrations", path: "/integrations", icon: Plug },
  { title: "Model Evaluation", path: "/evaluation", icon: BarChart3 },
  { title: "Audit Logs", path: "/audit-logs", icon: ScrollText },
  { title: "Settings", path: "/settings", icon: Settings },
] as const

export function AppSidebar() {
  const { user, logout } = useAuth()
  const queryClient = useQueryClient()
  const activeTenantId = useTenantStore((s) => s.activeTenantId)
  const setActiveTenantId = useTenantStore((s) => s.setActiveTenantId)
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const handleTenantChange = (tid: string) => {
    setActiveTenantId(tid)
    queryClient.invalidateQueries()
  }

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader className="border-b px-3 py-3">
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Workflow className="h-4 w-4" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold tracking-tight">Dispatch</span>
            <span className="text-[11px] text-muted-foreground">
              Document Intelligence
            </span>
          </div>
        </div>
        {user && user.memberships.length > 0 && (
          <div className="mt-2.5 group-data-[collapsible=icon]:hidden">
            <Select
              value={activeTenantId ?? user.memberships[0].tenant_id}
              onValueChange={handleTenantChange}
            >
              <SelectTrigger className="h-8 text-xs">
                <Building2 className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue placeholder="Select organisation" />
              </SelectTrigger>
              <SelectContent>
                {user.memberships.map((m) => (
                  <SelectItem key={m.tenant_id} value={m.tenant_id}>
                    {m.tenant_name} ({m.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-[11px] uppercase tracking-wider">
            Platform
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.path === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.path)
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.title}
                    >
                      <Link to={item.path}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-xs font-medium">{user?.full_name || "User"}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

export default AppSidebar
