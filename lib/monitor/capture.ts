import { scrubEvent } from "@/lib/monitor/scrub"
import { createServiceClient } from "@/lib/supabase/service"

export async function captureOps(area: string, message: string) {
  const event = scrubEvent({ area, message })
  const supabase = createServiceClient()
  if (supabase) {
    await supabase.from("ops_incidents").insert({
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "local",
      area: event.area,
      message: event.message,
    })
  }
  return event
}
