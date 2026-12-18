import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Search } from "lucide-react"
import { useState } from "react"
import { dispatchApi } from "@/api/dispatch"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export const Route = createFileRoute("/_layout/audit-logs")({
  component: AuditLogsPage,
})

function AuditLogsPage() {
  const [actionFilter, setActionFilter] = useState("")
  const [corrFilter, setCorrFilter] = useState("")

  const { data } = useQuery({
    queryKey: ["audit-events", actionFilter, corrFilter],
    queryFn: () =>
      dispatchApi.listAuditEvents({
        action: actionFilter || undefined,
        correlation_id: corrFilter || undefined,
      }),
  })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit Logs</h1>
        <p className="text-xs text-muted-foreground">
          Append-only, tenant-isolated compliance record of all system actions, approvals, and configuration changes
        </p>
      </div>

      <section className="atlas-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
            {data?.total ?? 0} events
          </span>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Filter action..."
                className="w-48 pl-8"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
              />
            </div>
            <Input
              placeholder="Correlation ID..."
              className="w-48 font-mono"
              value={corrFilter}
              onChange={(e) => setCorrFilter(e.target.value)}
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Timestamp</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Actor</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Action</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Resource</TableHead>
              <TableHead className="h-9 text-[11px] font-medium text-muted-foreground">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data?.items.length ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-xs text-muted-foreground">
                  No audit events match your filter.
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((ev) => (
                <TableRow key={ev.id} className="transition-colors hover:bg-muted/35">
                  <TableCell className="whitespace-nowrap py-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                    {new Date(ev.created_at).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-xs">{ev.actor_email}</TableCell>
                  <TableCell>
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium">
                      {ev.action}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {ev.resource_type}:{ev.resource_id.slice(0, 8)}
                  </TableCell>
                  <TableCell className="max-w-xs truncate font-mono text-[11px] text-muted-foreground">
                    {JSON.stringify(ev.details_json)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  )
}
