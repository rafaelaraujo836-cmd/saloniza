const PRODUCTION_PROJECT_REF = "lwtmajevcszsnhirowkx"

export const PREVIEW_PRODUCTION_DATABASE_MESSAGE =
  "Este preview aponta para o banco de produção. O teste de pagamento precisa de um banco separado."

export function supabaseProjectRef(url: string) {
  try {
    return new URL(url).hostname.split(".")[0] || ""
  } catch {
    return ""
  }
}

export function previewPointsAtProduction(env: Record<string, string | undefined>) {
  return env.VERCEL_ENV === "preview" && supabaseProjectRef(env.NEXT_PUBLIC_SUPABASE_URL || "") === PRODUCTION_PROJECT_REF
}
