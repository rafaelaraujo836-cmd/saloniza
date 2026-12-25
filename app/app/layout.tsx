import type { Metadata, Viewport } from "next"

export const metadata: Metadata = {
  title: "Saloniza",
  robots: { index: false, follow: false },
  applicationName: "Saloniza",
  manifest: "/pwa/salon.webmanifest",
  appleWebApp: { capable: true, title: "Saloniza", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/brand/apple-touch-icon.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#171217",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function SalonAppLayout({ children }: { children: React.ReactNode }) {
  return children
}
