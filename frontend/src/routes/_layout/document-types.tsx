import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi, type SchemaFieldDef } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export const Route = createFileRoute("/_layout/document-types")({
  component: DocumentTypesPage,
})

const FIELD_TYPES: SchemaFieldDef["type"][] = [
  "string",
  "integer",
  "decimal",
  "boolean",
  "date",
  "currency",
  "enum",
  "array",
  "object",
]

function DocumentTypesPage() {
  const queryClient = useQueryClient()
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null)
  const [newName, setNewName] = useState("")
  const [newDesc, setNewDesc] = useState("")
  const [newStrategy, setNewStrategy] = useState("hybrid")

  const [schemaName, setSchemaName] = useState("Custom Extraction Schema")
  const [fields, setFields] = useState<SchemaFieldDef[]>([
    { name: "reference_id", type: "string", required: true, description: "" },
    { name: "amount", type: "decimal", required: true, description: "" },
  ])

  const { data: docTypes } = useQuery({
    queryKey: ["document-types"],
    queryFn: dispatchApi.listDocumentTypes,
  })

  const activeType =
    docTypes?.find((d) => d.id === selectedTypeId) ?? docTypes?.[0] ?? null

  const { data: schemas } = useQuery({
    queryKey: ["schemas", activeType?.id],
    queryFn: () => dispatchApi.listSchemas(activeType?.id),
    enabled: !!activeType?.id,
  })

  const createTypeMutation = useMutation({
    mutationFn: () =>
      dispatchApi.createDocumentType({
        name: newName,
        description: newDesc,
        classification_strategy: newStrategy,
      }),
    onSuccess: (created) => {
      toast.success(`Document type "${created.name}" created`)
      setNewName("")
      setNewDesc("")
      setSelectedTypeId(created.id)
      queryClient.invalidateQueries({ queryKey: ["document-types"] })
    },
    onError: () => toast.error("Failed to create document type"),
  })

  const createSchemaMutation = useMutation({
    mutationFn: (publish: boolean) =>
      dispatchApi.createSchema({
        document_type_id: activeType!.id,
        name: schemaName,
        fields_definition: fields,
        publish,
      }),
    onSuccess: (created) => {
      toast.success(`Schema v${created.version} (${created.status}) saved`)
      queryClient.invalidateQueries({ queryKey: ["schemas", activeType?.id] })
      queryClient.invalidateQueries({ queryKey: ["document-types"] })
    },
    onError: () => toast.error("Failed to save schema"),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Document Types &amp; Schemas
        </h1>
        <p className="text-xs text-muted-foreground">
          Configure document categories, hybrid classification strategies, and versioned JSON Schemas
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Categories Ledger + Quick Create */}
        <div className="space-y-4 lg:col-span-4">
          <section className="atlas-panel overflow-hidden">
            <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
              Categories ({docTypes?.length ?? 0})
            </div>
            <div className="divide-y divide-border">
              {docTypes?.map((dt) => (
                <button
                  key={dt.id}
                  type="button"
                  onClick={() => setSelectedTypeId(dt.id)}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition-colors ${
                    activeType?.id === dt.id
                      ? "bg-primary/6 text-foreground"
                      : "hover:bg-muted/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{dt.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {dt.slug}
                    </div>
                  </div>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {dt.classification_strategy}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="atlas-panel overflow-hidden">
            <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
              New Category
            </div>
            <div className="space-y-2.5 p-4">
              <Input
                placeholder="e.g. Purchase Order"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Input
                placeholder="Short description"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
              <Select value={newStrategy} onValueChange={setNewStrategy}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hybrid">Hybrid (Traditional ML + LLM)</SelectItem>
                  <SelectItem value="traditional_ml_only">Traditional ML Only</SelectItem>
                  <SelectItem value="llm_only">LLM Only</SelectItem>
                  <SelectItem value="manual">Manual Classification</SelectItem>
                </SelectContent>
              </Select>
              <Button
                className="w-full"
                disabled={!newName.trim() || createTypeMutation.isPending}
                onClick={() => createTypeMutation.mutate()}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Document Type
              </Button>
            </div>
          </section>
        </div>

        {/* Right: Visual Extraction Schema Builder */}
        <div className="space-y-4 lg:col-span-8">
          {activeType ? (
            <>
              <section className="atlas-panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold tracking-tight">
                      Schema Builder — {activeType.name}
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                      {activeType.description || "Define fields compiled to strict JSON Schema"}
                    </p>
                  </div>
                  <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                    {activeType.classification_strategy}
                  </span>
                </div>

                <div className="space-y-3 p-4">
                  <div className="space-y-1">
                    <Label className="text-xs">Schema Version Name</Label>
                    <Input
                      value={schemaName}
                      onChange={(e) => setSchemaName(e.target.value)}
                    />
                  </div>

                  <div className="divide-y divide-border rounded-md border border-border">
                    {fields.map((field, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-2 px-2.5 py-2"
                      >
                        <Input
                          className="col-span-5 h-7 font-mono"
                          placeholder="field_name"
                          value={field.name}
                          onChange={(e) =>
                            setFields((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, name: e.target.value } : f,
                              ),
                            )
                          }
                        />
                        <div className="col-span-3">
                          <Select
                            value={field.type}
                            onValueChange={(val) =>
                              setFields((prev) =>
                                prev.map((f, i) =>
                                  i === idx
                                    ? { ...f, type: val as SchemaFieldDef["type"] }
                                    : f,
                                ),
                              )
                            }
                          >
                            <SelectTrigger className="h-7 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {FIELD_TYPES.map((t) => (
                                <SelectItem key={t} value={t} className="text-xs">
                                  {t}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Checkbox
                            checked={field.required}
                            onCheckedChange={(checked) =>
                              setFields((prev) =>
                                prev.map((f, i) =>
                                  i === idx ? { ...f, required: Boolean(checked) } : f,
                                ),
                              )
                            }
                          />
                          <span>Required</span>
                        </div>
                        <div className="col-span-1 flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              setFields((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      variant="outline"
                      onClick={() =>
                        setFields((prev) => [
                          ...prev,
                          { name: `field_${prev.length + 1}`, type: "string", required: false },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Field
                    </Button>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        disabled={createSchemaMutation.isPending}
                        onClick={() => createSchemaMutation.mutate(false)}
                      >
                        Save Draft
                      </Button>
                      <Button
                        disabled={createSchemaMutation.isPending}
                        onClick={() => createSchemaMutation.mutate(true)}
                      >
                        Save &amp; Publish
                      </Button>
                    </div>
                  </div>
                </div>
              </section>

              <section className="atlas-panel overflow-hidden">
                <div className="border-b border-border px-4 py-2.5 text-xs font-semibold">
                  Published &amp; Draft Versions ({schemas?.length ?? 0})
                </div>
                <div className="divide-y divide-border">
                  {schemas?.map((sc) => (
                    <div key={sc.id} className="space-y-2 px-4 py-3 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="font-medium">
                          {sc.name}{" "}
                          <span className="font-mono text-muted-foreground">
                            v{sc.version}
                          </span>
                        </div>
                        <StatusPill status={sc.status} />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sc.fields_definition.map((f) => (
                          <span
                            key={f.name}
                            className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                          >
                            {f.name}: {f.type}
                            {f.required ? "*" : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <div className="rounded-lg border border-border bg-card p-10 text-center text-xs text-muted-foreground">
              Select or create a document type to build extraction schemas.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
