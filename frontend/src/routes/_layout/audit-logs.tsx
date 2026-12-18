import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Search } from "lucide-react"
import { useState } from "react"
import { dispatchApi } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Audit Logs</h1>
        <p className="text-xs text-muted-foreground">
          Append-only, tenant-isolated compliance record of all system actions, approvals, and configuration changes
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <CardTitle className="text-sm font-medium">
            Events ({data?.total ?? 0})
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Filter by action..."
                className="h-8 w-48 pl-8 text-xs"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
              />
            </div>
            <Input
              placeholder="Correlation ID..."
              className="h-8 w-48 font-mono text-xs"
              value={corrFilter}
              onChange={(e) => setCorrFilter(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Timestamp</TableHead>
                <TableHead className="text-xs">Actor</TableHead>
                <TableHead className="text-xs">Action</TableHead>
                <TableHead className="text-xs">Resource</TableHead>
                <TableHead className="text-xs">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data?.items.length ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                    No audit events match your filter.
                  </TableCell>
                </TableRow>
              ) : (
                data.items.map((ev) => (
                  <TableRow key={ev.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(ev.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs">{ev.actor_email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {ev.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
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
        </CardContent>
      </Card>
    </div>
  )
}
