"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { BrandLogo } from "@/components/brand-logo"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/ui/password-input"
import { createClient } from "@/lib/supabase/client"

export function AdminResetPasswordForm() {
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [ready, setReady] = useState<"loading" | "ready" | "missing">("loading")
  const [pending, setPending] = useState(false)
  const [linkError, setLinkError] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setLinkError(params.get("erro") === "link")
    const supabase = createClient("recovery")
    supabase.auth.getUser().then(({ data }) => {
      setReady(data.user ? "ready" : "missing")
    })
  }, [])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (password.length < 6) {
      toast.error("A senha precisa ter pelo menos 6 caracteres.")
      return
    }
    if (password !== confirm) {
      toast.error("As senhas não coincidem.")
      return
    }
    setPending(true)
    try {
      const supabase = createClient("recovery")
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user?.email) {
        setReady("missing")
        throw new Error("Abra o link enviado para o seu e-mail antes de escolher a nova senha.")
      }
      const { error } = await supabase.rpc("admin_set_recovered_password", { p_password: password })
      if (error) throw new Error(error.message.replace(/^.*ERROR:\s*/, "").replace(/\n.*$/, ""))
      await supabase.auth.signOut({ scope: "local" })
      toast.success("Senha do administrador alterada.")
      router.replace("/admin")
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar a senha.")
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-border bg-card p-5 sm:p-8">
        <BrandLogo className="h-10" />
        <div>
          <h1 className="text-xl font-semibold text-foreground">Nova senha do administrador</h1>
          <p className="mt-2 text-sm text-muted-foreground">A senha do painel só muda para quem abriu o link enviado ao e-mail do administrador.</p>
        </div>
        {ready === "loading" ? <p className="text-sm text-muted-foreground">Conferindo o link...</p> : null}
        {ready === "missing" ? (
          <p className="text-sm text-muted-foreground">
            {linkError
              ? "Esse link expirou ou já foi usado. Peça outro em Esqueci a senha, no login do administrador."
              : "Abra o link que chegou no e-mail do administrador. Sem esse link, a senha não pode ser trocada."}
          </p>
        ) : null}
        {ready === "ready" ? (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-new-password">Nova senha</Label>
              <PasswordInput id="admin-new-password" autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-confirm-password">Confirmar senha</Label>
              <PasswordInput id="admin-confirm-password" autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Salvando..." : "Salvar nova senha"}</Button>
          </form>
        ) : null}
        <PrivacyLink className="block text-center" />
      </div>
    </div>
  )
}
