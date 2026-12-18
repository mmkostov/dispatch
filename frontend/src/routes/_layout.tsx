import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"
import { ShieldAlert } from "lucide-react"
import { Appearance } from "@/components/Common/Appearance"
import AppSidebar from "@/components/Sidebar/AppSidebar"
import { Badge } from "@/components/ui/badge"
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

function Layout() {
  const { user } = useAuth()

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between border-b bg-background/95 px-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="-ml-1 text-muted-foreground" />
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Dispatch Control Plane
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user?.provider_mode === "fixture" && (
              <Badge
                variant="outline"
                className="gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                title="Running with local fixture AI providers (no paid Azure keys configured)"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Fixture Mode
              </Badge>
            )}
            {user?.provider_mode === "azure" && (
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                Azure Live
              </Badge>
            )}
            <Appearance />
          </div>
        </header>
        <main className="flex-1 bg-muted/20 p-5 md:p-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
