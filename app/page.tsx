import { LandingPage } from "@/components/marketing/landing-page"
import { parseCatalog } from "@/lib/plan-access"
import { getSupabaseEnv } from "@/lib/supabase/env"

export const dynamic = "force-dynamic"

export default async function Home() {
  const env = getSupabaseEnv()
  const rows = env ? await fetch(env.url + "/rest/v1/rpc/platform_catalog", {
    method: "POST", headers: { apikey: env.key, "Content-Type": "application/json" },
    body: "{}", cache: "no-store", signal: AbortSignal.timeout(5000),
  }).then(r => r.ok ? r.json() : []).catch(() => []) : []
  return <LandingPage plans={parseCatalog(rows)} />
}
