import Link from "next/link"
import { cn } from "@/lib/utils"

export function PrivacyLink({ className }: { className?: string }) {
  return (
    <Link href="/privacidade" className={cn("text-sm text-muted-foreground hover:text-foreground", className)}>
      Política de privacidade
    </Link>
  )
}
