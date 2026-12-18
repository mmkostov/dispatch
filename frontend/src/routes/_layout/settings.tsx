import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Building2, UserPlus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAuth } from "@/hooks/useAuth"
import { useTenantStore } from "@/stores/appStore"

export const Route = createFileRoute("/_layout/settings")({
  component: SettingsPage,
})

const ROLES = [
  "administrator",
  "workflow_designer",
  "operator",
  "reviewer",
  "auditor",
]

function SettingsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const setActiveTenantId = useTenantStore((s) => s.setActiveTenantId)

  const [newOrgName, setNewOrgName] = useState("")
  const [retentionDays, setRetentionDays] = useState("365")
  const [memberEmail, setMemberEmail] = useState("")
  const [memberName, setMemberName] = useState("")
  const [memberRole, setMemberRole] = useState("reviewer")

  const { data: members } = useQuery({
    queryKey: ["tenant-members"],
    queryFn: dispatchApi.listMembers,
    retry: false,
  })

  const createOrgMutation = useMutation({
    mutationFn: () =>
      dispatchApi.createTenant({
        name: newOrgName,
        retention_days: Number(retentionDays) || 365,
      }),
    onSuccess: (created: { id: string; name: string }) => {
      toast.success(`Organisation "${created.name}" created`)
      setNewOrgName("")
      setActiveTenantId(created.id)
      queryClient.invalidateQueries()
    },
    onError: () => toast.error("Failed to create organisation"),
  })

  const addMemberMutation = useMutation({
    mutationFn: () =>
      dispatchApi.addMember({
        email: memberEmail,
        full_name: memberName,
        role: memberRole,
      }),
    onSuccess: () => {
      toast.success("Member added with RBAC role")
      setMemberEmail("")
      setMemberName("")
      queryClient.invalidateQueries({ queryKey: ["tenant-members"] })
    },
    onError: () => toast.error("Failed to add member (Administrator role required)"),
  })

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      dispatchApi.updateMemberRole(id, role),
    onSuccess: () => {
      toast.success("Member role updated")
      queryClient.invalidateQueries({ queryKey: ["tenant-members"] })
    },
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-xs text-muted-foreground">
          Multi-tenant organisation management, RBAC access control, retention policies, and runtime configuration
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Create Organisation */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Building2 className="h-4 w-4 text-primary" />
              Create New Organisation
            </CardTitle>
            <CardDescription className="text-xs">
              Provision a strictly isolated tenant workspace with its own documents, workflows, models, and audit logs
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Organisation Name</Label>
              <Input
                className="h-8 text-xs"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                placeholder="e.g. Nordic Operations GmbH"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Document Retention Policy (Days)</Label>
              <Input
                type="number"
                className="h-8 text-xs"
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              disabled={!newOrgName.trim() || createOrgMutation.isPending}
              onClick={() => createOrgMutation.mutate()}
            >
              Create Organisation
            </Button>
          </CardContent>
        </Card>

        {/* Runtime & Security Posture */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Runtime &amp; Identity Posture
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between border-b py-1.5">
              <span className="text-muted-foreground">Signed in as</span>
              <span className="font-mono">{user?.email}</span>
            </div>
            <div className="flex justify-between border-b py-1.5">
              <span className="text-muted-foreground">AI &amp; Cloud Provider Mode</span>
              <Badge variant="outline" className="text-[10px] uppercase">
                {user?.provider_mode}
              </Badge>
            </div>
            <div className="flex justify-between border-b py-1.5">
              <span className="text-muted-foreground">Microsoft Entra ID OIDC</span>
              <span>{user?.entra_enabled ? "Configured" : "Not configured (Local dev auth)"}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-muted-foreground">Organisations</span>
              <span>{user?.memberships.length ?? 0}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* RBAC Member Management */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <UserPlus className="h-4 w-4 text-primary" />
            Organisation Members &amp; RBAC
          </CardTitle>
          <CardDescription className="text-xs">
            Assign least-privilege roles: Administrator, Workflow Designer, Operator, Reviewer, or Auditor
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid gap-2 sm:grid-cols-4">
            <Input
              placeholder="user@company.com"
              className="h-8 text-xs"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
            />
            <Input
              placeholder="Full name"
              className="h-8 text-xs"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
            />
            <Select value={memberRole} onValueChange={setMemberRole}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r.replace(/_/g, " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              disabled={!memberEmail.trim() || addMemberMutation.isPending}
              onClick={() => addMemberMutation.mutate()}
            >
              Add Member
            </Button>
          </div>

          <div className="divide-y rounded-md border">
            {members?.map((m) => (
              <div
                key={m.membership_id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div>
                  <div className="font-medium">{m.full_name || m.email}</div>
                  <div className="text-[11px] text-muted-foreground">{m.email}</div>
                </div>
                <Select
                  value={m.role}
                  onValueChange={(role) =>
                    updateRoleMutation.mutate({ id: m.membership_id, role })
                  }
                >
                  <SelectTrigger className="h-7 w-40 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
