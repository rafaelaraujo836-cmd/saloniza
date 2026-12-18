import { inRange, proratedSalary } from "@/lib/format"
import { dashboardProductTotals } from "@/lib/products"
import { mergeExpensesForRange } from "@/lib/recurring-expenses"
import type { Expense, Product, ProductSale, ProductStockEntry, RecurringExpense } from "@/lib/types"

export type FinancePeriodInput = {
  payments: { amount: number; paid_at: string }[]
  expenses: Expense[]
  recurringExpenses: RecurringExpense[]
  incomes: { amount: number; received_at: string }[]
  recurringIncomes: RecurringExpense[]
  employees: { pay_type: string; salary: number }[]
  commissions: { amount: number; earned_at: string; settled_on?: string | null; reversed_at?: string | null }[]
  products: Product[]
  productSales: ProductSale[]
  productStock: ProductStockEntry[]
  start: string
  end: string
  days: number
}

export type FinancePeriod = {
  receivedServices: number
  receivedProducts: number
  otherIncome: number
  billing: number
  variableExpenses: number
  fixedExpenses: number
  salaries: number
  commissionsPaid: number
  commissions: number
  productCost: number
  outgoing: number
  result: number
  cashBalance: number
}

function sum(rows: { amount: number }[]) {
  return rows.reduce((total, row) => total + row.amount, 0)
}

export function financePeriod(input: FinancePeriodInput): FinancePeriod {
  const receivedServices = sum(input.payments.filter((item) => inRange(item.paid_at, input.start, input.end)))
  const product = dashboardProductTotals(input.products, input.productSales, input.productStock, input.start, input.end)
  const expenseRows = mergeExpensesForRange(input.expenses, input.recurringExpenses, input.start, input.end)
  const incomeRows = mergeExpensesForRange(
    input.incomes.map((item) => ({ id: item.received_at, name: "", amount: item.amount, spent_at: item.received_at, created_at: item.received_at, owner_id: "" })),
    input.recurringIncomes,
    input.start,
    input.end,
  )
  const variableExpenses = sum(expenseRows.filter((item) => item.kind === "once"))
  const fixedExpenses = sum(expenseRows.filter((item) => item.kind === "monthly"))
  const otherIncome = sum(incomeRows)
  const salaries = proratedSalary(
    input.employees.reduce((total, employee) => total + (employee.pay_type === "commission" ? 0 : employee.salary), 0),
    input.days,
  )
  const commissions = sum(
    input.commissions.filter((item) => !item.reversed_at && inRange(String(item.earned_at).slice(0, 10), input.start, input.end)),
  )
  const commissionsPaid = sum(input.commissions.filter(item =>
    item.settled_on && inRange(item.settled_on, input.start, input.end)))
  const billing = receivedServices + product.revenue + otherIncome
  const outgoing = variableExpenses + fixedExpenses + salaries + commissions + product.cost
  const result = receivedServices + otherIncome + product.profitEffect - variableExpenses - fixedExpenses - salaries - commissions
  return {
    receivedServices,
    receivedProducts: product.revenue,
    otherIncome,
    billing,
    variableExpenses,
    fixedExpenses,
    salaries,
    commissions,
    commissionsPaid,
    productCost: product.cost,
    outgoing,
    result,
    cashBalance: billing - outgoing + commissions - commissionsPaid,
  }
}
