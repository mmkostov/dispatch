import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Play, Plug, Plus, ShieldCheck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export const Route = createFileRoute("/_layout/integrations")({
  component: IntegrationsPage,
})

function IntegrationsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [connectorType, setConnectorType] = useState("power_automate")
  const [endpointUrl, setEndpointUrl] = useState("")
  const [authType, setAuthType] = useState("bearer")
  const [secretValue, setSecretValue] = useState("")
  const [payloadJson, setPayloadJson] = useState(
    JSON.stringify(
      {
        event: "invoice.validated",
        execution_id: "{{execution_id}}",
        data: "{{fields}}",
      },
      null,
      2,
    ),
  )

  const { data: integrations } = useQuery({
    queryKey: ["integrations"],
    queryFn: dispatchApi.listIntegrations,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      dispatchApi.createIntegration({
        name,
        connector_type: connectorType,
        endpoint_url: endpointUrl,
        auth_type: authType,
        secret_value: secretValue || null,
        payload_template: JSON.parse(payloadJson),
      }),
    onSuccess: () => {
      toast.success("Integration registered securely")
      setOpen(false)
      setName("")
      setEndpointUrl("")
      setSecretValue("")
      queryClient.invalidateQueries({ queryKey: ["integrations"] })
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to register integration"
      toast.error(msg)
    },
  })

  const testMutation = useMutation({
    mutationFn: (id: string) =>
      dispatchApi.testIntegration(id, {
        invoice_number: "INV-TEST-001",
        supplier_name: "Test Supplier GmbH",
        total_amount: 1250.0,
        currency: "EUR",
      }),
    onSuccess: (res: { success: boolean; status_code: number | null; provider_mode: string }) => {
      if (res.success) {
        toast.success(`Connection test succeeded (HTTP ${res.status_code}, ${res.provider_mode})`)
      } else {
        toast.error(`Connection test failed (HTTP ${res.status_code ?? "timeout"})`)
      }
      queryClient.invalidateQueries({ queryKey: ["integrations"] })
    },
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
          <p className="text-xs text-muted-foreground">
            Power Automate cloud flows, REST APIs, webhooks, Teams, Outlook, and SharePoint connectors
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-3.5 w-3.5" />
              Add Integration
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Register External Integration</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2 text-xs">
              <div className="space-y-1">
                <Label className="text-xs">Connector Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Power Automate — SAP ERP Sync"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Connector Type</Label>
                  <Select value={connectorType} onValueChange={setConnectorType}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="power_automate">Microsoft Power Automate</SelectItem>
                      <SelectItem value="rest_api">Generic REST API</SelectItem>
                      <SelectItem value="webhook">Webhook</SelectItem>
                      <SelectItem value="microsoft_teams">Microsoft Teams</SelectItem>
                      <SelectItem value="microsoft_outlook">Microsoft Outlook</SelectItem>
                      <SelectItem value="sharepoint">SharePoint</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Authentication</Label>
                  <Select value={authType} onValueChange={setAuthType}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="bearer">OAuth 2.0 / Bearer Token</SelectItem>
                      <SelectItem value="api_key">API Key Header</SelectItem>
                      <SelectItem value="webhook_signature">Signed Webhook</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Endpoint URL</Label>
                <Input
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="https://prod-xx.westeurope.logic.azure.com/..."
                />
              </div>
              {authType !== "none" && (
                <div className="space-y-1">
                  <Label className="text-xs">Secret / Token (stored in Key Vault, never returned)</Label>
                  <Input
                    type="password"
                    value={secretValue}
                    onChange={(e) => setSecretValue(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Payload Template (JSON)</Label>
                <textarea
                  rows={5}
                  className="w-full rounded-md border border-input bg-card p-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-[3px]"
                  value={payloadJson}
                  onChange={(e) => setPayloadJson(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                disabled={!name.trim() || !endpointUrl.trim() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Save Integration
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <section className="atlas-panel overflow-hidden">
        <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
          Registered Connectors ({integrations?.length ?? 0})
        </div>
        <div className="divide-y divide-border">
          {integrations?.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted/35"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Plug className="h-3.5 w-3.5 text-primary" />
                  <span className="text-sm font-semibold">{item.name}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {item.connector_type}
                  </span>
                  {item.has_secret && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/8 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      Vaulted
                    </span>
                  )}
                </div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">
                  {item.http_method} {item.endpoint_url}
                </div>
              </div>

              <div className="flex items-center gap-3">
                {item.last_test_status && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    last test: {item.last_test_status}
                  </span>
                )}
                <Button
                  variant="outline"
                  disabled={testMutation.isPending}
                  onClick={() => testMutation.mutate(item.id)}
                >
                  <Play className="h-3 w-3" />
                  Test Connection
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
