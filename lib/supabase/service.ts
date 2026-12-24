import { createClient } from "@supabase/supabase-js"

export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function requireServiceClient() {
  const client = createServiceClient()
  if (!client) throw new Error("Os pagamentos ainda não estão disponíveis. Nenhuma cobrança foi criada.")
  return client
}
