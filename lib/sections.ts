import type { Section } from "@/lib/types"

const SECTIONS: Section[] = [
  "overview",
  "people",
  "clients",
  "services",
  "products",
  "finance",
  "schedule",
  "whatsapp",
  "reminders",
  "hours",
  "loyalty",
  "plans",
  "gallery",
  "subscription",
  "settings",
  "operations",
  "intelligence",
  "tools",
  "presence",
  "room",
  "profile",
]

export function parseSection(value: string | null | undefined): Section {
  if (value === "room" || value === "profile") return "overview"
  if (value && SECTIONS.includes(value as Section)) return value as Section
  return "overview"
}

export function sectionHref(section: Section) {
  return section === "overview" ? "/app" : `/app?secao=${section}`
}
