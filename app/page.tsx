import { redirect } from "next/navigation"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LandingPage } from "@/components/marketing/landing-page"
import { SalonProvider } from "@/components/salon/salon-provider"
import { parseSection } from "@/lib/sections"
import { createSupabaseServer } from "@/lib/supabase/server"

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ secao?: string }>
}) {
  const supabase = await createSupabaseServer()
  const user = supabase ? (await supabase.auth.getUser()).data.user : null
  if (!supabase || !user) return <LandingPage />

  const { data: staffSlug } = await supabase.rpc("staff_portal_home")
  if (typeof staffSlug === "string" && /^[a-z0-9]+$/.test(staffSlug)) redirect(`/profissional/${staffSlug}`)

  const { secao } = await searchParams
  return (
    <SalonProvider>
      <DashboardShell initialSection={parseSection(secao)} />
    </SalonProvider>
  )
}
