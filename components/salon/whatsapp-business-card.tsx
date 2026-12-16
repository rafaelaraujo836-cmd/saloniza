"use client"

import { useState } from "react"
import { ExternalLink } from "lucide-react"
import { toast } from "sonner"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/ui/password-input"
import { Textarea } from "@/components/ui/textarea"
import { bookingMessageTemplate, fillBookingWhatsAppMessage, metaTemplateFromMessage } from "@/lib/format"

const DEFAULT_CONFIRM = "Olá, {NOME_DO_CLIENTE}! Seu horário foi confirmado em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nData: {DATA}\nHora: {HORA}\nEndereço: {ENDERECO}"
const DEFAULT_1H = "Olá, {NOME_DO_CLIENTE}! Lembrete: seu horário em {NOME_DO_ESTABELECIMENTO} é daqui a 1 hora.\n\nServiço: {SERVICO}\nData: Hoje\nHora: {HORA}\nEndereço: {ENDERECO}"
const DEFAULT_24 = "Olá, {NOME_DO_CLIENTE}! Amanhã você tem horário em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nData: {DATA}\nHora: {HORA}\nEndereço: {ENDERECO}"
const DEFAULT_AT = "Olá, {NOME_DO_CLIENTE}! Chegou o horário do seu agendamento em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nEndereço: {ENDERECO}"

