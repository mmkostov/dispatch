import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { FileText, Plus, RefreshCw, Search, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { dispatchApi } from "@/api/dispatch"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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

const SAMPLE_INVOICE = `INVOICE
Invoice Number: INV-2027-001
Supplier Name: Example Industries GmbH
Invoice Date: 2026-12-10
Due Date: 2027-01-10
Total Amount: 2450.00
Currency: EUR
Line Items: Industrial Sensor Array, Calibration Pack`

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Document Inbox</h1>
          <p className="text-xs text-muted-foreground">
            Ingest files or text via upload, API, webhook, email, or Power Automate
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
          <Dialog open={textOpen} onOpenChange={setTextOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="mr-1.5 h-3.5 w-3.5" />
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
                  <Label htmlFor="doc-title">Document Title</Label>
                  <Input
                    id="doc-title"
                    value={textTitle}
                    onChange={(e) => setTextTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="doc-content">Content</Label>
                  <textarea
                    id="doc-content"
                    rows={8}
                    className="w-full rounded-md border bg-background p-2.5 font-mono text-xs"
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
          <Button size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-1.5 h-3.5 w-3.5" />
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

      {/* Drag and drop zone */}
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
        className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-border bg-card/60 hover:border-muted-foreground/40"
        }`}
      >
        <Upload className="mb-2 h-5 w-5 text-muted-foreground" />
        <p className="text-xs font-medium">
          Drag and drop PDF, PNG, JPEG, DOCX, TXT, CSV, or JSON files here
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Validated for MIME/signature, scanned for malicious content, SHA-256 deduplicated, and processed asynchronously
        </p>
      </div>

      {/* Filters + Table */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <CardTitle className="text-sm font-medium">
            Submitted Documents ({data?.total ?? 0})
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search filename..."
                className="h-8 w-52 pl-8 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="queued">Queued</SelectItem>
                <SelectItem value="processing">Processing</SelectItem>
                <SelectItem value="processed">Processed</SelectItem>
                <SelectItem value="needs_review">Needs Review</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Document</TableHead>
                <TableHead className="text-xs">Channel</TableHead>
                <TableHead className="text-xs">Language</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs">Version</TableHead>
                <TableHead className="text-xs">Submitted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    Loading documents...
                  </TableCell>
                </TableRow>
              ) : !data?.items.length ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No documents found. Upload a file or submit manual text above.
                  </TableCell>
                </TableRow>
              ) : (
                data.items.map((doc) => (
                  <TableRow key={doc.id} className="hover:bg-muted/40">
                    <TableCell className="py-2.5 text-xs font-medium">
                      <Link
                        to="/inbox/$documentId"
                        params={{ documentId: doc.id }}
                        className="inline-flex items-center gap-2 text-primary hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{doc.filename}</span>
                        {doc.is_duplicate && (
                          <Badge variant="outline" className="text-[10px]">
                            Duplicate
                          </Badge>
                        )}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {doc.source_channel}
                    </TableCell>
                    <TableCell className="text-xs uppercase text-muted-foreground">
                      {doc.language || "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={doc.status} />
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      v{doc.current_version}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(doc.created_at).toLocaleString()}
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

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    processed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    completed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    needs_review: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    awaiting_approval: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    pending: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    failed: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    rejected: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    awaiting_reconciliation: "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
  }
  return (
    <Badge
      variant="outline"
      className={`text-[11px] font-medium capitalize ${styles[status] || ""}`}
    >
      {status.replace(/_/g, " ")}
    </Badge>
  )
}
