import type { Metadata, Viewport } from "next"

export const metadata: Metadata = {
  title: "Saloniza Admin",
  robots: { index: false, follow: false },
  applicationName: "Saloniza Admin",
  manifest: "/pwa/admin.webmanifest",
  appleWebApp: { capable: true, title: "Saloniza Admin", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/brand/admin-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/brand/admin-180.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#4a1942",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children
}
