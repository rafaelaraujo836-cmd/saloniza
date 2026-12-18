"use client"

import { CurrencyValue } from "@/components/currency-value"

import { OwnerSecurityCard } from "@/components/salon/owner-security"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { BrandLogo } from "@/components/brand-logo"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/ui/password-input"
import { createClient } from "@/lib/supabase/client"
import { InstallSalonizaButton } from "@/components/pwa/install-saloniza"
import { fillBookingWhatsAppMessage, formatAppointmentDate, formatBRL, formatShortDate, maskPhone, whatsappMessageHref } from "@/lib/format"

type Intro = { name: string; salon: string; has_email: boolean }
type BoardAppointment = {
  id: string
  service: string
  date: string
  time: string
  duration: number
  client: string
  phone: string | null
  price: number | null
  upcoming: boolean
}
type Board = {
  name: string
  salon: string
  message: string | null
  role?: string
  character_id?: string
  appointments: BoardAppointment[]
  commissions: { id: string; service: string; date: string; amount: number; settled_on?: string | null }[]
  blocked?: string | null
}

export function StaffPortal({ slug }: { slug: string }) {
  const [intro, setIntro] = useState<Intro | null | undefined>(undefined)
  const [mode, setMode] = useState<"login" | "signup" | "recover">("login")
  const [recoverySent, setRecoverySent] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const [board, setBoard] = useState<Board | null>(null)
  const invitation = useRef<string | null>(null)
  const [factor,setFactor] = useState("")
  const [denied, setDenied] = useState("")

  useEffect(() => {
    if (/^[a-z0-9-]{2,64}$/.test(slug)) {
      try { window.localStorage.setItem("saloniza-pro-slug", slug) } catch { /* o atalho da tela inicial segue o link aberto */ }
    }
  }, [slug])

  useEffect(() => {
    const code = new URLSearchParams(location.hash.slice(1)).get("convite")
    if (code && /^[a-f0-9]{64}$/.test(code)) {
      invitation.current = code
      try { sessionStorage.setItem("pro-invite-" + slug, code) } catch { /* mantém em memória */ }
      history.replaceState(null, "", location.pathname + location.search)
    }
    const supabase = createClient()
    supabase.rpc("staff_portal_intro", { p_slug: slug }).then(({ data }) => {
      setIntro(data && typeof data === "object" ? data as Intro : null)
    })
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) void openBoard()
    })
    const params = new URLSearchParams(window.location.search)
    if (params.get("erro") === "google") toast.error("Não foi possível entrar com o Google.")
  }, [slug])

  async function openBoard() {
    const supabase = createClient()
    const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (assurance.error) return void setDenied("Não foi possível verificar a sessão.")
    if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
      const factors = await supabase.auth.mfa.listFactors()
      const id = factors.data?.totp[0]?.id
      if (!id) return void setDenied("Verifique o autenticador cadastrado.")
      setFactor(id)
      return
    }
    setFactor("")
    let code = invitation.current
    try { code ??= sessionStorage.getItem("pro-invite-" + slug) } catch { /* sem armazenamento */ }
    const claimed = await supabase.rpc("accept_pro_invite", { p_slug: slug, p_code: code })
    if (claimed.error || claimed.data !== true) {
      setDenied("Abra o convite mais recente com o e-mail cadastrado pelo salão. O convite inicial vale 24 horas.")
      setBoard(null)
      return
    }
    invitation.current = null
    try { sessionStorage.removeItem("pro-invite-" + slug) } catch { /* sem armazenamento */ }
    const result = await supabase.rpc("staff_portal_board")
    if (result.error || !result.data) {
      setDenied("Não foi possível abrir a sua agenda.")
      return
    }
    setDenied("")
    setBoard(result.data as Board)
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (password.length < 6) {
      toast.error("A senha precisa ter pelo menos 6 caracteres.")
      return
    }
    setPending(true)
    setDenied("")
    try {
      const supabase = createClient()
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { portal_slug: slug },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/profissional/${slug}`)}`,
          },
        })
        if (error) throw error
        if (!data.session) {
          toast.success("Conta criada. Abra o e-mail para confirmar e depois entre por este link.")
          setMode("login")
          return
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
      await openBoard()
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      toast.error(/rate limit|too many requests/i.test(message) ? "Muitas tentativas. Espere alguns minutos e tente de novo." : message || "Não foi possível entrar.")
    } finally {
      setPending(false)
    }
  }

  async function onGoogle() {
    setGooglePending(true)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/profissional/${slug}`)}` },
    })
    if (error) {
      toast.error(error.message)
      setGooglePending(false)
    }
  }

  async function onRecover(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const supabase = createClient()
      const next = `/redefinir-senha?voltar=${encodeURIComponent(`/profissional/${slug}`)}`
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      })
      if (error) throw error
      setRecoverySent(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o e-mail agora.")
    } finally {
      setPending(false)
    }
  }

  async function signOut() {
    const supabase = createClient()
    await supabase.auth.signOut({ scope: "local" })
    try { window.localStorage.removeItem("saloniza-pro-slug") } catch { /* sem armazenamento */ }
    setBoard(null)
    setDenied("")
  }

  if (factor) return <Shell><form className="space-y-4" onSubmit={async e=>{
    e.preventDefault()
    const code = String(new FormData(e.currentTarget).get("code") || "")
    setPending(true)
    try {
      const {error} = await createClient().auth.mfa.challengeAndVerify({factorId:factor,code})
      if (error) toast.error("Código inválido.")
      else await openBoard()
    } finally { setPending(false) }
  }}><label>Código do autenticador<Input name="code" autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}" /></label>
    <Button disabled={pending}>Confirmar</Button><Button type="button" variant="ghost" onClick={()=>{setFactor("");void signOut()}}>Sair</Button></form></Shell>
  if (intro === undefined) {
    return <Shell><p className="text-sm text-muted-foreground">Abrindo o acesso...</p></Shell>
  }
  if (!intro) {
    return (
      <Shell>
        <p className="text-sm text-muted-foreground">Esse link de funcionário não existe.</p>
        <InstallSalonizaButton app="pro" className="w-full" />
      </Shell>
    )
  }
  if (!intro.has_email) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold">{intro.name}</h1>
        <p className="text-sm text-muted-foreground">O salão ainda precisa salvar o e-mail desta pessoa para ela conseguir entrar.</p>
        <InstallSalonizaButton app="pro" className="w-full" />
      </Shell>
    )
  }
  if (board?.blocked === "subscription") {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b border-border px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">{board.salon}</p>
              <h1 className="text-lg font-semibold">{board.name}</h1>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>Sair</Button>
          </div>
        </header>
        <main className="mx-auto max-w-3xl p-4 sm:p-6">
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-base font-semibold">A assinatura do salão precisa ser regularizada</h2>
            <p className="mt-2 text-sm text-muted-foreground">A agenda fica disponível de novo quando o estabelecimento concluir a assinatura. Quem administra a conta faz isso em Assinatura.</p>
          </section>
        </main>
      </div>
    )
  }
  if (board) {
    const total = board.commissions.reduce((sum, item) => sum + Number(item.amount || 0), 0)
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b border-border px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">{board.salon}</p>
              <h1 className="text-lg font-semibold">{board.name}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <InstallSalonizaButton app="pro" />
              <Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>Sair</Button>
            </div>
          </div>
        </header>
        <main className="area-enter mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-base font-semibold">Minha agenda</h2>
            <p className="mt-1 text-sm text-muted-foreground">Confira seus próximos horários e os contatos liberados pelo estabelecimento.</p>
            <div className="mt-3 space-y-2">
              {board.appointments.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum horário nesta agenda.</p> : null}
              {board.appointments.map((item) => {
                const href = clientWhatsAppHref(board, item)
                return (
                  <div key={item.id} className="rounded-lg bg-secondary/40 px-3 py-2">
                    <p className="text-sm font-medium">{item.client} · {item.service}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatShortDate(String(item.date).slice(0, 10))} às {String(item.time).slice(0, 5)} · {item.duration || 60} min
                      {item.phone ? ` · ${maskPhone(item.phone)}` : ""}
                    </p>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex h-8 items-center gap-2 rounded-md bg-[#2f6b4a] px-3 text-xs font-medium text-white"
                      >
                        <WhatsAppIcon />
                        Chamar no WhatsApp
                      </a>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </section>
          <details><summary className="cursor-pointer text-sm">Segurança da conta</summary><OwnerSecurityCard /></details>
          {board.role === "apprentice" ? null : (
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Minhas comissões</h2>
              <span className="text-sm font-semibold"><CurrencyValue amount={total} /></span>
            </div>
            <div className="mt-3 space-y-2">
              {board.commissions.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma comissão neste período.</p> : null}
              {board.commissions.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
                  <div>
                    <p className="text-sm font-medium">{item.service}</p>
                    <p className="text-xs text-muted-foreground">{formatShortDate(String(item.date).slice(0, 10))}</p>
                  </div>
                  <span className="text-sm font-semibold">{formatBRL(Number(item.amount))} · {item.settled_on ? "Paga" : "Pendente"}</span>
                </div>
              ))}
            </div>
          </section>
          )}
          <StaffDesk />
          <PrivacyLink />
        </main>
      </div>
    )
  }

  return (
    <Shell>
      <BrandLogo className="h-10" />
      <div>
        <p className="text-sm text-primary">{intro.salon}</p>
        <h1 className="text-xl font-semibold">{mode === "recover" ? "Recuperar senha" : mode === "signup" ? "Criar senha" : "Entrar"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Agenda e comissões de {intro.name}. Use o e-mail cadastrado pelo salão.</p>
      </div>
      {denied ? (
        <div className="space-y-3">
          <p className="text-sm text-destructive">{denied}</p>
          <Button type="button" variant="outline" className="w-full" onClick={() => void signOut()}>Sair desta conta</Button>
        </div>
      ) : null}
      {mode === "recover" ? (
        recoverySent ? (
          <p className="text-sm text-muted-foreground">Se esse e-mail tiver uma conta com senha, enviamos um link. A senha só muda depois que você abrir essa mensagem.</p>
        ) : (
          <form onSubmit={onRecover} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="staff-recovery">E-mail</Label>
              <Input id="staff-recovery" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Enviando..." : "Enviar link"}</Button>
          </form>
        )
      ) : (
        <>
          <Button type="button" variant="outline" className="w-full" disabled={googlePending || pending} onClick={() => void onGoogle()}>
            <GoogleMark />
            {googlePending ? "Abrindo o Google..." : "Continuar com o Google"}
          </Button>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="staff-email">E-mail</Label>
              <Input id="staff-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-password">Senha</Label>
              <PasswordInput id="staff-password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" />
            </div>
            {mode === "login" ? (
              <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => setMode("recover")}>Esqueci a senha</button>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Aguarde..." : mode === "signup" ? "Criar senha" : "Entrar"}</Button>
          </form>
        </>
      )}
      <button
        type="button"
        className="text-sm text-muted-foreground hover:text-foreground"
        onClick={() => {
          setRecoverySent(false)
          setMode(mode === "login" ? "signup" : "login")
        }}
      >
        {mode === "login" ? "Primeiro acesso? Criar senha" : "Já tenho senha. Entrar"}
      </button>
      <InstallSalonizaButton app="pro" className="w-full" />
      <PrivacyLink className="block text-center" />
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-5 sm:p-8">{children}</div>
    </div>
  )
}

function clientWhatsAppHref(board: Board, item: BoardAppointment) {
  if (!item.upcoming || !item.phone) return null
  const when = formatAppointmentDate(String(item.date).slice(0, 10))
  const time = String(item.time).slice(0, 5)
  return whatsappMessageHref(
    item.phone,
    fillBookingWhatsAppMessage(board.message, {
      nome: item.client,
      salao: board.salon || "Salão",
      telefone: maskPhone(item.phone),
      servico: item.service,
      data: when,
      horario: time,
      valor: item.price == null ? "A combinar" : formatBRL(Number(item.price)),
      profissional: board.name,
    }),
  )
}

function StaffDesk() {
  const [note, setNote] = useState("")

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Presença</h2>
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            const supabase = createClient()
            const { data, error } = await supabase.rpc("staff_check_in")
            if (error || !data) toast.error("Não foi possível marcar a presença.")
            else setNote("Presença de hoje registrada.")
          }}
        >
          Marcar presença
        </Button>
      </div>
      {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
    </section>
  )
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true" fill="currentColor">
      <path d="M20.5 3.5A11 11 0 0 0 2.1 16.8L1 23l6.4-1.1A11 11 0 0 0 20.5 3.5Zm-8.5 17a9.1 9.1 0 0 1-4.6-1.3l-.3-.2-3.8.6.6-3.7-.2-.3A9.1 9.1 0 1 1 12 20.5Zm5-6.8c-.3-.1-1.6-.8-1.8-.9s-.4-.1-.6.1-.7.9-.8 1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.2-.3a.5.5 0 0 0 0-.5l-.9-2.1c-.2-.6-.5-.5-.6-.5h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 12 12 0 0 0 4.5 4 4.2 4.2 0 0 0 3 .7 2.5 2.5 0 0 0 1.7-1.2 2 2 0 0 0 .1-1.2c-.1-.1-.3-.2-.6-.3Z" />
    </svg>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.29V6.62H1.26a12 12 0 0 0 0 10.76l4.01-3.09Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.14 15.24 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.09C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  )
}
