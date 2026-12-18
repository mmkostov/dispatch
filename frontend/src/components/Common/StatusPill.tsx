import { cn } from "@/lib/utils"

const STATUS_STYLES: Record<string, { dot: string; pill: string }> = {
  processed: {
    dot: "bg-emerald-500",
    pill: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300",
  },
  approved: {
    dot: "bg-emerald-500",
    pill: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300",
  },
  completed: {
    dot: "bg-emerald-500",
    pill: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300",
  },
  published: {
    dot: "bg-emerald-500",
    pill: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300",
  },
  production: {
    dot: "bg-emerald-500",
    pill: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300",
  },
  needs_review: {
    dot: "bg-amber-500",
    pill: "border-amber-500/25 bg-amber-500/8 text-amber-700 dark:text-amber-300",
  },
  awaiting_approval: {
    dot: "bg-amber-500",
    pill: "border-amber-500/25 bg-amber-500/8 text-amber-700 dark:text-amber-300",
  },
  pending: {
    dot: "bg-amber-500",
    pill: "border-amber-500/25 bg-amber-500/8 text-amber-700 dark:text-amber-300",
  },
  retrying: {
    dot: "bg-amber-500",
    pill: "border-amber-500/25 bg-amber-500/8 text-amber-700 dark:text-amber-300",
  },
  running: {
    dot: "bg-sky-500",
    pill: "border-sky-500/25 bg-sky-500/8 text-sky-700 dark:text-sky-300",
  },
  processing: {
    dot: "bg-sky-500",
    pill: "border-sky-500/25 bg-sky-500/8 text-sky-700 dark:text-sky-300",
  },
  failed: {
    dot: "bg-red-500",
    pill: "border-red-500/25 bg-red-500/8 text-red-700 dark:text-red-300",
  },
  rejected: {
    dot: "bg-red-500",
    pill: "border-red-500/25 bg-red-500/8 text-red-700 dark:text-red-300",
  },
  awaiting_reconciliation: {
    dot: "bg-purple-500",
    pill: "border-purple-500/25 bg-purple-500/8 text-purple-700 dark:text-purple-300",
  },
}

export function StatusPill({
  status,
  className,
}: {
  status: string
  className?: string
}) {
  const style = STATUS_STYLES[status] ?? {
    dot: "bg-muted-foreground/60",
    pill: "border-border bg-muted/50 text-muted-foreground",
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize leading-tight whitespace-nowrap",
        style.pill,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", style.dot)} />
      {status.replace(/_/g, " ")}
    </span>
  )
}
