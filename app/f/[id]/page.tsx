import Link from "next/link"
import { redirect } from "next/navigation"
import { createSupabaseServer } from "@/lib/supabase/server"

export default async function ShortLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createSupabaseServer()
  const { data } = supabase ? await supabase.rpc("marketing_open", { p_kind: "f", p_key: id }) : { data: null }
  if (typeof data === "string" && (data.startsWith("/") || data.startsWith("https://"))) redirect(data)
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-xl font-semibold">Link não encontrado</h1>
      <p className="mt-2 text-sm text-muted-foreground">Esse endereço curto não está ativo.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-primary">Ir para o Saloniza</Link>
    </main>
  )
}
