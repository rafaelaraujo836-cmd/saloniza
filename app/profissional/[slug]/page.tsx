import { StaffPortal } from "@/components/staff/staff-portal"

export default async function StaffPortalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <StaffPortal slug={slug} />
}
