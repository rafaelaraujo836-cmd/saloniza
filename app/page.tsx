import { LandingPage } from "@/components/marketing/landing-page"
import { readCatalog } from "@/lib/public-catalog"

export const dynamic = "force-dynamic"

export default async function Home() {
  return <LandingPage plans={await readCatalog()} />
}
