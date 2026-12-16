"use client"

import { useEffect, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { adminCall } from "@/lib/admin"
import { formatShortDate, maskPhone, textIncludes, whatsappHref } from "@/lib/format"
import { instagramHandle, instagramHref, instagramLabel } from "@/lib/instagram"
import { TRAFFIC_OPTIONS, trafficLabel, type TrafficId } from "@/lib/traffic"
type LeadKind = "business" | "influencer"

type Lead = {
  id: string
  kind: LeadKind
  name: string
  company: string
  niche: string
  phone: string
  call_on: string | null
  call_time: string | null
  instagram: string
  followers: number | null
  traffic: TrafficId
}

function formatFollowers(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value)
}

export function AdminLeadsPage({ token, onExpired, query }: { token: string; onExpired: () => void; query: string }) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [leadKind, setLeadKind] = useState<LeadKind>("business")
  const [leadName, setLeadName] = useState("")
  const [company, setCompany] = useState("")
  const [niche, setNiche] = useState("")
  const [phone, setPhone] = useState("")
  const [callOn, setCallOn] = useState("")
  const [callTime, setCallTime] = useState("")
  const [instagram, setInstagram] = useState("")
  const [followers, setFollowers] = useState("")
  const [traffic, setTraffic] = useState<TrafficId>("none")
  const [pending, setPending] = useState(false)
  const [readingProfile, setReadingProfile] = useState(false)

  function fail(error: unknown, fallback: string) {
    const message = error instanceof Error ? error.message : ""
    if (message.toLowerCase().includes("sessão")) onExpired()
    else toast.error(message || fallback)
  }

  async function readFollowers(value: string) {
    const handle = instagramHandle(value)
    if (!handle) return
    setReadingProfile(true)
    try {
      const response = await fetch("/api/admin/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, handle }),
      })
      const body = (await response.json()) as { followers?: number; error?: string }
      if (!response.ok || typeof body.followers !== "number") {
        toast.error(body.error || "Não consegui ler os seguidores. Você pode digitar o número.")
        return
      }
      setFollowers(String(body.followers))
    } catch {
      toast.error("Não consegui ler os seguidores. Você pode digitar o número.")
    } finally {
      setReadingProfile(false)
    }
  }

  async function load() {
    try {
      const rows = await adminCall<Lead[]>("admin_platform_leads", { p_token: token })
      setLeads(Array.isArray(rows) ? rows : [])
    } catch (error) {
      fail(error, "Não foi possível carregar os leads.")
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function onLead(event: React.FormEvent) {
    event.preventDefault()
    if (!leadName.trim()) {
      toast.error("Informe o nome.")
      return
    }
    const followerCount = followers.trim() ? Number(followers.replace(/\./g, "")) : null
    if (followerCount != null && (!Number.isInteger(followerCount) || followerCount < 0)) {
      toast.error("Informe o número de seguidores.")
      return
    }
    setPending(true)
    try {
      await adminCall("admin_platform_lead_add", {
        p_token: token,
        p_kind: leadKind,
        p_name: leadName.trim(),
        p_company: leadKind === "business" ? company.trim() : "",
        p_niche: niche.trim(),
        p_phone: phone.trim(),
        p_call_on: leadKind === "business" && callOn ? callOn : null,
        p_call_time: leadKind === "business" ? callTime : "",
        p_instagram: leadKind === "influencer" ? instagram.trim() : "",
        p_followers: leadKind === "influencer" ? followerCount : null,
        p_traffic: traffic,
      })
      toast.success("Lead cadastrado.")
      setLeadName("")
      setCompany("")
      setNiche("")
      setPhone("")
      setCallOn("")
      setCallTime("")
      setInstagram("")
      setFollowers("")
      setTraffic("none")
      await load()
    } catch (error) {
      fail(error, "Não foi possível cadastrar o lead.")
    } finally {
      setPending(false)
    }
  }

  async function removeLead(id: string) {
    try {
      await adminCall("admin_platform_lead_delete", { p_token: token, p_id: id })
      await load()
    } catch (error) {
      fail(error, "Não foi possível remover o lead.")
    }
  }

  const visibleLeads = leads.filter((lead) => textIncludes(
    query,
    lead.name,
    lead.company,
    lead.niche,
    lead.phone,
    lead.instagram,
    lead.kind === "business" ? "empresário" : "influenciador",
    trafficLabel(lead.traffic),
  ))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Empresários que ainda não estão na plataforma, para ligar e tentar fechar uma assinatura, e influenciadores. A rede de tráfego marca por onde você chegou até eles.
        </p>
      </div>
      <form onSubmit={onLead} className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap gap-2">
          <TypeButton active={leadKind === "business"} onClick={() => setLeadKind("business")}>Empresário</TypeButton>
          <TypeButton active={leadKind === "influencer"} onClick={() => setLeadKind("influencer")}>Influenciador</TypeButton>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="lead-name">Nome</Label>
            <Input id="lead-name" value={leadName} onChange={(event) => setLeadName(event.target.value)} />
          </div>
          {leadKind === "business" ? (
            <div className="space-y-2">
              <Label htmlFor="lead-company">Empresa</Label>
              <Input id="lead-company" value={company} onChange={(event) => setCompany(event.target.value)} />
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="lead-instagram">@ do Instagram</Label>
              <Input
                id="lead-instagram"
                value={instagram}
                onChange={(event) => {
                  setInstagram(event.target.value)
                  setFollowers("")
                }}
                onBlur={(event) => void readFollowers(event.target.value)}
                placeholder="@usuario"
              />
              {instagramHref(instagram) ? (
                <a href={instagramHref(instagram) || undefined} target="_blank" rel="noreferrer" className="text-sm text-primary underline">
                  Abrir {instagramLabel(instagram)}
                </a>
              ) : null}
            </div>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="lead-niche">Nicho</Label>
            <Input id="lead-niche" value={niche} onChange={(event) => setNiche(event.target.value)} placeholder="Salão, barbearia, estética..." />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lead-phone">WhatsApp</Label>
            <Input id="lead-phone" inputMode="tel" value={phone} onChange={(event) => setPhone(maskPhone(event.target.value))} placeholder="(00) 00000-0000" />
          </div>
        </div>
        {leadKind === "business" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="lead-call-date">Data da ligação</Label>
              <DateInput id="lead-call-date" value={callOn} onChange={setCallOn} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lead-call-time">Horário</Label>
              <input id="lead-call-time" type="time" value={callTime} onChange={(event) => setCallTime(event.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="lead-followers">Número de seguidores</Label>
            <Input id="lead-followers" inputMode="numeric" value={followers} onChange={(event) => setFollowers(event.target.value.replace(/\D/g, ""))} placeholder={readingProfile ? "Lendo o perfil..." : "Lido automaticamente"} />
            <p className="text-xs text-muted-foreground">{readingProfile ? "Lendo os seguidores do Instagram..." : "Preenchido ao sair do campo do @. Dá para corrigir se o perfil não abrir."}</p>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="lead-traffic">Rede de tráfego</Label>
          <select id="lead-traffic" value={traffic} onChange={(event) => setTraffic(event.target.value as TrafficId)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
            {TRAFFIC_OPTIONS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Cadastrar lead"}</Button>
      </form>
      <div className="grid gap-3">
        {visibleLeads.length === 0 ? <p className="text-sm text-muted-foreground">{query.trim() ? "Nenhum lead encontrado." : "Nenhum lead cadastrado."}</p> : null}
        {visibleLeads.map((lead) => {
          const href = whatsappHref(lead.phone)
          return (
            <article key={lead.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{lead.name}</p>
                  <p className="text-xs text-muted-foreground">{lead.kind === "business" ? "Empresário" : "Influenciador"} · {trafficLabel(lead.traffic)}</p>
                </div>
                <button type="button" className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${lead.name}`} onClick={() => void removeLead(lead.id)}>
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="mt-3 space-y-1 text-sm text-muted-foreground">
                {lead.kind === "business" && lead.company ? <p>Empresa: {lead.company}</p> : null}
                {lead.kind === "influencer" && instagramHref(lead.instagram) ? (
                  <a href={instagramHref(lead.instagram) || undefined} target="_blank" rel="noreferrer" className="text-primary underline">
                    {instagramLabel(lead.instagram)}
                  </a>
                ) : null}
                {lead.niche ? <p>Nicho: {lead.niche}</p> : null}
                {lead.phone ? <p>WhatsApp: {maskPhone(lead.phone)}</p> : null}
                {lead.kind === "business" ? (
                  <p>
                    Ligação: {lead.call_on ? formatShortDate(String(lead.call_on).slice(0, 10)) : "sem data"}
                    {lead.call_time ? ` · ${String(lead.call_time).slice(0, 5)}` : ""}
                  </p>
                ) : null}
                {lead.kind === "influencer" && lead.followers != null ? <p>{formatFollowers(Number(lead.followers))} seguidores</p> : null}
              </div>
              {href ? (
                <a href={href} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-8 items-center gap-2 rounded-md bg-[#2f6b4a] px-2.5 text-xs font-medium text-white">
                  <WhatsAppIcon className="size-4" />
                  Chamar no WhatsApp
                </a>
              ) : null}
            </article>
          )
        })}
      </div>
    </div>
  )
}

function TypeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground"}`}
    >
      {children}
    </button>
  )
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className || "size-5"} aria-hidden="true" fill="currentColor">
      <path d="M20.5 3.5A11 11 0 0 0 2.1 16.8L1 23l6.4-1.1A11 11 0 0 0 20.5 3.5zM12 20.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3.8.7.7-3.7-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.7.9-.3.2-.5.1a6.7 6.7 0 0 1-2-1.2 7.4 7.4 0 0 1-1.4-1.7c-.1-.2 0-.4.1-.5l.4-.4.2-.3a.5.5 0 0 0 0-.5c0-.1-.5-1.3-.7-1.7s-.4-.4-.5-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c.6.2 1.1.4 1.5.5a3.6 3.6 0 0 0 1.6.1 2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.1-.4-.2z" />
    </svg>
  )
}
