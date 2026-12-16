"use client"

import { useState } from "react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatBRL, maskPhone, toISODate } from "@/lib/format"

export function ClientPaymentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { services, recordClientPayment } = useSalon()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [serviceId, setServiceId] = useState("")
  const [customName, setCustomName] = useState("")
  const [amount, setAmount] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("Pix")
  const [paidAt, setPaidAt] = useState(() => toISODate(new Date()))
  const [pending, setPending] = useState(false)

  function reset() {
    setName("")
    setPhone("")
    setServiceId("")
    setCustomName("")
    setAmount("")
    setPaymentMethod("Pix")
    setPaidAt(toISODate(new Date()))
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const selected = services.find((service) => service.id === serviceId)
    const serviceName = selected?.name || customName.trim()
    const value = Number(amount.replace(",", "."))
    if (name.trim().length < 2) {
      toast.error("Informe o nome da cliente.")
      return
    }
    if (!serviceName || !Number.isFinite(value) || value < 0 || !paidAt) {
      toast.error("Informe serviço, valor e data.")
      return
    }
    setPending(true)
    try {
      await recordClientPayment({
        name,
        phone,
        service_id: selected?.id || null,
        service_name: serviceName,
        amount: value,
        paid_at: paidAt,
        payment_method: paymentMethod,
      })
      toast.success("Pagamento salvo. A cliente está em Clientes.")
      reset()
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o pagamento.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form className="space-y-4" onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>Novo pagamento</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Se a cliente ainda não estiver cadastrada, ela entra automaticamente na área de clientes.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="payment-client-name">Nome</Label>
              <Input id="payment-client-name" value={name} onChange={(event) => setName(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-client-phone">Telefone</Label>
              <Input id="payment-client-phone" value={phone} onChange={(event) => setPhone(maskPhone(event.target.value))} placeholder="(11) 99999-9999" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="payment-service">Serviço do salão</Label>
            <select
              id="payment-service"
              value={serviceId}
              onChange={(event) => {
                const next = event.target.value
                setServiceId(next)
                const service = services.find((item) => item.id === next)
                if (service) {
                  setAmount(String(service.price))
                  setCustomName("")
                }
              }}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">Outro nome</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} — {formatBRL(service.price)}
                </option>
              ))}
            </select>
          </div>
          {!serviceId ? (
            <div className="space-y-2">
              <Label htmlFor="payment-custom">Nome do serviço</Label>
              <Input id="payment-custom" value={customName} onChange={(event) => setCustomName(event.target.value)} placeholder="Escova extra, pacote..." />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="payment-method">Forma de pagamento</Label>
            <select
              id="payment-method"
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              {["Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Transferência"].map((method) => (
                <option key={method} value={method}>{method}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="payment-amount">Valor</Label>
              <Input id="payment-amount" value={amount} onChange={(event) => setAmount(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-date">Data</Label>
              <DateInput id="payment-date" value={paidAt} onChange={setPaidAt} />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar pagamento"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
