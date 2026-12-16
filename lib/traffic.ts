export const TRAFFIC_OPTIONS = [
  { id: "facebook", label: "Facebook Ads" },
  { id: "youtube", label: "YouTube Ads" },
  { id: "tiktok", label: "TikTok Ads" },
  { id: "google", label: "Google Ads" },
  { id: "organic", label: "Tráfego orgânico" },
  { id: "none", label: "Nenhuma" },
] as const

export type TrafficId = (typeof TRAFFIC_OPTIONS)[number]["id"]

export function trafficLabel(id: string) {
  return TRAFFIC_OPTIONS.find((item) => item.id === id)?.label || "Nenhuma"
}

export function asTrafficId(value: string | null | undefined): TrafficId {
  const found = TRAFFIC_OPTIONS.find((item) => item.id === value)
  return found?.id || "none"
}
