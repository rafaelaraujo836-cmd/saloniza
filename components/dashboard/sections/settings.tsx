"use client"

import { useState } from "react"
import { LogOut } from "lucide-react"
import { toast } from "sonner"
import { SignOutDialog } from "@/components/salon/sign-out-dialog"
import { PersonPhoto } from "@/components/salon/person-photo"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CpfInput } from "@/components/salon/cpf-input"
import { digitsOnly, maskCnpj, maskCpf, maskPhone, whatsappHref } from "@/lib/format"
import { BookingLinkCard } from "@/components/salon/booking-link-card"
import { SalonExtras } from "@/components/dashboard/sections/portal-modules"
import { InstallSalonizaCard } from "@/components/pwa/install-saloniza"
import { OwnerSecurityCard } from "@/components/salon/owner-security"
import { PrivacyTools } from "@/components/salon/privacy-tools"

export function SettingsSection() {
  const { salon, saveSalon, search, support } = useSalon()
  const [confirmExit, setConfirmExit] = useState(false)
  const query = search.trim().toLowerCase()
  const matches = (...words: string[]) => !query || words.join(" ").toLowerCase().includes(query)
  const showPhoto = matches("foto", "imagem", "logo", "salão", "capa", "perfil")
  const showName = matches("nome", "empresa", "salão")
  const showDocument = matches("documento", "cpf", "cnpj")
  const showWhatsapp = matches("whatsapp", "telefone", "conversa", "api", "automatica", "automática", "business", "modelo", "mensagem")
  const showExit = matches("sair", "plataforma")
  const showSupport = matches("suporte", "contato", "email", "e-mail", "plataforma")
  const showInstall = matches("instalar", "saloniza", "aplicativo", "app", "tela", "inicial", "android", "iphone")
  const hasMatch = showPhoto || showName || showDocument || showWhatsapp || showExit || showSupport || showInstall
  const [name, setName] = useState(salon.name)
  const [documentType, setDocumentType] = useState<"cpf" | "cnpj">(salon.document_type || "cnpj")
  const [documentValue, setDocumentValue] = useState(salon.document || "")
  const [whatsapp, setWhatsapp] = useState(salon.whatsapp || "")
  const [file, setFile] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [removeCover, setRemoveCover] = useState(false)
  const [pending, setPending] = useState(false)
  const link = whatsappHref(whatsapp)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const digits = digitsOnly(documentValue)
    if (documentValue && documentType === "cpf" && digits.length !== 11) {
      toast.error("O CPF precisa ter 11 dígitos.")
      return
    }
    if (documentValue && documentType === "cnpj" && digits.length !== 14) {
      toast.error("O CNPJ precisa ter 14 dígitos.")
      return
    }
    setPending(true)
    try {
      await saveSalon(
        {
          name,
          document_type: documentValue ? documentType : null,
          document: documentValue,
          whatsapp,
        },
        file,
        removePhoto && !file,
        coverFile,
        removeCover && !coverFile,
      )
      setFile(null)
      setRemovePhoto(false)
      setCoverFile(null)
      setRemoveCover(false)
      toast.success("Configurações salvas")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  const supportPhone = whatsappHref(support.phone)

  const showSalon = showPhoto || showName || showDocument || showWhatsapp || showExit || Boolean(query && !hasMatch)

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {showInstall || !query ? (
        <div className="lg:col-span-2">
          <InstallSalonizaCard />
        </div>
      ) : null}
      {showSupport || showSalon ? (
      <div className={`space-y-6 ${showWhatsapp ? "" : "lg:col-span-2"}`}>
      {showSupport ? (
        <section className="space-y-2 rounded-xl border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-foreground">Suporte da plataforma</h2>
          <p className="text-sm text-muted-foreground">
            {[support.owner_name, support.company_name].filter(Boolean).join(" · ") || "Contato da empresa que administra a plataforma."}
          </p>
          {support.phone ? (
            supportPhone ? (
              <a className="block text-sm text-primary" href={supportPhone} target="_blank" rel="noreferrer">{maskPhone(support.phone)}</a>
            ) : (
              <p className="text-sm text-foreground">{maskPhone(support.phone)}</p>
            )
          ) : null}
          {support.email ? <a className="block text-sm text-primary" href={`mailto:${support.email}`}>{support.email}</a> : null}
          {!support.phone && !support.email ? <p className="text-sm text-muted-foreground">O contato de suporte ainda não foi cadastrado.</p> : null}
        </section>
      ) : null}
      {showSalon ? (
      <form onSubmit={onSubmit} className="space-y-6 rounded-xl border border-border bg-card p-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">Dados do salão</h2>
          <p className="text-sm text-muted-foreground mt-1">Nome, documento, WhatsApp, foto de perfil e foto de capa.</p>
        </div>

        {query && !hasMatch ? (
          <p className="text-sm text-muted-foreground">Nenhuma configuração encontrada para “{search.trim()}”.</p>
        ) : null}

        {showPhoto ? (
        <div className={showWhatsapp ? "space-y-6" : "grid gap-6 md:grid-cols-2"}>
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Foto de perfil</p>
            <PersonPhoto
              existing={salon.logo_url}
              name={name}
              hint="Aparece no menu e no início, por cima da capa. Toque na foto para enviar e use Ajustar foto para o enquadramento."
              allowRemove
              onChange={(next) => {
                setFile(next)
                setRemovePhoto(next === null)
              }}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Foto de capa</p>
            <PersonPhoto
              existing={salon.cover_url}
              name={name}
              format="cover"
              hint="Faixa larga no início do painel, atrás da foto de perfil. Toque na faixa para enviar."
              allowRemove
              onChange={(next) => {
                setCoverFile(next)
                setRemoveCover(next === null)
              }}
            />
          </div>
        </div>
        ) : null}

        {showName || showDocument || showWhatsapp ? (
        <div className="grid gap-4 md:grid-cols-2">
        {showName ? (
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="salon-name">Nome da empresa</Label>
          <Input id="salon-name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        ) : null}

        {showDocument ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr] md:col-span-2">
          <div className="space-y-2">
            <Label htmlFor="doc-type">Documento</Label>
            <select
              id="doc-type"
              value={documentType}
              onChange={(event) => {
                const next = event.target.value as "cpf" | "cnpj"
                setDocumentType(next)
                setDocumentValue(next === "cpf" ? maskCpf(documentValue) : maskCnpj(documentValue))
              }}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="cpf">CPF</option>
              <option value="cnpj">CNPJ</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="doc-value">{documentType === "cpf" ? "CPF" : "CNPJ"}</Label>
            {documentType === "cpf" ? (
              <CpfInput id="doc-value" value={documentValue} onChange={setDocumentValue} />
            ) : (
              <Input
                id="doc-value"
                value={documentValue}
                onChange={(event) => setDocumentValue(maskCnpj(event.target.value))}
                placeholder="00.000.000/0000-00"
              />
            )}
          </div>
        </div>
        ) : null}

        {showWhatsapp ? (
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="whatsapp">WhatsApp</Label>
          <Input
            id="whatsapp"
            value={whatsapp}
            onChange={(event) => setWhatsapp(maskPhone(event.target.value))}
            placeholder="(11) 90000-0000"
          />
          {link ? (
            <a href={link} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
              Abrir conversa no WhatsApp
            </a>
          ) : null}
        </div>
        ) : null}
        </div>
        ) : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          {showExit ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmExit(true)}
          >
            <LogOut className="w-4 h-4" />
            Sair da plataforma
          </Button>
          ) : <span />}
          <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
        </div>
        <SignOutDialog open={confirmExit} onOpenChange={setConfirmExit} />
      </form>
      ) : null}
      </div>
      ) : null}
      {matches("segurança", "seguranca", "fator", "autenticador", "privacidade", "dados") || !query ? <OwnerSecurityCard /> : null}
      {matches("privacidade", "dados", "exportar", "excluir", "lgpd") || !query ? <PrivacyTools /> : null}
      {matches("vitrine", "endereço", "endereco", "mensagem", "slug", "link curto", "destaque") || !query ? <SalonExtras /> : null}
      {matches("horário", "horario", "funcionamento", "agenda", "link", "agendamento") || !query ? (
        <div className="lg:col-span-2">
          <BookingLinkCard />
        </div>
      ) : null}
    </div>
  )
}
