import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { ArrowRight, CheckCircle2, Cpu, FileSearch, GitBranch, Zap } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { isLoggedIn, useAuth } from "@/hooks/useAuth"

export const Route = createFileRoute("/login")({
  component: LoginPage,
  beforeLoad: async () => {
    if (isLoggedIn()) {
      throw redirect({ to: "/" })
    }
  },
})

const STAGES = [
  { icon: FileSearch, title: "1. Multi-Channel Ingestion", sub: "PDF, DOCX, images, webhooks · SHA-256 dedup" },
  { icon: Cpu, title: "2. Hybrid ML & Structured Extraction", sub: "Scikit-learn TF-IDF + Azure OpenAI JSON Schema" },
  { icon: GitBranch, title: "3. Deterministic DAG Rules", sub: "Decimal precision thresholds & immutable snapshots" },
  { icon: CheckCircle2, title: "4. Human-in-the-Loop Governance", sub: "Source-evidence sign-off & append-only audit trail" },
  { icon: Zap, title: "5. Authorised Execution", sub: "Power Automate, REST, Teams, Outlook & SharePoint" },
]

function LoginPage() {
  const { loginMutation } = useAuth()
  const [email, setEmail] = useState("admin@dispatch.dev")
  const [password, setPassword] = useState("DispatchAdmin123!")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await loginMutation.mutateAsync({ email, password })
    } catch {
      toast.error("Invalid email or password")
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Committed Midnight Navy Transit Panel */}
      <div className="hidden flex-col justify-between bg-[#0b1320] p-10 text-slate-100 lg:col-span-6 lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
            <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
              <path
                d="M3 3.25h4.75a4.5 4.5 0 0 1 0 9H3v-9Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <circle cx="12.5" cy="12" r="1.25" fill="currentColor" />
            </svg>
          </div>
          <div className="leading-none">
            <div className="text-sm font-semibold tracking-tight text-white">Dispatch</div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-400">ATLAS ENGINE</div>
          </div>
        </div>

        <div className="max-w-md space-y-7">
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight text-white leading-[1.18]">
              AI interprets information.
              <br />
              Deterministic rules decide.
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Enterprise multi-tenant document intelligence, dynamic extraction schemas, and durable visual workflow orchestration.
            </p>
          </div>

          {/* Transit Line Architecture Preview */}
          <div className="relative space-y-3 pl-4 before:absolute before:top-3 before:bottom-3 before:left-[15px] before:w-px before:bg-blue-500/30">
            {STAGES.map((stage) => (
              <div key={stage.title} className="relative flex items-start gap-3">
                <span className="relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-blue-400/25 bg-[#121e33] text-blue-400">
                  <stage.icon className="h-3.5 w-3.5" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-100">{stage.title}</div>
                  <div className="font-mono text-[11px] text-slate-400">{stage.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[11px] text-slate-400">
          <span>PostgreSQL RLS · Entra ID OIDC</span>
          <span>OpenTelemetry · MLflow</span>
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex items-center justify-center bg-background p-6 lg:col-span-6">
        <div className="atlas-panel w-full max-w-sm space-y-6 p-7">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight">
              Sign in to Dispatch
            </h2>
            <p className="text-xs text-muted-foreground">
              Enter your organisation credentials to open the control plane
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium">
                Work Email
              </Label>
              <Input
                id="email"
                type="email"
                required
                className="h-9"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-medium">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                required
                className="h-9"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? "Signing in..." : "Sign in"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </form>

          <div className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
            Need a new isolated organisation?{" "}
            <Link to="/signup" className="font-medium text-primary hover:underline">
              Create workspace
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