export function WhatsAppBusinessCard() {
  const { salon, access, saveWhatsAppSettings } = useSalon()
  const [enabled, setEnabled] = useState(salon.whatsapp_notify_enabled)
  const [phoneNumberId, setPhoneNumberId] = useState(salon.whatsapp_phone_number_id || "")
  const [accessToken, setAccessToken] = useState("")
  const [templateName, setTemplateName] = useState(salon.whatsapp_confirm_template || "")
  const [reminderTemplate, setReminderTemplate] = useState(salon.whatsapp_reminder_template || "")
  const [template24, setTemplate24] = useState(salon.whatsapp_reminder_24h_template || "")
  const [templateAt, setTemplateAt] = useState(salon.whatsapp_at_time_template || "")
  const [confirm, setConfirm] = useState(salon.notice_confirm || DEFAULT_CONFIRM)
  const [oneHour, setOneHour] = useState(salon.notice_reminder_1h || DEFAULT_1H)
  const [dayBefore, setDayBefore] = useState(salon.notice_reminder_24h || DEFAULT_24)
  const [atTime, setAtTime] = useState(salon.notice_at_time || DEFAULT_AT)
  const [pending, setPending] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const hasToken = Boolean(salon.whatsapp_token_configured || salon.whatsapp_access_token)
  const message = bookingMessageTemplate(salon.whatsapp_booking_message)
  const connected = Boolean(phoneNumberId.trim() && hasToken)
  const preview = fillBookingWhatsAppMessage(message, {
    nome: "Maria",
    salao: salon.name || "Salão",
    telefone: "(31) 99999-0000",
    servico: "Manicure tradicional",
    data: "23/11/2026",
    horario: "14:40",
    valor: "R$ 35,00",
    profissional: "Roberta",
  })

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!access.whatsappIntegration) {
      toast.error("A mensagem automática está no plano Business.")
      return
    }
    if (enabled && (!phoneNumberId.trim() || (!accessToken.trim() && !hasToken) || !templateName.trim())) {
      toast.error("Para ligar o envio, informe o ID do número, o token e o nome do modelo.")
      return
    }
    setPending(true)
    try {
      await saveWhatsAppSettings({
        enabled,
        phoneNumberId,
        accessToken,
        confirmTemplate: templateName,
        reminderTemplate,
        noticeConfirm: confirm,
        noticeReminder1h: oneHour,
        noticeReminder24h: dayBefore,
        noticeAtTime: atTime,
        reminder24hTemplate: template24,
        atTimeTemplate: templateAt,
      })
      setAccessToken("")
      toast.success("WhatsApp Business salvo. O aviso sai sozinho quando alguém agenda.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  async function copyModel() {
    const { metaBody } = metaTemplateFromMessage(message)
    await navigator.clipboard.writeText(metaBody)
    toast.success("Modelo copiado. Cole esse texto no Meta, no corpo do modelo.")
  }

  return (
    <form onSubmit={onSubmit} className="h-full space-y-4 rounded-xl border border-border bg-card p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">WhatsApp Business automático</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            O envio automático usa a API do WhatsApp Business deste estabelecimento. A Saloniza não atende conversas. Quem pediu para não receber mensagem continua de fora.
          </p>
          <p className="mt-2 text-sm text-foreground">{enabled && connected ? "Integração ligada." : connected ? "API salva. O envio automático está desligado." : "API ainda não configurada."}</p>
        </div>
        <a
          href="/ajuda/whatsapp"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-sm text-foreground hover:border-accent/50"
        >
          Como configurar
          <ExternalLink className="size-4" />
        </a>
      </div>
      {access.whatsappIntegration ? (
        <>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" className="size-4 accent-primary" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            Ativar confirmação e lembretes automáticos
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="wa-phone-id">ID do número</Label>
              <Input id="wa-phone-id" value={phoneNumberId} onChange={(event) => setPhoneNumberId(event.target.value)} placeholder="Phone number ID" autoComplete="off" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-template">Modelo da confirmação</Label>
              <Input id="wa-template" value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="agendamento_confirmado" autoComplete="off" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-reminder-template">Modelo do lembrete de 1 hora</Label>
              <Input id="wa-reminder-template" value={reminderTemplate} onChange={(event) => setReminderTemplate(event.target.value)} placeholder="Opcional" autoComplete="off" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-template-24">Modelo do lembrete de 24 horas</Label>
              <Input id="wa-template-24" value={template24} onChange={(event) => setTemplate24(event.target.value)} placeholder="Opcional" autoComplete="off" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="wa-template-at">Modelo do aviso na hora</Label>
              <Input id="wa-template-at" value={templateAt} onChange={(event) => setTemplateAt(event.target.value)} placeholder="Opcional" autoComplete="off" />
            </div>
            <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="wa-token">Token da API</Label>
            <PasswordInput
              id="wa-token"
              value={accessToken}
              onChange={(event) => setAccessToken(event.target.value)}
              placeholder={hasToken ? "Token já salvo. Preencha só para trocar." : "Cole o token permanente"}
              autoComplete="new-password"
            />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa-confirm">Confirmação de agendamento</Label>
            <Textarea id="wa-confirm" value={confirm} onChange={(event) => setConfirm(event.target.value)} rows={4} />
            <Label htmlFor="wa-24">Lembrete de 24 horas</Label>
            <Textarea id="wa-24" value={dayBefore} onChange={(event) => setDayBefore(event.target.value)} rows={4} />
            <Label htmlFor="wa-1h">Lembrete de 1 hora</Label>
            <Textarea id="wa-1h" value={oneHour} onChange={(event) => setOneHour(event.target.value)} rows={4} />
            <Label htmlFor="wa-at">Na hora do compromisso</Label>
            <Textarea id="wa-at" value={atTime} onChange={(event) => setAtTime(event.target.value)} rows={4} />
            <p className="text-xs text-muted-foreground">
              A mensagem do botão Chamar fica no formulário acima. Estes textos são os avisos automáticos, e só saem com a API do estabelecimento aprovada.
            </p>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="w-full rounded-lg border border-border bg-background/50 p-3 text-left hover:border-accent/50"
            >
              <span className="block text-sm font-medium text-foreground">Se mudar esta frase, envie de novo para o Meta.</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                O WhatsApp continua mandando a frase antiga até o Meta aprovar a nova. Clique aqui para ver como alterar.
              </span>
            </button>
          </div>
          <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>Como alterar a mensagem</DialogTitle>
              </DialogHeader>
              <div className="rounded-lg border border-border bg-background/50 p-3 text-sm text-foreground">
                Se a frase mudar, ela precisa ir de novo para o Meta e esperar aprovação. Enquanto o status não estiver Aprovado, a cliente recebe a frase antiga. Nome, data, horário e valor não pedem aprovação nova: eles entram sozinhos em cada agendamento.
              </div>
              <ol className="space-y-3 text-sm text-muted-foreground">
                <li>1. Escreva a nova frase na mensagem sem API, acima deste cartão. Use {"{nome}"}, {"{salao}"}, {"{servico}"}, {"{data}"}, {"{horario}"}, {"{valor}"}, {"{profissional}"} e {"{telefone}"}. Não escreva {"{{1}}"}.</li>
                <li>2. Clique em Salvar WhatsApp.</li>
                <li>3. Clique em Copiar modelo para o Meta. Esse botão troca {"{nome}"} por {"{{1}}"}, {"{salao}"} por {"{{2}}"} e segue nessa ordem.</li>
                <li>4. No Meta, abra o mesmo modelo de mensagem e cole o texto copiado no corpo. Deixe {"{{1}}"} e os seguintes como estão.</li>
                <li>5. Se o Meta pedir um exemplo, coloque um nome, uma data ou um valor de amostra. Esse exemplo serve só para a análise.</li>
                <li>6. Envie e espere o status Aprovado. O nome do modelo no salão pode continuar o mesmo.</li>
              </ol>
            </DialogContent>
          </Dialog>
          <div className="rounded-lg border border-border bg-background/50 p-3">
            <p className="mb-2 text-xs text-muted-foreground">Exemplo do que a cliente recebe</p>
            <p className="whitespace-pre-wrap text-sm text-foreground">{preview}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => void copyModel()}>Copiar modelo para o Meta</Button>
            <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar WhatsApp"}</Button>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">A mensagem automática entra no plano Business. O tutorial mostra o caminho para quem já tem o WhatsApp Business.</p>
      )}
    </form>
  )
}
