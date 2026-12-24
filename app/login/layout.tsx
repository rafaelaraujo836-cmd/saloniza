import type { Metadata } from "next"

export const metadata: Metadata = {
  applicationName: "Saloniza",
  robots: { index: false, follow: false },
  manifest: "/pwa/salon.webmanifest",
  appleWebApp: { capable: true, title: "Saloniza", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/brand/apple-touch-icon.png",
  },
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children
}
