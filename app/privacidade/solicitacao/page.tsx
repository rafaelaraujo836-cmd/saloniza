"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { BrandLogo } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

const kinds = [
  ["acesso", "Saber quais dados existem"],
  ["correcao", "Corrigir um dado"],
  ["exportacao", "Receber uma cópia"],
  ["exclusao", "Pedir exclusão"],
  ["revogacao", "Revogar uma autorização"],
] as const

export default function PrivacyRequestPage() {
  const [kind, setKind] = useState<(typeof kinds)[number][0]>("acesso")
  const [contact, setContact] = useState("")
  const [note, setNote] = useState("")
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("open_privacy_request", {
        p_kind: kind,
        p_contact: contact.trim(),
        p_note: note.trim(),
      })
      if (error) throw error
      setSent(true)
    } catch {
      toast.error("Não foi possível registrar o pedido agora.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-xl items-center justify-between px-4">
          <Link href="/" aria-label="Saloniza"><BrandLogo className="h-8" /></Link>
          <Link href="/privacidade" className="text-sm text-muted-foreground">Privacidade</Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-3xl font-semibold">Pedido sobre os seus dados</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Se o dado é de uma cliente de um salão, o salão é quem decide o cadastro. Este canal registra o pedido para a plataforma responder ou encaminhar.
        </p>
        {sent ? (
          <p className="mt-8 text-sm">Pedido registrado. A resposta sai para o e-mail informado, depois da conferência.</p>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="kind">O que você precisa</Label>
              <select id="kind" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                {kinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact">E-mail para resposta</Label>
              <Input id="contact" type="email" value={contact} onChange={(event) => setContact(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="note">Detalhe, sem senha nem documento completo</Label>
              <textarea id="note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} className="min-h-28 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" />
            </div>
            <Button type="submit" disabled={pending}>{pending ? "Enviando..." : "Enviar pedido"}</Button>
          </form>
        )}
      </main>
    </div>
  )
}
