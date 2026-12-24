import type { Metadata } from "next"
import Link from "next/link"
import { BrandLogo } from "@/components/brand-logo"

export const metadata: Metadata = {
  title: "Cookies · Saloniza",
  description: "Cookies estritamente necessários para entrar na Saloniza.",
}

export default function CookiesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Saloniza"><BrandLogo className="h-8" /></Link>
          <Link href="/privacidade" className="text-sm text-muted-foreground hover:text-foreground">Privacidade</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-sm leading-relaxed sm:px-6">
        <h1 className="text-3xl font-semibold">Cookies</h1>
        <p className="text-muted-foreground">
          A Saloniza grava apenas o que é necessário para entrar, manter a sessão do salão e lembrar o tema claro ou escuro neste navegador. Se você marcar “Lembrar neste computador”, só o e-mail fica neste navegador. A senha não é armazenada. Não usamos cookie de anúncio, Pixel ou Google Analytics.
        </p>
        <p className="text-muted-foreground">
          Por isso não há um banner pedindo consentimento de marketing. O cookie da sessão é do próprio site, não é compartilhado com outro domínio e deixa de valer quando a sessão termina ou quando os dados do site são apagados no navegador.
        </p>
        <p className="text-muted-foreground">Texto preparado para revisão jurídica. Ainda faltam a razão social, o CNPJ e o contato do encarregado.</p>
      </main>
    </div>
  )
}
