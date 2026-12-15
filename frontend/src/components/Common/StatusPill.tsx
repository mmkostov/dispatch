import { cn } from "@/lib/utils"

type Tone = "good" | "warn" | "live" | "bad" | "hold" | "idle"

const TONE_BY_STATUS: Record<string, Tone> = {
  processed: "good",
  approved: "good",
  completed: "good",
  published: "good",
  production: "good",
  needs_review: "warn",
  awaiting_approval: "warn",
  pending: "warn",
  retrying: "warn",
  running: "live",
  processing: "live",
  failed: "bad",
  rejected: "bad",
  awaiting_reconciliation: "hold",
}

const DOT: Record<Tone, string> = {
  good: "bg-emerald-600 dark:bg-emerald-400",
  warn: "bg-amber-500",
  live: "bg-primary animate-pulse",
  bad: "bg-red-600 dark:bg-red-400",
  hold: "bg-violet-500",
  idle: "bg-muted-foreground/50",
}

/** Status is always text + a dot, never color alone. */
export function StatusPill({
  status,
  className,
}: {
  status: string
  className?: string
}) {
  const tone = TONE_BY_STATUS[status] ?? "idle"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[0.78rem] font-medium capitalize leading-tight whitespace-nowrap text-foreground",
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
      {status.replace(/_/g, " ")}
    </span>
  )
}
