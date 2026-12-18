import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { dispatchApi, type SchemaFieldDef } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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

  // Visual Schema Builder state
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
        <h1 className="text-xl font-semibold tracking-tight">
          Document Types &amp; Extraction Schemas
        </h1>
        <p className="text-xs text-muted-foreground">
          Define custom document categories, hybrid classification strategies, and versioned JSON Schemas
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Document Types List & Creator */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Create Document Type</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Input
                placeholder="e.g. Purchase Order"
                className="h-8 text-xs"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Input
                placeholder="Description"
                className="h-8 text-xs"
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
                size="sm"
                className="w-full"
                disabled={!newName.trim() || createTypeMutation.isPending}
                onClick={() => createTypeMutation.mutate()}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Document Type
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                Configured Categories ({docTypes?.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {docTypes?.map((dt) => (
                <button
                  key={dt.id}
                  type="button"
                  onClick={() => setSelectedTypeId(dt.id)}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    activeType?.id === dt.id
                      ? "border-primary bg-primary/5"
                      : "hover:bg-muted/50"
                  }`}
                >
                  <div>
                    <div className="font-medium">{dt.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {dt.slug}
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {dt.classification_strategy}
                  </Badge>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right: Visual Extraction Schema Builder */}
        <div className="space-y-4 lg:col-span-8">
          {activeType ? (
            <>
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-sm font-medium">
                        Visual Schema Builder — {activeType.name}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {activeType.description || "Configure structured extraction fields"}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {activeType.classification_strategy}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">New Schema Version Name</Label>
                    <Input
                      className="h-8 text-xs"
                      value={schemaName}
                      onChange={(e) => setSchemaName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    {fields.map((field, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-2 rounded-md border p-2"
                      >
                        <Input
                          className="col-span-4 h-7 font-mono text-xs"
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
                                <SelectItem key={t} value={t}>
                                  {t}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-3 flex items-center gap-1.5 text-xs">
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
                        <div className="col-span-2 flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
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
                      size="sm"
                      onClick={() =>
                        setFields((prev) => [
                          ...prev,
                          { name: `field_${prev.length + 1}`, type: "string", required: false },
                        ])
                      }
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Add Field
                    </Button>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={createSchemaMutation.isPending}
                        onClick={() => createSchemaMutation.mutate(false)}
                      >
                        Save Draft
                      </Button>
                      <Button
                        size="sm"
                        disabled={createSchemaMutation.isPending}
                        onClick={() => createSchemaMutation.mutate(true)}
                      >
                        Save &amp; Publish Version
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Published / Historical Schema Versions */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">
                    Schema Versions ({schemas?.length ?? 0})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {schemas?.map((sc) => (
                    <div key={sc.id} className="rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="font-medium">
                          {sc.name}{" "}
                          <span className="font-mono text-muted-foreground">
                            v{sc.version}
                          </span>
                        </div>
                        <Badge
                          variant={sc.status === "published" ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {sc.status}
                        </Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {sc.fields_definition.map((f) => (
                          <Badge key={f.name} variant="outline" className="font-mono text-[10px]">
                            {f.name}: {f.type}
                            {f.required ? "*" : ""}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Select or create a document type to build extraction schemas.
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
