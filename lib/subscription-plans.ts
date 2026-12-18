export type SubscriptionPlanId = "starter" | "professional" | "business"

export type SubscriptionPlan = {
  id: SubscriptionPlanId
  name: string
  tagline: string
  price: number
  features: string[]
  highlighted?: boolean
}
