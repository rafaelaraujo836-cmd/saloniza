import { LoginForm } from "@/components/auth/login-form"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ criar?: string }>
}) {
  const { criar } = await searchParams
  return <LoginForm initialMode={criar === "1" ? "signup" : "login"} />
}
