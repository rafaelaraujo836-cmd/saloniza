import Link from "next/link"
import { redirect } from "next/navigation"
import { createSupabaseServer } from "@/lib/supabase/server"

export default async function CampaignRedirectPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const supabase = await createSupabaseServer()
  const { data } = supabase ? await supabase.rpc("marketing_open", { p_kind: "r", p_key: code }) : { data: null }
  if (typeof data === "string" && (data.startsWith("/") || data.startsWith("https://"))) redirect(data)
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-xl font-semibold">Link não encontrado</h1>
      <p className="mt-2 text-sm text-muted-foreground">Esse endereço de campanha não está ativo.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-primary">Ir para o Saloniza</Link>
    </main>
  )
}
