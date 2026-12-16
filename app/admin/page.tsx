import { AdminPanel } from "@/components/admin/admin-panel"
import { parseAdminPage } from "@/lib/admin-page"

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ secao?: string }>
}) {
  const { secao } = await searchParams
  return <AdminPanel initialPage={parseAdminPage(secao)} />
}
