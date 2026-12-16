"use client"

import { useState } from "react"
import { toast } from "sonner"
import { WhatsAppBusinessCard } from "@/components/salon/whatsapp-business-card"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { bookingMessageTemplate, fillBookingWhatsAppMessage } from "@/lib/format"

export function WhatsAppSection() {
  const { salon, saveBookingMessage, search } = useSalon()
  const [message, setMessage] = useState(() => bookingMessageTemplate(salon.whatsapp_booking_message))
  const [pending, setPending] = useState(false)
  const query = search.trim().toLowerCase()
  const showManual = !query || "mensagem botão chamar whatsapp sem api agenda".includes(query) || message.toLowerCase().includes(query)
  const showAuto = !query || "automático automatico api business meta modelo token".includes(query)
  const preview = fillBookingWhatsAppMessage(message, {
    nome: "Camila",
    salao: salon.name || "Salão",
    telefone: "(31) 99999-0000",
    servico: "Escova",
    data: "quarta, 30/09",
    horario: "17:15",
    valor: "R$ 95,00",
    profissional: "Júlia",
  })

  async function onSaveMessage(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      await saveBookingMessage(message)
      toast.success("Mensagem do WhatsApp salva")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">WhatsApp e Lembretes</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A mensagem de baixo abre no botão da agenda, sem API. Confirmação, lembrete de 24 horas, lembrete de 1 hora e o aviso na hora só saem sozinhos depois que o estabelecimento configura a própria API do WhatsApp Business. Não há chatbot.
        </p>
      </div>

      {showManual ? (
        <form onSubmit={onSaveMessage} className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
          <div>
            <h3 className="text-base font-semibold text-foreground">Mensagem sem API</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Esse texto não envia sozinho. Ele abre no WhatsApp quando alguém da equipe clica em Chamar no WhatsApp, na agenda ou na ficha da cliente.
              Use {"{nome}"}, {"{salao}"}, {"{data}"}, {"{horario}"}, {"{servico}"}, {"{valor}"}, {"{telefone}"} e {"{profissional}"}.
            </p>
          </div>
          <Textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={12} />
          <div className="rounded-lg border border-border bg-background/50 p-3">
            <p className="mb-2 text-xs text-muted-foreground">Exemplo de como a cliente recebe</p>
            <p className="whitespace-pre-wrap text-sm text-foreground">{preview}</p>
          </div>
          <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar mensagem"}</Button>
        </form>
      ) : null}

      {showAuto ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <h3 className="text-base font-semibold text-foreground">Como ligar o envio automático</h3>
            <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>1. A conta do WhatsApp precisa ser Business e estar na API da Meta. O plano Business do Saloniza libera essa parte.</li>
              <li>2. No Meta, crie um modelo de mensagem e espere o status Aprovado. Sem essa aprovação, a cliente não recebe o aviso sozinha.</li>
              <li>3. Copie o ID do número, o token permanente e o nome do modelo para os campos abaixo.</li>
              <li>4. A frase do modelo precisa ser a mesma desta tela. Se você mudar a frase, envie de novo para o Meta e espere a nova aprovação.</li>
              <li>5. Marque “Enviar mensagem automática ao agendar” e salve. A partir daí, cada horário marcado dispara o aviso.</li>
            </ol>
            <p className="mt-3 text-sm text-muted-foreground">
              O botão Como configurar, no cartão abaixo, abre o passo a passo com as telas da Meta. A mensagem sem API continua funcionando mesmo sem essa configuração.
            </p>
          </div>
          <WhatsAppBusinessCard />
        </div>
      ) : null}
    </div>
  )
}
