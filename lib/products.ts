import { inRange } from "@/lib/format"
import type { Product, ProductSale, ProductStockEntry } from "@/lib/types"

export function money(value: string) {
  const amount = Number(value.replace(",", "."))
  return Number.isFinite(amount) ? amount : Number.NaN
}

export function wholeUnits(value: string) {
  const quantity = Number(value)
  if (!Number.isFinite(quantity) || quantity < 0 || !Number.isInteger(quantity)) return Number.NaN
  return quantity
}

export function saleTotal(sale: ProductSale) {
  return sale.quantity * sale.unit_price
}

export function saleMargin(sale: ProductSale) {
  return sale.quantity * (sale.unit_price - sale.unit_cost)
}

export function entryTotal(entry: ProductStockEntry) {
  return entry.quantity * entry.unit_cost
}

export function productProfit(sales: ProductSale[], productId: string) {
  return sales.filter((sale) => sale.product_id === productId).reduce((total, sale) => total + saleMargin(sale), 0)
}

export function productUnitsSold(sales: ProductSale[], productId: string) {
  return sales.filter((sale) => sale.product_id === productId).reduce((total, sale) => total + sale.quantity, 0)
}

export function dashboardProductTotals(
  products: Product[],
  sales: ProductSale[],
  entries: ProductStockEntry[],
  start: string,
  end: string,
) {
  const byId = new Map(products.map((product) => [product.id, product]))
  let revenue = 0
  let cost = 0
  let profitEffect = 0

  for (const sale of sales) {
    if (!inRange(sale.sold_at, start, end)) continue
    const product = byId.get(sale.product_id)
    if (!product) continue
    const total = saleTotal(sale)
    if (product.count_revenue) revenue += total
    if (!product.count_profit) continue
    if (!product.count_revenue && !product.count_cost) profitEffect += saleMargin(sale)
    else if (product.count_revenue) profitEffect += total
  }

  for (const entry of entries) {
    if (!inRange(entry.entered_at, start, end)) continue
    const product = byId.get(entry.product_id)
    if (!product?.count_cost) continue
    const total = entryTotal(entry)
    cost += total
    if (product.count_profit) profitEffect -= total
  }

  return { revenue, cost, profitEffect }
}
