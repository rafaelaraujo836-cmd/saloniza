"use client"

import { useEffect, useMemo, useState } from "react"
import { formatBRL } from "@/lib/format"
import { checkoutDestination } from "@/lib/checkout-intent"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { BrandLogo } from "@/components/brand-logo"
import { PrivacyLink } from "@/components/legal/privacy-link"
import { createClient } from "@/lib/supabase/client"
import { InstallSalonizaButton } from "@/components/pwa/install-saloniza"
import { getSupabaseEnv } from "@/lib/supabase/env"

function destination() {
  return checkoutDestination(new URLSearchParams(location.search).get("plano"))
}

const SAVED_LOGINS_KEY = "salon-saved-logins"

type SavedLogin = { email: string }

function readSavedLogins(): SavedLogin[] {
  try {
    const raw = localStorage.getItem(SAVED_LOGINS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    const logins = parsed.flatMap((item) => {
      if (!item || typeof item.email !== "string" || !item.email.includes("@")) return []
      return [{ email: item.email }]
    })
    const storedPassword = parsed.some((item) => item && typeof item.password === "string" && item.password)
    if (storedPassword) writeSavedLogins(logins)
    return logins
  } catch {
    return []
  }
}

function writeSavedLogins(logins: SavedLogin[]) {
  localStorage.setItem(SAVED_LOGINS_KEY, JSON.stringify(logins.slice(0, 8)))
}

export function LoginForm({ initialMode = "login", offer, requested }: { initialMode?: "login" | "signup"; offer?: {name:string;price:number}; requested?:boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<"login" | "signup" | "recover" | "mfa">(initialMode)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [mfaFactor, setMfaFactor] = useState("")
  const [mfaChallenge, setMfaChallenge] = useState("")
  const [mfaCode, setMfaCode] = useState("")
  const [recoverySent, setRecoverySent] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [remember, setRemember] = useState(true)
  const [saved, setSaved] = useState<SavedLogin[]>([])
  const [emailFocused, setEmailFocused] = useState(false)
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const [fromReferral, setFromReferral] = useState(false)

  useEffect(() => {
    const logins = readSavedLogins()
    setSaved(logins)
    if (logins[0]) setEmail(logins[0].email)
    const params = new URLSearchParams(window.location.search)
    const code = (params.get("indicacao") || "").trim().toLowerCase()
    if (/^[a-z0-9]{8}$/.test(code)) {
      localStorage.setItem("saloniza-referral", code)
      setFromReferral(true)
    } else if (/^[a-z0-9]{8}$/.test(localStorage.getItem("saloniza-referral") || "")) {
      setFromReferral(true)
    }
    if (params.get("erro") === "google") {
      toast.error("Não foi possível entrar com o Google.")
      window.history.replaceState(null, "", "/login")
    }
    if (params.get("etapa") === "mfa") {
      const supabase = createClient()
      supabase.auth.mfa.listFactors().then(async ({ data }) => {
        const factor = data?.totp?.find((item) => item.status === "verified")
        if (!factor) return
        const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id })
        if (challenge.error || !challenge.data) return
        setMfaFactor(factor.id)
        setMfaChallenge(challenge.data.id)
        setMode("mfa")
      }).catch(() => undefined)
    }
  }, [])

  const suggestions = useMemo(() => {
    const query = email.trim().toLowerCase()
    return saved.filter((item) => item.email.toLowerCase().includes(query)).slice(0, 5)
  }, [email, saved])

  function chooseSaved(login: SavedLogin) {
    setEmail(login.email)
    setEmailFocused(false)
  }

  function forgetSaved() {
    localStorage.removeItem(SAVED_LOGINS_KEY)
    setSaved([])
    setEmailFocused(false)
  }

  function onEmailChange(value: string) {
    setEmail(value)
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!getSupabaseEnv()) {
      toast.error("Preencha o .env.local com a URL e a chave do Supabase.")
      return
    }
    if (password.length < 6) {
      toast.error("A senha precisa ter pelo menos 6 caracteres.")
      return
    }
    if (mode === "signup" && !acceptedTerms) {
      toast.error("Aceite os termos e a política de privacidade para criar a conta.")
      return
    }

    const trimmedEmail = email.trim()
    setPending(true)
    try {
      const supabase = createClient()
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination())}` },
        })
        if (error) throw error
        if (!data.session) {
          toast.success("Enviamos um link de confirmação. Abra seu e-mail para concluir o cadastro.")
          setMode("login")
          return
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: trimmedEmail, password })
        if (error) throw error
      }

      if (remember && mode === "login") {
        const next = [ { email: trimmedEmail }, ...readSavedLogins().filter((item) => item.email.toLowerCase() !== trimmedEmail.toLowerCase()) ]
        writeSavedLogins(next)
      } else if (mode === "login") {
        writeSavedLogins(readSavedLogins().filter((item) => item.email.toLowerCase() !== trimmedEmail.toLowerCase()))
      }
      if (mode === "signup") {
        await supabase.rpc("record_consent", {
          p_document: "termos-e-privacidade",
          p_version: "2026-12-16",
          p_purpose: "conta do estabelecimento",
        })
      }
      const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (assurance.data?.currentLevel === "aal1" && assurance.data.nextLevel === "aal2") {
        const factors = await supabase.auth.mfa.listFactors()
        const factor = factors.data?.totp?.find((item) => item.status === "verified")
        if (!factor) throw new Error("Não foi possível pedir o segundo fator.")
        const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id })
        if (challenge.error || !challenge.data) throw challenge.error || new Error("Não foi possível pedir o segundo fator.")
        setMfaFactor(factor.id)
        setMfaChallenge(challenge.data.id)
        setMfaCode("")
        setMode("mfa")
        return
      }
      router.replace(destination())
      router.refresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      toast.error(publicAuthMessage(message))
    } finally {
      setPending(false)
    }
  }

  async function onMfa(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const supabase = createClient()
      const verified = await supabase.auth.mfa.verify({
        factorId: mfaFactor,
        challengeId: mfaChallenge,
        code: mfaCode.replace(/\s/g, ""),
      })
      if (verified.error) throw verified.error
      router.replace(destination())
      router.refresh()
    } catch {
      toast.error("Código inválido.")
    } finally {
      setPending(false)
    }
  }

  async function onGoogle() {
    if (!getSupabaseEnv()) {
      toast.error("Preencha o .env.local com a URL e a chave do Supabase.")
      return
    }
    setGooglePending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination())}` },
      })
      if (error) throw error
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível entrar com o Google."
      toast.error(message)
      setGooglePending(false)
    }
  }

  async function onRecover(event: React.FormEvent) {
    event.preventDefault()
    if (!getSupabaseEnv()) {
      toast.error("Preencha o .env.local com a URL e a chave do Supabase.")
      return
    }
    const trimmedEmail = email.trim()
    if (!trimmedEmail.includes("@")) {
      toast.error("Informe o e-mail da conta.")
      return
    }
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/redefinir-senha`,
      })
      if (error && /rate limit|too many requests/i.test(error.message)) {
        toast.error("Muitas tentativas. Espere alguns minutos e tente de novo.")
        return
      }
      setRecoverySent(true)
    } catch {
      setRecoverySent(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-border bg-card p-5 sm:p-8">
        <BrandLogo className="h-10" />
        <h1 className="text-xl font-semibold text-foreground">
          {mode === "recover" ? "Recuperar senha" : mode === "mfa" ? "Segundo fator" : mode === "login" ? "Entrar" : "Criar conta"}
        </h1>
        {offer ? <div className="mt-4 rounded-xl border border-primary/25 bg-primary/5 p-4" data-testid="selected-offer">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><strong>{offer.name}</strong><span className="font-semibold tabular-nums">{formatBRL(offer.price)}<span className="text-xs font-normal">/mês</span></span></div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Confirme a contratação depois de entrar. <Link className="underline" href="/#planos">Trocar plano</Link></p>
        </div> : requested ? <p role="status">Oferta indisponível. <Link className="underline" href="/#planos">Ver planos</Link></p> : mode === "signup" ? (
          <p className="text-sm text-muted-foreground">Experimente a Saloniza gratuitamente por 7 dias a partir do cadastro do seu primeiro estabelecimento.</p>
        ) : null}
        {fromReferral && mode === "signup" ? (
          <p className="text-sm text-muted-foreground">Você está criando a conta por um link de indicação.</p>
        ) : null}

        {mode === "mfa" ? (
          <form method="post" onSubmit={onMfa} className="space-y-4">
            <p className="text-sm text-muted-foreground">Digite o código do aplicativo para abrir o salão.</p>
            <div className="space-y-2">
              <Label htmlFor="salon-mfa">Código de 6 dígitos</Label>
              <Input id="salon-mfa" inputMode="numeric" autoComplete="one-time-code" value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} required />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>{pending ? "Aguarde..." : "Confirmar"}</Button>
          </form>
        ) : mode === "recover" ? (
          recoverySent ? (
            <p className="text-sm text-muted-foreground">
              Se esse e-mail tiver uma conta com senha, enviamos um link. A senha só muda depois que você abrir essa mensagem.
            </p>
          ) : (
            <form method="post" onSubmit={onRecover} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Enviaremos um link para o seu e-mail. Sem abrir esse link, ninguém troca a senha.
              </p>
              <div className="space-y-2">
                <Label htmlFor="recovery-email">E-mail</Label>
                <Input
                  id="recovery-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => onEmailChange(event.target.value)}
                  placeholder="voce@salao.com"
                />
              </div>
              <Button type="submit" className="w-full" disabled={pending}>{pending ? "Enviando..." : "Enviar link"}</Button>
            </form>
          )
        ) : null}

        {mode === "login" || mode === "signup" ? <Button type="button" variant="outline" className="w-full" disabled={googlePending || pending} onClick={onGoogle}>
          <GoogleMark />
          {googlePending ? "Abrindo o Google..." : "Continuar com o Google"}
        </Button> : null}
        {mode === "login" || mode === "signup" ? <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">ou</span>
          <div className="h-px flex-1 bg-border" />
        </div> : null}

        {mode === "login" || mode === "signup" ? <form method="post" onSubmit={onSubmit} className="space-y-4" autoComplete="on">
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <div className="relative">
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => onEmailChange(event.target.value)}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => window.setTimeout(() => setEmailFocused(false), 120)}
                placeholder="voce@salao.com"
              />
              {mode === "login" && emailFocused && suggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-card shadow-lg">
                  {suggestions.map((login) => (
                    <li key={login.email}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
                        onMouseDown={(event) => {
                          event.preventDefault()
                          chooseSaved(login)
                        }}
                      >
                        {login.email}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Mínimo de 6 caracteres"
            />
          </div>
          {mode === "login" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  className="size-4 accent-accent"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                Lembrar neste computador
              </label>
              {saved.length > 0 && (
                <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={forgetSaved}>
                  Esquecer
                </button>
              )}
            </div>
          )}
          {mode === "login" && (
            <button
              type="button"
              className="text-sm text-muted-foreground hover:text-foreground"
              onClick={() => {
                setRecoverySent(false)
                setMode("recover")
              }}
            >
              Esqueci a senha
            </button>
          )}
          {mode === "signup" ? (
            <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <input type="checkbox" className="mt-1 size-4 accent-accent" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} />
              <span>Li e aceito os <a href="/termos" className="underline">termos</a> e a <a href="/privacidade" className="underline">política de privacidade</a>.</span>
            </label>
          ) : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
          </Button>
        </form> : null}

        <button
          type="button"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => {
            setRecoverySent(false)
            setMode(mode === "login" ? "signup" : "login")
          }}
        >
          {mode === "login" ? "Ainda não tem conta? Criar agora" : "Já tenho conta. Entrar"}
        </button>
        <Link href="/" className="block text-center text-sm text-muted-foreground hover:text-foreground">
          Conhecer o Saloniza
        </Link>
        <InstallSalonizaButton className="w-full" />
        <Link href="/#planos" className="block text-center text-sm text-muted-foreground hover:text-foreground">Ver planos</Link>
        <Link href="/termos" className="block text-center text-sm text-muted-foreground hover:text-foreground">Termos de uso</Link>
        <PrivacyLink className="block text-center" />
      </div>
    </div>
  )
}

function publicAuthMessage(message: string) {
  if (/rate limit|too many requests/i.test(message)) return "Muitas tentativas. Espere alguns minutos e tente de novo."
  if (/leaked|pwned|weak password|known to be weak/i.test(message)) return "Escolha outra senha. Esta já apareceu em vazamentos."
  return "Não foi possível entrar. Confira os dados e tente de novo."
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
