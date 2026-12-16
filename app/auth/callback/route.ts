import { NextResponse } from "next/server"
import { createSupabaseServer } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  const next = searchParams.get("next") ?? "/"
  const destination = next.startsWith("/") && !next.startsWith("//") ? next : "/"

  if (code) {
    const supabase = await createSupabaseServer()
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) return NextResponse.redirect(`${origin}${destination}`)
    }
  }

  const failed = destination.startsWith("/redefinir-senha") || destination.startsWith("/admin/redefinir-senha")
    ? `${destination}${destination.includes("?") ? "&" : "?"}erro=link`
    : destination.startsWith("/profissional/")
      ? `${destination}?erro=google`
      : "/login?erro=google"
  return NextResponse.redirect(`${origin}${failed}`)
}
