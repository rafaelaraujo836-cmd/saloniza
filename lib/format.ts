import { differenceInCalendarDays, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subDays, subMonths } from "date-fns"
import { ptBR } from "date-fns/locale"

export type PeriodKind = "day" | "week" | "month" | "custom"

export type DateRange = {
  start: string
  end: string
  prevStart: string
  prevEnd: string
  days: number
  prevDays: number
}

export function toISODate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function parseISODate(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year, (month || 1) - 1, day || 1)
}

function span(start: Date, end: Date) {
  return differenceInCalendarDays(end, start) + 1
}

export function resolveRange(kind: PeriodKind, customFrom: string, customTo: string, today = new Date()): DateRange {
  if (kind === "day") {
    const start = toISODate(today)
    const prev = toISODate(subDays(today, 1))
    return { start, end: start, prevStart: prev, prevEnd: prev, days: 1, prevDays: 1 }
  }

  if (kind === "week") {
    const startDate = startOfWeek(today, { weekStartsOn: 1 })
    const endDate = endOfWeek(today, { weekStartsOn: 1 })
    const prevEnd = subDays(startDate, 1)
    const prevStart = startOfWeek(prevEnd, { weekStartsOn: 1 })
    return {
      start: toISODate(startDate),
      end: toISODate(endDate),
      prevStart: toISODate(prevStart),
      prevEnd: toISODate(prevEnd),
      days: span(startDate, endDate),
      prevDays: span(prevStart, prevEnd),
    }
  }

  if (kind === "month") {
    const startDate = startOfMonth(today)
    const endDate = endOfMonth(today)
    const prevReference = subMonths(startDate, 1)
    const prevStart = startOfMonth(prevReference)
    const prevEnd = endOfMonth(prevReference)
    return {
      start: toISODate(startDate),
      end: toISODate(endDate),
      prevStart: toISODate(prevStart),
      prevEnd: toISODate(prevEnd),
      days: span(startDate, endDate),
      prevDays: span(prevStart, prevEnd),
    }
  }

  let from = customFrom || toISODate(startOfMonth(today))
  let to = customTo || toISODate(today)
  if (from > to) {
    const swap = from
    from = to
    to = swap
  }
  const startDate = parseISODate(from)
  const endDate = parseISODate(to)
  const days = span(startDate, endDate)
  const prevEnd = subDays(startDate, 1)
  const prevStart = subDays(prevEnd, days - 1)
  return {
    start: from,
    end: to,
    prevStart: toISODate(prevStart),
    prevEnd: toISODate(prevEnd),
    days,
    prevDays: days,
  }
}

export function inRange(isoDate: string, start: string, end: string) {
  return isoDate >= start && isoDate <= end
}

export function formatBRL(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

export function formatShortDate(isoDate: string) {
  return format(parseISODate(isoDate), "dd MMM yyyy", { locale: ptBR })
}

export function formatAppointmentDate(isoDate: string) {
  return format(parseISODate(isoDate), "dd 'de' MMM 'de' yyyy", { locale: ptBR })
}

export function formatRecordDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return format(date, "dd MMM yyyy", { locale: ptBR })
}

export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours && rest) return `${hours}h ${rest}min`
  if (hours) return `${hours}h`
  return `${rest}min`
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
  const letters = parts.map((part) => part[0]?.toUpperCase() || "").join("")
  return letters || "?"
}

export function percentDelta(current: number, previous: number) {
  if (previous === 0) {
    if (current === 0) return { label: "0%", type: "neutral" as const }
    return { label: "novo", type: current > 0 ? ("positive" as const) : ("negative" as const) }
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100
  const label = `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`
  if (pct > 0) return { label, type: "positive" as const }
  if (pct < 0) return { label, type: "negative" as const }
  return { label, type: "neutral" as const }
}

export function proratedSalary(monthly: number, days: number) {
  return Math.round(monthly * (days / 30) * 100) / 100
}

export function maskCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11)
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2")
}

export function concealCpf(value: string) {
  const digits = value.replace(/\D/g, "")
  if (digits.length < 11) return maskCpf(value)
  return `***.***.***-${digits.slice(9)}`
}

export function maskCnpj(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 14)
  return digits
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2")
}

export function maskPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11)
  if (digits.length <= 10) {
    return digits.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d{1,4})$/, "$1-$2")
  }
  return digits.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d{1,4})$/, "$1-$2")
}

export function digitsOnly(value: string) {
  return value.replace(/\D/g, "")
}

export function textIncludes(query: string, ...parts: Array<string | number | null | undefined>) {
  const term = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  if (!term) return true
  const haystack = parts
    .filter((part) => part != null && String(part) !== "")
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
  return haystack.includes(term)
}

export function whatsappHref(value: string) {
  const digits = digitsOnly(value)
  if (!digits) return null
  const withCountry = digits.startsWith("55") && digits.length > 11 ? digits : `55${digits}`
  return `https://wa.me/${withCountry}`
}

const PREVIOUS_BOOKING_WHATSAPP_MESSAGE = `Olá, {cliente}!
Seu agendamento está confirmado.
Serviço: {servico}
Data: {data}
Valor: {valor}
Telefone: {telefone}`

export const DEFAULT_BOOKING_WHATSAPP_MESSAGE = `Olá {nome}! 😊

Seu agendamento no {salao} está confirmado!

📅 Data: {data}
🕐 Horário: {horario}
✂️ Serviço: {servico}
💰 Valor: {valor}
📱 WhatsApp: {telefone}
👩‍💼 Profissional: {profissional}`

export function bookingMessageTemplate(saved: string | null | undefined) {
  const text = saved?.trim()
  if (!text || text === PREVIOUS_BOOKING_WHATSAPP_MESSAGE) return DEFAULT_BOOKING_WHATSAPP_MESSAGE
  return text
}

export function fillBookingWhatsAppMessage(
  template: string | null | undefined,
  values: {
    nome: string
    salao: string
    telefone: string
    servico: string
    data: string
    horario: string
    valor: string
    profissional: string
  },
) {
  return bookingMessageTemplate(template)
    .replaceAll("{nome}", values.nome)
    .replaceAll("{cliente}", values.nome)
    .replaceAll("{salao}", values.salao)
    .replaceAll("{telefone}", values.telefone)
    .replaceAll("{servico}", values.servico)
    .replaceAll("{data}", values.data)
    .replaceAll("{horario}", values.horario)
    .replaceAll("{valor}", values.valor)
    .replaceAll("{profissional}", values.profissional)
}

const WHATSAPP_PLACEHOLDERS = ["nome", "cliente", "salao", "telefone", "servico", "data", "horario", "valor", "profissional"] as const

export function metaTemplateFromMessage(template: string | null | undefined) {
  const source = bookingMessageTemplate(template)
  const keys: string[] = []
  const seen = new Map<string, number>()
  const pattern = new RegExp(`\\{(${WHATSAPP_PLACEHOLDERS.join("|")})\\}`, "g")
  const metaBody = source.replace(pattern, (_full, name: string) => {
    const key = name === "cliente" ? "nome" : name
    let index = seen.get(key)
    if (!index) {
      keys.push(key)
      index = keys.length
      seen.set(key, index)
    }
    return `{{${index}}}`
  })
  return { metaBody, keys }
}

export function whatsappMessageHref(phone: string, text: string) {
  const digits = digitsOnly(phone)
  if (!digits) return null
  const withCountry = digits.startsWith("55") && digits.length > 11 ? digits : `55${digits}`
  return `https://api.whatsapp.com/send?phone=${withCountry}&text=${encodeURIComponent(text)}`
}
