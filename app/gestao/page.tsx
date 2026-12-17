import { redirect } from "next/navigation"

export default function GestaoPage() {
  redirect("/app?secao=operations")
}
