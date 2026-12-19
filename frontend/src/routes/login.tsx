import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { ArrowRight } from "lucide-react"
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
  ["Ingest", "PDF, DOCX, images, webhooks. Deduplicated by SHA-256."],
  ["Extract", "Scikit-learn classification plus schema-bound LLM extraction."],
  ["Decide", "Deterministic rules on Decimal precision. Immutable snapshots."],
  ["Approve", "Reviewers sign off against source evidence. Append-only audit."],
  ["Execute", "Power Automate, REST, Teams, Outlook and SharePoint."],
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
    <div className="grid min-h-screen lg:grid-cols-[1.25fr_1fr]">
      <div className="hidden flex-col justify-between px-14 py-12 lg:flex">
        <div className="display text-[1.9rem] leading-none">
          Dispatch<span className="text-primary">.</span>
        </div>

        <div className="max-w-xl">
          <h1 className="display !text-[4rem] !leading-[1.0]">
            AI reads.
            <br />
            Rules decide.
            <br />
            <em className="text-primary">People sign off.</em>
          </h1>
          <ol className="mt-12 divide-y divide-border border-y border-border">
            {STAGES.map(([name, note], i) => (
              <li key={name} className="grid grid-cols-[2rem_6rem_1fr] items-baseline gap-2 py-2.5 text-[0.85rem]">
                <span className="font-mono text-[0.7rem] text-muted-foreground">{i + 1}</span>
                <span className="font-semibold">{name}</span>
                <span className="text-muted-foreground">{note}</span>
              </li>
            ))}
          </ol>
        </div>

        <p className="text-[0.75rem] text-muted-foreground">
          Multi-tenant document intelligence with row-level isolation.
        </p>
      </div>

      <div className="flex items-center justify-center bg-sidebar px-6 py-12">
        <div className="w-full max-w-sm">
          <h2 className="display text-[2.4rem] leading-none">Sign in</h2>
          <p className="mt-2 text-[0.85rem] text-muted-foreground">
            Use your organisation credentials.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[0.78rem] font-medium">
                Work email
              </Label>
              <Input
                id="email"
                type="email"
                required
                className="h-10 bg-background"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[0.78rem] font-medium">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                required
                className="h-10 bg-background"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="h-10 w-full"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? "Signing in…" : "Sign in"}
              <ArrowRight className="size-3.5" />
            </Button>
          </form>

          <p className="mt-8 border-t border-border pt-4 text-[0.8rem] text-muted-foreground">
            New organisation?{" "}
            <Link to="/signup" className="font-medium text-foreground underline decoration-primary decoration-2">
              Create a workspace
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
