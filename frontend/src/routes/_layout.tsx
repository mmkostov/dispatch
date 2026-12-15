import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router"
import { Search } from "lucide-react"
import { useState } from "react"
import { Appearance } from "@/components/Common/Appearance"
import { CommandPalette } from "@/components/Common/CommandPalette"
import AppSidebar from "@/components/Sidebar/AppSidebar"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { isLoggedIn, useAuth } from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout")({
  component: Layout,
  beforeLoad: async () => {
    if (!isLoggedIn()) {
      throw redirect({ to: "/login" })
    }
  },
})

const ROUTE_BREADCRUMBS: Array<{ prefix: string; group: string; page: string }> = [
  { prefix: "/inbox/", group: "Operations", page: "Inbox / Document Detail" },
  { prefix: "/inbox", group: "Operations", page: "Inbox" },
  { prefix: "/approvals", group: "Operations", page: "Approvals" },
  { prefix: "/document-types", group: "Automation", page: "Document Types" },
  { prefix: "/workflows/", group: "Automation", page: "Workflows / Visual Studio" },
  { prefix: "/workflows", group: "Automation", page: "Workflows" },
  { prefix: "/executions", group: "Automation", page: "Executions" },
  { prefix: "/integrations", group: "Automation", page: "Integrations" },
  { prefix: "/evaluation", group: "Governance", page: "Model Evaluation" },
  { prefix: "/audit-logs", group: "Governance", page: "Audit Logs" },
  { prefix: "/settings", group: "Governance", page: "Settings" },
]

function Layout() {
  const { user } = useAuth()
  const [cmdOpen, setCmdOpen] = useState(false)
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const crumb =
    pathname === "/"
      ? { group: "Operations", page: "Overview" }
      : ROUTE_BREADCRUMBS.find((r) => pathname.startsWith(r.prefix)) ?? {
          group: "Operations",
          page: "Overview",
        }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background/85 px-6 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3 text-[0.8rem]">
            <SidebarTrigger className="-ml-2 text-muted-foreground hover:text-foreground" />
            <span className="hidden text-muted-foreground sm:inline">{crumb.group}</span>
            <span className="hidden text-muted-foreground/40 sm:inline">/</span>
            <span className="truncate font-semibold text-foreground">{crumb.page}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="tactile hidden h-8 items-center gap-3 rounded-md border border-input px-3 text-[0.8rem] text-muted-foreground hover:border-foreground/40 hover:text-foreground md:inline-flex"
            >
              <Search className="size-3.5" />
              <span>Jump to…</span>
              <kbd className="font-mono text-[0.68rem] text-muted-foreground/80">⌘K</kbd>
            </button>

            {user?.provider_mode === "fixture" && (
              <span
                className="inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-foreground"
                title="Running with local fixture AI providers (configure Azure keys for live cloud inference)"
              >
                <span className="size-1.5 rounded-full bg-amber-500" />
                Fixture mode
              </span>
            )}
            {user?.provider_mode === "azure" && (
              <span className="inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-foreground">
                <span className="size-1.5 rounded-full bg-emerald-600" />
                Azure live
              </span>
            )}
            <Appearance />
          </div>
        </header>

        <main className="flex-1 px-6 pt-9 pb-16 md:px-10">
          <div key={pathname} className="rise mx-auto max-w-[1180px]">
            <Outlet />
          </div>
        </main>
      </SidebarInset>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </SidebarProvider>
  )
}
