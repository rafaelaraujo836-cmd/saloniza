export type SubscriptionPlanId = "starter" | "professional" | "business"

export type SubscriptionPlan = {
  id: SubscriptionPlanId
  name: string
  tagline: string
  price: number
  features: string[]
  highlighted?: boolean
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "starter",
    name: "Starter",
    tagline: "Ideal para cabeleireiras que estão começando e querem organizar o salão.",
    price: 69.9,
    features: [
      "Painel financeiro completo",
      "Até 5 funcionários",
      "Até 250 clientes",
      "Cadastro de serviços",
      "Suporte por e-mail",
    ],
  },
  {
    id: "professional",
    name: "Profissional",
    tagline: "Para salões em crescimento que precisam de mais controle e visibilidade.",
    price: 99.9,
    highlighted: true,
    features: [
      "Tudo do plano Starter",
      "Funcionários ilimitados",
      "Clientes ilimitados",
      "Galeria antes & depois",
      "Gestão de produtos e estoque",
    ],
  },
  {
    id: "business",
    name: "Business",
    tagline: "Solução completa para salões que querem escalar com máxima performance.",
    price: 149.9,
    features: [
      "Tudo do plano Profissional",
      "Múltiplos usuários na conta",
      "Integração com WhatsApp",
      "Exportação de relatórios",
      "Suporte prioritário",
    ],
  },
]