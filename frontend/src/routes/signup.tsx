import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { ArrowRight } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { isLoggedIn, useAuth } from "@/hooks/useAuth"

export const Route = createFileRoute("/signup")({
  component: SignupPage,
  beforeLoad: async () => {
    if (isLoggedIn()) {
      throw redirect({ to: "/" })
    }
  },
})

function SignupPage() {
  const { registerMutation } = useAuth()
  const [fullName, setFullName] = useState("")
  const [orgName, setOrgName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await registerMutation.mutateAsync({
        email,
        password,
        full_name: fullName,
        organisation_name: orgName,
      })
      toast.success("Organisation created")
    } catch {
      toast.error("Registration failed — email may already exist")
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm space-y-6 rounded-lg border border-border bg-card p-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">
            Create Dispatch Workspace
          </h1>
          <p className="text-xs text-muted-foreground">
            Provision an isolated multi-tenant organisation with Administrator access
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <Label htmlFor="fullName" className="text-xs">
              Full Name
            </Label>
            <Input
              id="fullName"
              required
              className="h-9"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="orgName" className="text-xs">
              Organisation Name
            </Label>
            <Input
              id="orgName"
              required
              className="h-9"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Acme Logistics GmbH"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="email" className="text-xs">
              Work Email
            </Label>
            <Input
              id="email"
              type="email"
              required
              className="h-9"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password" className="text-xs">
              Password (min 8 characters)
            </Label>
            <Input
              id="password"
              type="password"
              minLength={8}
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
            disabled={registerMutation.isPending}
          >
            {registerMutation.isPending ? "Provisioning..." : "Create Organisation"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </form>

        <div className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
