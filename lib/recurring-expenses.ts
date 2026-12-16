import { inRange, toISODate } from "@/lib/format"
import type { Expense, RecurringExpense } from "@/lib/types"

export type DisplayExpense = {
  id: string
  name: string
  amount: number
  spent_at: string
  kind: "once" | "monthly"
  templateId?: string
}

export function recurringOccurrenceIso(year: number, month: number, dueDay: number) {
  const lastDay = new Date(year, month + 1, 0).getDate()
  const day = Math.min(dueDay, lastDay)
  return toISODate(new Date(year, month, day))
}

export function expandRecurringInRange(templates: RecurringExpense[], start: string, end: string): DisplayExpense[] {
  const rows: DisplayExpense[] = []
  const rangeStart = new Date(`${start}T12:00:00`)
  const rangeEnd = new Date(`${end}T12:00:00`)
  let year = rangeStart.getFullYear()
  let month = rangeStart.getMonth()
  const endYear = rangeEnd.getFullYear()
  const endMonth = rangeEnd.getMonth()

  while (year < endYear || (year === endYear && month <= endMonth)) {
    for (const template of templates) {
      const spent_at = recurringOccurrenceIso(year, month, template.due_day)
      if (spent_at >= template.starts_at && inRange(spent_at, start, end)) {
        rows.push({
          id: `recurring:${template.id}:${spent_at}`,
          name: template.name,
          amount: template.amount,
          spent_at,
          kind: "monthly",
          templateId: template.id,
        })
      }
    }
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }

  return rows.sort((a, b) => b.spent_at.localeCompare(a.spent_at))
}

export function mergeExpensesForRange(
  expenses: Expense[],
  templates: RecurringExpense[],
  start: string,
  end: string,
): DisplayExpense[] {
  const once = expenses
    .filter((expense) => inRange(expense.spent_at, start, end))
    .map((expense) => ({
      id: expense.id,
      name: expense.name,
      amount: expense.amount,
      spent_at: expense.spent_at,
      kind: "once" as const,
    }))
  return [...once, ...expandRecurringInRange(templates, start, end)].sort((a, b) => b.spent_at.localeCompare(a.spent_at))
}