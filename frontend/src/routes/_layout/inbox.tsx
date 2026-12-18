import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { FileText, Plus, RefreshCw, Search, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { StatusPill } from "@/components/Common/StatusPill"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export const Route = createFileRoute("/_layout/inbox")({
  component: InboxPage,
})

export { StatusPill as StatusBadge }

const SAMPLE_INVOICE = `INVOICE
Invoice Number: INV-2027-001
Supplier Name: Example Industries GmbH
Invoice Date: 2026-12-10
Due Date: 2027-01-10
Total Amount: 2450.00
Currency: EUR
Line Items: Industrial Sensor Array, Calibration Pack`

const STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "processed", label: "Processed" },
  { value: "needs_review", label: "Needs Review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "failed", label: "Failed" },
]

function InboxPage() {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [textOpen, setTextOpen] = useState(false)
  const [textTitle, setTextTitle] = useState("supplier-invoice-sample.txt")
  const [textContent, setTextContent] = useState(SAMPLE_INVOICE)
  const [dragOver, setDragOver] = useState(false)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["documents", search, statusFilter],
    queryFn: () =>
      dispatchApi.listDocuments({
        search: search || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
      }),
  })

  const uploadMutation = useMutation({
    mutationFn: dispatchApi.uploadDocument,
    onSuccess: (ack) => {
      toast.success(
        ack.is_duplicate
          ? "Duplicate document detected & queued for processing"
          : "Document accepted & queued for processing",
      )
      queryClient.invalidateQueries({ queryKey: ["documents"] })
      queryClient.invalidateQueries({ queryKey: ["overview-metrics"] })
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Upload failed"
      toast.error(msg)
    },
  })

  const textMutation = useMutation({
    mutationFn: dispatchApi.ingestText,
    onSuccess: () => {
      toast.success("Text document ingested and processed")
      setTextOpen(false)
      queryClient.invalidateQueries({ queryKey: ["documents"] })
      queryClient.invalidateQueries({ queryKey: ["overview-metrics"] })
    },
    onError: () => toast.error("Failed to ingest text document"),
  })

  const handleFiles = (files: FileList | null) => {
    if (!files) return
    for (const file of Array.from(files)) {
      uploadMutation.mutate(file)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Document Inbox</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Ingest files or text via upload, API, webhook, email, or Power Automate
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Dialog open={textOpen} onOpenChange={setTextOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Plus className="h-3.5 w-3.5" />
                Manual Text Input
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Ingest Manual Text</DialogTitle>
                <DialogDescription className="text-xs">
                  Submit an email body, invoice text, or support message directly into the processing pipeline.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <div className="space-y-1">
                  <Label htmlFor="doc-title" className="text-xs">
                    Document Title
                  </Label>
                  <Input
                    id="doc-title"
                    value={textTitle}
                    onChange={(e) => setTextTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="doc-content" className="text-xs">
                    Content
                  </Label>
                  <textarea
                    id="doc-content"
                    rows={8}
                    className="w-full rounded-md border border-input bg-card p-2.5 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-ring/30 focus-visible:ring-[3px]"
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  disabled={textMutation.isPending}
                  onClick={() =>
                    textMutation.mutate({ title: textTitle, content: textContent })
                  }
                >
                  {textMutation.isPending ? "Processing..." : "Submit Document"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Upload File
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.docx,.txt,.csv,.json"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      </div>

      {/* Dropzone Bar */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-5 py-3.5 transition-[border-color,background-color] duration-150 ease-[var(--ease-out)] ${
          dragOver
            ? "border-primary bg-primary/8"
            : "border-border bg-card/80 hover:border-primary/40"
        }`}
      >
        <div className="flex items-center gap-3 text-xs">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Upload className="h-4 w-4" />
          </span>
          <div>
            <div className="font-semibold text-foreground">
              Drag &amp; drop documents to start asynchronous processing
            </div>
            <div className="text-[11px] text-muted-foreground">
              PDF, PNG, JPEG, DOCX, TXT, CSV, JSON · Magic-byte validated · SHA-256 deduplicated
            </div>
          </div>
        </div>
        <span className="rounded-md border border-border bg-background px-2 py-1 font-mono text-[10px] text-muted-foreground">
          HTTP 202 · Max 25 MiB
        </span>
      </div>

      {/* Atlas Ledger Table */}
      <section className="atlas-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/50 p-0.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-[background-color,color] duration-150 ${
                  statusFilter === tab.value
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {data?.total ?? 0} total
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search filename..."
                className="w-52 pl-8"
              />
            </div>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-9 pl-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Document
              </TableHead>
              <TableHead className="h-9 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Channel
              </TableHead>
              <TableHead className="h-9 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Lang
              </TableHead>
              <TableHead className="h-9 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </TableHead>
              <TableHead className="h-9 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Rev
              </TableHead>
              <TableHead className="h-9 pr-4 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Submitted
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6} className="py-3">
                    <div className="h-4 w-full animate-pulse rounded bg-muted" />
                  </TableCell>
                </TableRow>
              ))
            ) : !data?.items.length ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center">
                  <p className="text-xs font-semibold text-foreground">
                    No documents in Inbox yet
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Upload a file or click Manual Text Input to test classification, extraction, and workflows.
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((doc) => (
                <TableRow key={doc.id} className="transition-colors hover:bg-accent/50">
                  <TableCell className="py-3 pl-4 text-xs font-medium">
                    <Link
                      to="/inbox/$documentId"
                      params={{ documentId: doc.id }}
                      className="inline-flex items-center gap-2.5 text-foreground hover:text-primary"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                        <FileText className="h-3.5 w-3.5" />
                      </span>
                      <span>{doc.filename}</span>
                      {doc.is_duplicate && (
                        <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          duplicate
                        </span>
                      )}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {doc.source_channel}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] uppercase text-muted-foreground">
                    {doc.language || "—"}
                  </TableCell>
                  <TableCell>
                    <StatusPill status={doc.status} />
                  </TableCell>
                  <TableCell className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    v{doc.current_version}
                  </TableCell>
                  <TableCell className="pr-4 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                    {new Date(doc.created_at).toLocaleString()}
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
