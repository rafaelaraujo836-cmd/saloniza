"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { Download, Share } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { getDeferredInstall, setDeferredInstall, subscribeInstall } from "@/components/pwa/install-store"

function standaloneNow() {
  if (typeof window === "undefined") return false
  const media = window.matchMedia("(display-mode: standalone)").matches
  const ios = "standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return media || ios
}

function deviceKind(): "ios" | "android" | "other" {
  if (typeof navigator === "undefined") return "other"
  const ua = navigator.userAgent
  const ipad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1
  if (/iPhone|iPad|iPod/.test(ua) || ipad) return "ios"
  if (/Android/i.test(ua)) return "android"
  return "other"
}

export function useInstallSaloniza() {
  const prompt = useSyncExternalStore(subscribeInstall, getDeferredInstall, () => null)
  const [installed, setInstalled] = useState(false)
  const [kind, setKind] = useState<"ios" | "android" | "other">("other")

  useEffect(() => {
    setInstalled(standaloneNow())
    setKind(deviceKind())
    const media = window.matchMedia("(display-mode: standalone)")
    const onChange = () => setInstalled(standaloneNow())
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [])

  async function install() {
    if (!prompt) return
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === "accepted") setInstalled(true)
    setDeferredInstall(null)
  }

  return { prompt, installed, kind, install }
}

function InstallSalonizaDetails() {
  const { prompt, installed, kind, install } = useInstallSaloniza()

  if (installed) {
    return (
      <p className="text-sm text-muted-foreground">
        O Saloniza já abre pela tela inicial. Agenda, clientes e financeiro continuam salvos na conta e aparecem quando o aplicativo abre com internet. O ícone entra no painel do salão, no acesso da funcionária ou no admin, conforme a sessão.
      </p>
    )
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        O mesmo aplicativo abre o painel do salão, o acesso da funcionária e o admin. Agenda, clientes e financeiro ficam salvos na conta e são carregados pela internet, com o login de cada parte.
      </p>
      {prompt ? (
        <Button type="button" onClick={() => void install()}>
          Instalar Saloniza
        </Button>
      ) : null}
      {kind === "ios" ? (
        <ol className="space-y-2 text-sm text-foreground">
          <li className="flex gap-2">
            <span className="font-semibold">1.</span>
            <span>Abra o Saloniza no Safari.</span>
          </li>
          <li className="flex gap-2">
            <span className="font-semibold">2.</span>
            <span className="inline-flex flex-wrap items-center gap-1">
              Toque em Compartilhar
              <Share className="size-4" aria-hidden />
              o quadrado com a seta para cima, na barra do Safari.
            </span>
          </li>
          <li className="flex gap-2">
            <span className="font-semibold">3.</span>
            <span>Role a lista e toque em Adicionar à Tela de Início.</span>
          </li>
          <li className="flex gap-2">
            <span className="font-semibold">4.</span>
            <span>Toque em Adicionar. O ícone Saloniza fica na tela inicial.</span>
          </li>
        </ol>
      ) : null}
      {kind === "android" && !prompt ? (
        <p className="text-sm text-muted-foreground">
          No Chrome, o botão Instalar Saloniza aparece aqui quando o navegador disponibilizar o convite. Você também pode abrir o menu do Chrome e tocar em Instalar app.
        </p>
      ) : null}
      {kind === "other" && !prompt ? (
        <p className="text-sm text-muted-foreground">
          No Chrome para Android, o botão Instalar Saloniza usa o convite do navegador assim que ele aparecer. No iPhone, o passo a passo do menu Compartilhar aparece ao abrir esta página no Safari.
        </p>
      ) : null}
    </>
  )
}

export function InstallSalonizaCard() {
  return (
    <section id="instalar-saloniza" className="space-y-3 rounded-xl border border-border bg-card p-6">
      <div className="flex items-center gap-2">
        <Download className="size-4 text-accent" />
        <h2 className="text-base font-semibold text-foreground">Instalar Saloniza</h2>
      </div>
      <InstallSalonizaDetails />
    </section>
  )
}

export function InstallSalonizaButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const { installed } = useInstallSaloniza()
  if (installed) return null

  return (
    <>
      <Button type="button" variant="outline" className={className} onClick={() => setOpen(true)}>
        <Download className="size-4" />
        Instalar Saloniza
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Instalar Saloniza</DialogTitle>
          </DialogHeader>
          <InstallSalonizaDetails />
        </DialogContent>
      </Dialog>
    </>
  )
}
