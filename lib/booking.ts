import type { DayHours } from "@/lib/types"

export type BusyBlock = {
  employeeId: string | null
  startsAt: string
  durationMinutes: number
}

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number)
  return (hours || 0) * 60 + (minutes || 0)
}

export function minutesToTime(total: number) {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
}

export function rangesOverlap(startA: number, durationA: number, startB: number, durationB: number) {
  return startA < startB + durationB && startB < startA + durationA
}

export function blocksSameProfessional(left: string | null, right: string | null) {
  return !left || !right || left === right
}

export function isSlotFree(blocks: BusyBlock[], employeeId: string | null, startsAt: string, durationMinutes: number) {
  const start = timeToMinutes(startsAt)
  return !blocks.some(
    (block) =>
      blocksSameProfessional(employeeId, block.employeeId) &&
      rangesOverlap(start, durationMinutes, timeToMinutes(block.startsAt), block.durationMinutes),
  )
}

function blockingEnd(blocks: BusyBlock[], employeeId: string | null, startsAt: string, durationMinutes: number) {
  const start = timeToMinutes(startsAt)
  let end = start
  for (const block of blocks) {
    if (!blocksSameProfessional(employeeId, block.employeeId)) continue
    const blockStart = timeToMinutes(block.startsAt)
    if (!rangesOverlap(start, durationMinutes, blockStart, block.durationMinutes)) continue
    end = Math.max(end, blockStart + block.durationMinutes)
  }
  return end
}

/** Horários começam na abertura e avançam pela duração do serviço escolhido. Se já há atendimento, o próximo começa quando ele termina. */
export function availableSlots({
  opensAt,
  closesAt,
  durationMinutes,
  employeeId,
  blocks,
}: {
  opensAt: string
  closesAt: string
  durationMinutes: number
  employeeId: string | null
  blocks: BusyBlock[]
}) {
  const open = timeToMinutes(opensAt)
  const close = timeToMinutes(closesAt)
  const slots: string[] = []
  let cursor = open
  while (cursor + durationMinutes <= close) {
    const label = minutesToTime(cursor)
    if (isSlotFree(blocks, employeeId, label, durationMinutes)) {
      slots.push(label)
      cursor += durationMinutes
      continue
    }
    const jump = blockingEnd(blocks, employeeId, label, durationMinutes)
    if (jump <= cursor) break
    cursor = jump
  }
  return slots
}

export type ChainSegment = {
  employeeId: string | null
  durationMinutes: number
}

export function chainStarts(startsAt: string, durations: number[]) {
  let cursor = timeToMinutes(startsAt)
  return durations.map((duration) => {
    const label = minutesToTime(cursor)
    cursor += duration
    return label
  })
}

function chainFits(blocks: BusyBlock[], segments: ChainSegment[], startsAt: string) {
  let cursor = timeToMinutes(startsAt)
  const occupied = [...blocks]
  for (const segment of segments) {
    if (segment.durationMinutes <= 0) return false
    const label = minutesToTime(cursor)
    if (!isSlotFree(occupied, segment.employeeId, label, segment.durationMinutes)) return false
    occupied.push({ employeeId: segment.employeeId, startsAt: label, durationMinutes: segment.durationMinutes })
    cursor += segment.durationMinutes
  }
  return true
}

/** O primeiro serviço começa no horário escolhido. Cada um seguinte começa quando o anterior termina, e só entra se a profissional daquele trecho estiver livre. */
export function availableChainSlots({
  opensAt,
  closesAt,
  segments,
  blocks,
}: {
  opensAt: string
  closesAt: string
  segments: ChainSegment[]
  blocks: BusyBlock[]
}) {
  if (segments.length === 0 || segments.some((segment) => segment.durationMinutes <= 0)) return []
  const open = timeToMinutes(opensAt)
  const close = timeToMinutes(closesAt)
  const total = segments.reduce((sum, segment) => sum + segment.durationMinutes, 0)
  const step = segments[0].durationMinutes
  const slots: string[] = []
  let cursor = open
  while (cursor + total <= close) {
    const label = minutesToTime(cursor)
    if (chainFits(blocks, segments, label)) {
      slots.push(label)
      cursor += step
      continue
    }
    const jump = blockingEnd(blocks, segments[0].employeeId, label, step)
    cursor = jump > cursor ? jump : cursor + step
  }
  return slots
}

export function windowAround<T extends { iso: string }>(rows: T[], day: string | null, size = 15) {
  if (!day) return { rows, found: false }
  const index = rows.findIndex((row) => row.iso === day)
  if (index < 0) return { rows, found: false }
  const span = Math.min(rows.length, size)
  let start = index - Math.floor((span - 1) / 2)
  if (start < 0) start = 0
  if (start + span > rows.length) start = Math.max(0, rows.length - span)
  return { rows: rows.slice(start, start + span), found: true }
}

const SAO_PAULO = "America/Sao_Paulo"

export function saoPauloClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SAO_PAULO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value || "00"
  const hour = read("hour") === "24" ? "00" : read("hour")
  return {
    date: `${read("year")}-${read("month")}-${read("day")}`,
    minutes: Number(hour) * 60 + Number(read("minute")),
  }
}

export function isPastStart(isoDate: string, startsAt: string, now = new Date()) {
  const clock = saoPauloClock(now)
  if (isoDate < clock.date) return true
  if (isoDate > clock.date) return false
  return timeToMinutes(startsAt) < clock.minutes
}

export function weekdayFromIso(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number)
  return new Date(year, (month || 1) - 1, day || 1).getDay()
}

export function isOpenWeekday(openDays: number[], isoDate: string) {
  return openDays.includes(weekdayFromIso(isoDate))
}

export function normalizeDayHours(
  value: unknown,
  fallbackOpen = "09:00",
  fallbackClose = "19:00",
  openDays: number[] = [0, 1, 2, 3, 4, 5, 6],
): DayHours[] {
  const parsed = Array.isArray(value) ? value : []
  return [0, 1, 2, 3, 4, 5, 6].map((day) => {
    const found = parsed.find((item) => item && Number((item as { day?: number }).day) === day) as
      | { open?: boolean; opens_at?: string; closes_at?: string }
      | undefined
    return {
      day,
      open: found ? Boolean(found.open) : openDays.includes(day),
      opens_at: String(found?.opens_at || fallbackOpen).slice(0, 5),
      closes_at: String(found?.closes_at || fallbackClose).slice(0, 5),
    }
  })
}

export function hoursForDate(days: DayHours[], isoDate: string) {
  const match = days.find((item) => item.day === weekdayFromIso(isoDate))
  if (!match?.open || match.opens_at >= match.closes_at) return null
  return match
}