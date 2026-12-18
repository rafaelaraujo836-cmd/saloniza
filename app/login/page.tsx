import { readCatalog } from "@/lib/public-catalog"
import { LoginForm } from "@/components/auth/login-form"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ criar?: string; plano?: string }>
}) {
  const { criar, plano } = await searchParams
  const offer = plano ? (await readCatalog()).find(p=>p.id===plano) : undefined
  return <LoginForm requested={Boolean(plano)} offer={offer && {name:offer.name,price:offer.price}} initialMode={criar === "1" ? "signup" : "login"} />
}
