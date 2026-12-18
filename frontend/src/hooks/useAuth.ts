import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect } from "react"
import { dispatchApi, type MeResponse } from "@/api/dispatch"
import { useTenantStore } from "@/stores/appStore"

export const isLoggedIn = () => localStorage.getItem("access_token") !== null

export function useAuth() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activeTenantId = useTenantStore((s) => s.activeTenantId)
  const setActiveTenantId = useTenantStore((s) => s.setActiveTenantId)

  const { data: user, isLoading } = useQuery<MeResponse>({
    queryKey: ["currentUser"],
    queryFn: dispatchApi.me,
    enabled: isLoggedIn(),
    retry: false,
  })

  useEffect(() => {
    if (user?.memberships?.length) {
      const valid = user.memberships.some((m) => m.tenant_id === activeTenantId)
      if (!valid) {
        setActiveTenantId(user.memberships[0].tenant_id)
      }
    }
  }, [user, activeTenantId, setActiveTenantId])

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      dispatchApi.login(email, password),
    onSuccess: async (data) => {
      localStorage.setItem("access_token", data.access_token)
      await queryClient.invalidateQueries({ queryKey: ["currentUser"] })
      navigate({ to: "/" })
    },
  })

  const registerMutation = useMutation({
    mutationFn: dispatchApi.register,
    onSuccess: async (data) => {
      localStorage.setItem("access_token", data.access_token)
      await queryClient.invalidateQueries({ queryKey: ["currentUser"] })
      navigate({ to: "/" })
    },
  })

  const logout = () => {
    localStorage.removeItem("access_token")
    setActiveTenantId(null)
    queryClient.clear()
    navigate({ to: "/login" })
  }

  return {
    user,
    isLoading,
    loginMutation,
    registerMutation,
    logout,
  }
}

export default useAuth
