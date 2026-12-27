import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { financePeriod } from "../lib/finance-period.ts"
import type { Product } from "../lib/types.ts"

const product = {
  id: "p1",
  owner_id: "o",
  name: "Esmalte",
  description: "",
  photo_url: null,
  quantity: 2,
  cost_price: 10,
  sale_price: 30,
  count_cost: true,
  count_revenue: true,
  count_profit: true,
  show_public: false,
  created_at: "2026-12-01",
} satisfies Product

test("o período soma o que foi recebido e o que foi lançado, sem duplicar a despesa fixa", () => {
  const period = financePeriod({
    payments: [{ amount: 100, paid_at: "2026-12-10" }, { amount: 50, paid_at: "2026-11-01" }],
    expenses: [{ id: "e1", owner_id: "o", name: "Energia", amount: 40, spent_at: "2026-12-05", created_at: "2026-12-05" }],
    recurringExpenses: [{ id: "r1", owner_id: "o", name: "Aluguel", amount: 80, due_day: 10, starts_at: "2026-01-01", created_at: "2026-01-01" }],
    incomes: [{ amount: 20, received_at: "2026-12-08" }],
    recurringIncomes: [],
    employees: [{ pay_type: "salary", salary: 300 }, { pay_type: "commission", salary: 900 }],
    commissions: [{ amount: 15, earned_at: "2026-12-10" }, { amount: 99, earned_at: "2026-11-01" }],
    products: [product],
    productSales: [{ id: "s1", owner_id: "o", product_id: "p1", quantity: 1, unit_cost: 10, unit_price: 30, sold_at: "2026-12-12", created_at: "2026-12-12" }],
    productStock: [{ id: "k1", owner_id: "o", product_id: "p1", quantity: 2, unit_cost: 10, entered_at: "2026-12-02", created_at: "2026-12-02" }],
    start: "2026-12-01",
    end: "2026-12-31",
    days: 30,
  })

  assert.equal(period.receivedServices, 100)
  assert.equal(period.receivedProducts, 30)
  assert.equal(period.otherIncome, 20)
  assert.equal(period.billing, 150)
  assert.equal(period.variableExpenses, 40)
  assert.equal(period.fixedExpenses, 80)
  assert.equal(period.salaries, 300)
  assert.equal(period.commissions, 15)
  assert.equal(period.productCost, 20)
  assert.equal(period.outgoing, 455)
  assert.equal(period.commissionsPaid, 0)
  assert.equal(period.cashBalance, 150 - 455 + 15)
  assert.equal(period.result, 100 + 20 + 30 - 20 - 40 - 80 - 300 - 15)
})

test("o painel administrativo ignora pagamento estornado nos totais", () => {
  const sql = readFileSync("supabase/migrations/20261227045000_admin_finance_exclude_reversed.sql", "utf8")
  assert.equal(sql.includes("reversed_at is null"), true)
  assert.equal(sql.includes("admin_dashboard"), true)
})
