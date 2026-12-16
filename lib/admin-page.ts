export const ADMIN_PAGES = ["home", "finance", "traffic", "leads", "companies", "subscriptions", "referrals", "plans", "settings", "events"] as const

export type AdminPageId = (typeof ADMIN_PAGES)[number]

export function parseAdminPage(value: string | null | undefined): AdminPageId {
  if (value && ADMIN_PAGES.includes(value as AdminPageId)) return value as AdminPageId
  return "home"
}

export function adminPageHref(page: AdminPageId) {
  return page === "home" ? "/admin" : `/admin?secao=${page}`
}
