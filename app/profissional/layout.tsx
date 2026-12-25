import type { Metadata, Viewport } from "next"

export const metadata: Metadata = {
  title: "Saloniza Pro",
  robots: { index: false, follow: false },
  applicationName: "Saloniza Pro",
  manifest: "/pwa/pro.webmanifest",
  appleWebApp: { capable: true, title: "Saloniza Pro", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/brand/pro-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/brand/pro-180.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#143d36",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return children
}
