"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { DateInput } from "@/components/salon/date-input"
import { ListAvatar } from "@/components/salon/list-avatar"
import { PersonPhoto } from "@/components/salon/person-photo"
import { PlanLocked } from "@/components/salon/plan-locked"
import { useSalon } from "@/components/salon/salon-provider"
import { planLabel } from "@/lib/plan-access"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatBRL, toISODate } from "@/lib/format"
import { money, productProfit, productUnitsSold, wholeUnits } from "@/lib/products"
import type { Product } from "@/lib/types"

export function ProductsSection() {
  const { salon, products, productSales, search, createProduct, updateProduct, deleteProduct, sellProduct, access } = useSalon()
  const [target, setTarget] = useState<Product | "new" | null>(null)
  const [saleQty, setSaleQty] = useState<Record<string, string>>({})
  const [sellingId, setSellingId] = useState<string | null>(null)
  if (!access.products) {
    return (
      <PlanLocked
        title="Produtos e estoque bloqueados"
        detail={`O plano ${planLabel(salon.effective_plan ?? salon.subscription_plan)} não inclui produtos. Esse recurso entra no plano Profissional. Os produtos já cadastrados continuam guardados.`}
      />
    )
  }
  const query = search.trim().toLowerCase()
  const visible = products.filter((product) => {
    if (!query) return true
    return `${product.name} ${product.description}`.toLowerCase().includes(query)
  })

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={() => setTarget("new")}>
          <Plus className="w-4 h-4" />
          Novo produto
        </Button>
      </div>
      {visible.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-sm text-muted-foreground">
          {query ? `Nenhum produto encontrado para “${search.trim()}”.` : "Nenhum produto cadastrado."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((product) => {
            const profit = productProfit(productSales, product.id)
            const sold = productUnitsSold(productSales, product.id)
            const quantity = saleQty[product.id] ?? "1"
            return (
              <div
                key={product.id}
                className="bg-card border border-border rounded-xl p-4"
              >
                <button
                  type="button"
                  onClick={() => setTarget(product)}
                  className="w-full text-left hover:opacity-90"
                >
                  <div className="flex items-start gap-3">
                    <ListAvatar photo={product.photo_url} name={product.name} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium text-foreground truncate">{product.name}</p>
                        <p className="text-sm font-semibold shrink-0">{formatBRL(product.sale_price)}</p>
                      </div>
                      {product.description ? <p className="text-xs text-muted-foreground line-clamp-2">{product.description}</p> : null}
                      <p className="text-xs text-muted-foreground">
                        Estoque {product.quantity} · custo {formatBRL(product.cost_price)}
                      </p>
                      <p className="text-sm font-medium text-foreground">
                        Lucro total {formatBRL(profit)}
                        <span className="text-xs font-normal text-muted-foreground"> · {sold} vendida{sold === 1 ? "" : "s"}</span>
                      </p>
                    </div>
                  </div>
                </button>
                <div className="mt-3 flex items-end gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`sell-${product.id}`} className="text-xs text-muted-foreground">Quantidade</Label>
                    <Input
                      id={`sell-${product.id}`}
                      inputMode="numeric"
                      value={quantity}
                      onChange={(event) => setSaleQty((current) => ({ ...current, [product.id]: event.target.value }))}
                      className="h-8 w-20"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={sellingId === product.id || product.quantity < 1}
                    onClick={async () => {
                      const units = wholeUnits(quantity)
                      if (!Number.isFinite(units) || units < 1) {
                        toast.error("Informe quantas unidades foram vendidas.")
                        return
                      }
                      setSellingId(product.id)
                      try {
                        await sellProduct(product.id, { quantity: units, sold_at: toISODate(new Date()) })
                        setSaleQty((current) => ({ ...current, [product.id]: "1" }))
                        toast.success("Venda registrada")
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Não foi possível registrar a venda.")
                      } finally {
                        setSellingId(null)
                      }
                    }}
                  >
                    {sellingId === product.id ? "Salvando..." : "Vender"}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <ProductDialog
        key={target === "new" ? "new-product" : target?.id || "product-closed"}
        target={target}
        onOpenChange={(open) => !open && setTarget(null)}
        onCreate={createProduct}
        onUpdate={updateProduct}
        onDelete={deleteProduct}
        onSell={sellProduct}
      />
    </div>
  )
}

function ProductDialog({
  target,
  onOpenChange,
  onCreate,
  onUpdate,
  onDelete,
  onSell,
}: {
  target: Product | "new" | null
  onOpenChange: (open: boolean) => void
  onCreate: (input: ProductForm, photo: File | null) => Promise<void>
  onUpdate: (id: string, input: ProductForm, photo: File | null) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onSell: (id: string, input: { quantity: number; sold_at: string }) => Promise<void>
}) {
  const { productSales } = useSalon()
  const editing = target && target !== "new" ? target : null
  const [name, setName] = useState(editing?.name || "")
  const [description, setDescription] = useState(editing?.description || "")
  const [quantity, setQuantity] = useState(editing ? String(editing.quantity) : "1")
  const [cost, setCost] = useState(editing ? String(editing.cost_price) : "")
  const [price, setPrice] = useState(editing ? String(editing.sale_price) : "")
  const [countCost, setCountCost] = useState(editing?.count_cost || false)
  const [countRevenue, setCountRevenue] = useState(editing?.count_revenue || false)
  const [countProfit, setCountProfit] = useState(editing?.count_profit || false)
  const [showPublic, setShowPublic] = useState(editing?.show_public || false)
  const [enteredAt, setEnteredAt] = useState(() => toISODate(new Date()))
  const [saleQty, setSaleQty] = useState("1")
  const [soldAt, setSoldAt] = useState(() => toISODate(new Date()))
  const [file, setFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const costValue = money(cost)
  const priceValue = money(price)
  const unitProfit = Number.isFinite(costValue) && Number.isFinite(priceValue) ? priceValue - costValue : 0
  const realized = editing ? productProfit(productSales, editing.id) : 0
  const addedUnits = editing ? wholeUnits(quantity) - editing.quantity : wholeUnits(quantity)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const units = wholeUnits(quantity)
    if (!name.trim() || !quantity.trim() || !Number.isFinite(costValue) || costValue < 0 || !Number.isFinite(priceValue) || priceValue < 0 || !Number.isFinite(units)) {
      toast.error("Informe nome, quantidade inteira, custo e preço de venda.")
      return
    }
    const input = {
      name,
      description,
      quantity: units,
      cost_price: costValue,
      sale_price: priceValue,
      count_cost: countCost,
      count_revenue: countRevenue,
      count_profit: countProfit,
      show_public: showPublic,
      entered_at: enteredAt,
    }
    setPending(true)
    try {
      if (editing) await onUpdate(editing.id, input, file)
      else await onCreate(input, file)
      toast.success(editing ? "Produto atualizado" : "Produto criado")
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.")
    } finally {
      setPending(false)
    }
  }

  async function onRegisterSale() {
    if (!editing) return
    const units = wholeUnits(saleQty)
    if (!Number.isFinite(units) || units < 1) {
      toast.error("Informe quantas unidades foram vendidas.")
      return
    }
    setPending(true)
    try {
      await onSell(editing.id, { quantity: units, sold_at: soldAt })
      toast.success("Venda registrada")
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível registrar a venda.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <form className="space-y-4" onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>{editing ? editing.name : "Novo produto"}</DialogTitle>
          </DialogHeader>
          <PersonPhoto
            existing={editing?.photo_url || null}
            name={name || "Produto"}
            hint="Foto opcional. Ao escolher, ela já entra no preview; use Ajustar foto só se quiser mudar o enquadramento."
            onChange={setFile}
          />
          <div className="space-y-2">
            <Label htmlFor="product-name">Nome</Label>
            <Input id="product-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="product-description">Descrição</Label>
            <Textarea id="product-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Para que serve, marca, tamanho..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="product-quantity">Quantidade em estoque</Label>
              <Input id="product-quantity" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
            </div>
            {!editing || addedUnits > 0 ? (
              <div className="space-y-2">
                <Label htmlFor="product-entry-date">{editing ? "Data das unidades novas" : "Data da entrada"}</Label>
                <DateInput id="product-entry-date" value={enteredAt} onChange={setEnteredAt} />
              </div>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="product-cost">Custo do produto</Label>
              <Input id="product-cost" inputMode="decimal" value={cost} onChange={(event) => setCost(event.target.value)} placeholder="0,00" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-price">Preço de venda</Label>
              <Input id="product-price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0,00" required />
            </div>
          </div>
          <div className="rounded-lg border border-border px-3 py-2 text-sm">
            <p className="flex justify-between gap-3"><span className="text-muted-foreground">Lucro por unidade</span><span>{formatBRL(unitProfit)}</span></p>
            <p className="flex justify-between gap-3 mt-1"><span className="text-muted-foreground">Lucro total das vendas</span><span>{formatBRL(realized)}</span></p>
          </div>
          <fieldset className="space-y-2 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium text-foreground">No Início, se quiser</legend>
            <Option checked={countCost} onChange={setCountCost} label="Somar o custo nas saídas" detail="Entra na data em que as unidades entram no estoque." />
            <Option checked={countRevenue} onChange={setCountRevenue} label="Somar o preço de venda no faturamento" detail="Só entra depois de registrar a venda de uma ou mais unidades." />
            <Option checked={countProfit} onChange={setCountProfit} label="Somar o resultado no lucro" detail="Usa as vendas e os custos marcados acima. Se só esta opção estiver marcada, entra o preço menos o custo das unidades vendidas." />
          </fieldset>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={showPublic} onChange={(event) => setShowPublic(event.target.checked)} />
            <span>Mostrar na vitrine pública, com botão para chamar no WhatsApp. O produto só aparece depois de marcar esta opção.</span>
          </label>
          {editing ? (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-foreground">Registrar venda</p>
              <p className="text-xs text-muted-foreground">Usa o custo e o preço já salvos. Salve o produto antes se mudou esses valores. Estoque atual: {editing.quantity}.</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="sale-quantity">Unidades vendidas</Label>
                  <Input id="sale-quantity" inputMode="numeric" value={saleQty} onChange={(event) => setSaleQty(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sale-date">Data da venda</Label>
                  <DateInput id="sale-date" value={soldAt} onChange={setSoldAt} />
                </div>
              </div>
              <Button type="button" variant="outline" disabled={pending || editing.quantity < 1} onClick={onRegisterSale}>
                Registrar venda
              </Button>
            </div>
          ) : null}
          {editing && addedUnits < 0 ? (
            <p className="text-xs text-muted-foreground">Diminuir a quantidade aqui só corrige o estoque. Para contar como venda, use Registrar venda.</p>
          ) : null}
          <DialogFooter className={editing ? "sm:justify-between" : undefined}>
            {editing ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button type="button" variant="destructive" disabled={pending} onClick={async () => {
                    setPending(true)
                    try {
                      await onDelete(editing.id)
                      toast.success("Produto removido")
                      onOpenChange(false)
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Não foi possível remover.")
                    } finally {
                      setPending(false)
                    }
                  }}>
                    Confirmar exclusão
                  </Button>
                  <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirmDelete(false)}>Cancelar</Button>
                </div>
              ) : (
                <Button type="button" variant="destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="w-4 h-4" />
                  Excluir
                </Button>
              )
            ) : null}
            <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

type ProductForm = {
  name: string
  description: string
  quantity: number
  cost_price: number
  sale_price: number
  count_cost: boolean
  count_revenue: boolean
  count_profit: boolean
  show_public: boolean
  entered_at: string
}

function Option({ checked, onChange, label, detail }: { checked: boolean; onChange: (value: boolean) => void; label: string; detail: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 accent-accent" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        <span className="text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </label>
  )
}
