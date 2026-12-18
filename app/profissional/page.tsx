"use client"

import { FormEvent, useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { InstallSalonizaButton } from "@/components/pwa/install-saloniza"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const SLUG_KEY = "saloniza-pro-slug"

export default function ProHomePage() {
  const router = useRouter()
  const [slug, setSlug] = useState("")

  useEffect(() => {
    let saved = ""
    try { saved = window.localStorage.getItem(SLUG_KEY) || "" } catch { return }
    if (/^[a-z0-9-]{2,64}$/.test(saved)) router.replace(`/profissional/${saved}`)
    else void createClient("staff").rpc("staff_portal_home").then(({data}) => {
      if (typeof data === "string" && /^[a-z0-9-]{2,64}$/.test(data)) router.replace("/profissional/" + data)
    })
  }, [router])

  function open(event: FormEvent) {
    event.preventDefault()
    const invitation = slug.trim().match(/\/profissional\/([a-z0-9-]+)#convite=([a-f0-9]{64})$/)
    if (invitation) {
      window.location.assign("/profissional/" + invitation[1] + "#convite=" + invitation[2])
      return
    }
    const next = slug.trim().toLowerCase().match(/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)
    const value = next?.[1] || ""
    if (!/^[a-z0-9-]{2,64}$/.test(value)) return
    try { window.localStorage.setItem(SLUG_KEY, value) } catch { /* acesso sem armazenamento */ }
    router.push(`/profissional/${value}`)
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 bg-background p-6">
      <div>
        <h1 className="text-2xl font-semibold">Saloniza Pro</h1>
        <p className="mt-2 text-sm text-muted-foreground">Abra o link que o salão enviou ou cole o final dele. A entrada continua sendo a do profissional.</p>
      </div>
      <form onSubmit={open} className="space-y-3">
        <Label htmlFor="pro-link">Link ou código</Label>
        <Input id="pro-link" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="seu-link" required />
        <Button type="submit" className="w-full">Abrir meu acesso</Button>
      </form>
      <InstallSalonizaButton app="pro" className="w-full" />
    </main>
  )
}
