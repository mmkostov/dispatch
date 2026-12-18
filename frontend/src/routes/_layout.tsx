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
        <header className="sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/90 px-5 backdrop-blur-md">
          {/* Left Breadcrumb */}
          <div className="flex min-w-0 items-center gap-2.5 text-xs">
            <SidebarTrigger className="-ml-1 text-muted-foreground hover:text-foreground" />
            <span className="h-3.5 w-px bg-border" aria-hidden="true" />
            <span className="hidden text-muted-foreground sm:inline">
              {crumb.group}
            </span>
            <span className="hidden text-muted-foreground/50 sm:inline">/</span>
            <span className="truncate font-semibold text-foreground">
              {crumb.page}
            </span>
          </div>

          {/* Right Command Trigger + Mode + Theme */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="tactile hidden h-8 w-56 items-center justify-between rounded-md border border-border bg-background/80 px-2.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground md:inline-flex"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                <span>Jump or search...</span>
              </span>
              <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </button>

            {user?.provider_mode === "fixture" && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                title="Running with local fixture AI providers (configure Azure keys for live cloud inference)"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Fixture Mode
              </span>
            )}
            {user?.provider_mode === "azure" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Azure Live
              </span>
            )}
            <Appearance />
          </div>
        </header>

        <main className="flex-1 px-5 py-6 md:px-7">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </SidebarInset>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </SidebarProvider>
  )
}
