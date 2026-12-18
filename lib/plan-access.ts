import { SUBSCRIPTION_PLANS, type SubscriptionPlanId } from "@/lib/subscription-plans"

export type PlanAccess = {
  employeeLimit: number | null
  clientLimit: number | null
  products: boolean
  gallery: boolean
  whatsappIntegration: boolean
  reports: boolean
}

const ACCESS: Record<SubscriptionPlanId, PlanAccess> = {
  starter: {
    employeeLimit: 5,
    clientLimit: 250,
    products: false,
    gallery: false,
    whatsappIntegration: false,
    reports: false,
  },
  professional: {
    employeeLimit: null,
    clientLimit: null,
    products: true,
    gallery: true,
    whatsappIntegration: false,
    reports: false,
  },
  business: {
    employeeLimit: null,
    clientLimit: null,
    products: true,
    gallery: true,
    whatsappIntegration: true,
    reports: true,
  },
}

export function normalizePlan(value: string | null | undefined): SubscriptionPlanId {
  if (value === "professional" || value === "business") return value
  return "starter"
}

export function planAccess(plan: string | null | undefined): PlanAccess {
  return ACCESS[normalizePlan(plan)]
}

export function planLabel(plan: string | null | undefined) {
  const id = normalizePlan(plan)
  return SUBSCRIPTION_PLANS.find((item) => item.id === id)?.name || "Starter"
}

export type CatalogFeature = {
  id: string
  label: string
}

export type CatalogPlan = {
  id: SubscriptionPlanId
  name: string
  tagline: string
  price: number
  highlighted: boolean
  available: boolean
  sort_order: number
  employee_limit: number | null
  client_limit: number | null
  portal: boolean
  features: CatalogFeature[]
}

export type PlatformSupport = {
  owner_name: string
  company_name: string
  phone: string
  email: string
}

export type AccountBlock = "inactive" | "subscription" | null

export function planAccessFromFeatures(featureIds: string[] | null, fallbackPlan: string | null | undefined): PlanAccess {
  if (!featureIds) return planAccess(fallbackPlan)
  const has = (id: string) => featureIds.includes(id)
  return {
    employeeLimit: has("funcionarios_ilimitados") ? null : has("funcionarios_3") ? 5 : 0,
    clientLimit: has("clientes_ilimitados") ? null : has("clientes_50") ? 250 : 0,
    products: has("produtos"),
    gallery: has("galeria"),
    whatsappIntegration: has("whatsapp"),
    reports: has("relatorios"),
  }
}

export function parseCatalog(value: unknown): CatalogPlan[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const row = item as Record<string, unknown>
    if (row.id !== "starter" && row.id !== "professional" && row.id !== "business") return []
    const features = Array.isArray(row.features)
      ? row.features.flatMap((feature) => {
          if (!feature || typeof feature !== "object") return []
          const current = feature as Record<string, unknown>
          if (typeof current.id !== "string" || typeof current.label !== "string") return []
          return [{ id: current.id, label: current.label }]
        })
      : []
    return [{
      id: row.id,
      name: String(row.name || row.id),
      tagline: String(row.tagline || ""),
      price: Number(row.price) || 0,
      highlighted: row.highlighted === true,
      sort_order: Number(row.sort_order),
      available: row.available !== false,
      employee_limit: row.employee_limit == null ? null : Number(row.employee_limit),
      client_limit: row.client_limit == null ? null : Number(row.client_limit),
      portal: row.portal !== false,
      features,
    }]
  })
}
