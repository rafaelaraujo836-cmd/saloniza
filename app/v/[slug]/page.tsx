import { redirect } from "next/navigation"

export default async function LegacyShowcasePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { slug } = await params
  const query = await searchParams
  const next = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") next.set(key, value)
  }
  const suffix = next.size ? `?${next.toString()}` : ""
  redirect(`/agendar/${slug}${suffix}`)
}
