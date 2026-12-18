import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Building2, UserPlus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Button } from "@/components/ui/button"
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
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-xs text-muted-foreground">
          Multi-tenant organisation management, RBAC access control, retention policies, and runtime posture
        </p>
      </div>

      <div className="atlas-panel grid divide-y divide-border overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Create Organisation */}
        <div className="space-y-3 p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            Create Isolated Organisation
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Organisation Name</Label>
            <Input
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g. Nordic Operations GmbH"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Document Retention Policy (Days)</Label>
            <Input
              type="number"
              className="font-mono"
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
            />
          </div>
          <Button
            disabled={!newOrgName.trim() || createOrgMutation.isPending}
            onClick={() => createOrgMutation.mutate()}
          >
            Create Organisation
          </Button>
        </div>

        {/* Runtime & Identity Posture */}
        <div className="p-4 text-xs">
          <div className="mb-2 font-semibold">Runtime &amp; Identity Posture</div>
          <div className="divide-y divide-border">
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Signed in as</span>
              <span className="font-mono">{user?.email}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Provider Mode</span>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] uppercase">
                {user?.provider_mode}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Microsoft Entra ID OIDC</span>
              <span>{user?.entra_enabled ? "Configured" : "Not configured (Local dev auth)"}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Accessible Organisations</span>
              <span className="font-mono tabular-nums">{user?.memberships.length ?? 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* RBAC Members */}
      <section className="atlas-panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-semibold">
          <UserPlus className="h-3.5 w-3.5 text-primary" />
          Organisation Members &amp; RBAC
        </div>
        <div className="grid gap-2 border-b border-border p-4 sm:grid-cols-4">
          <Input
            placeholder="user@company.com"
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
          />
          <Input
            placeholder="Full name"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
          />
          <Select value={memberRole} onValueChange={setMemberRole}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r} className="text-xs">
                  {r.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={!memberEmail.trim() || addMemberMutation.isPending}
            onClick={() => addMemberMutation.mutate()}
          >
            Add Member
          </Button>
        </div>

        <div className="divide-y divide-border text-xs">
          {members?.map((m) => (
            <div
              key={m.membership_id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
            >
              <div>
                <div className="font-medium">{m.full_name || m.email}</div>
                <div className="font-mono text-[11px] text-muted-foreground">{m.email}</div>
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
                    <SelectItem key={r} value={r} className="text-xs">
                      {r.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
