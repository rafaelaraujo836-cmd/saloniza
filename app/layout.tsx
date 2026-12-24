import React from "react"
import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { DM_Sans, JetBrains_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { ThemeToaster } from '@/components/theme-toaster'
import { PwaRegister } from '@/components/pwa/pwa-register'
import './globals.css'

const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Saloniza",
  description: "Gestão para salões, barbearias e estética: agenda, equipe, clientes e financeiro.",
  metadataBase: new URL("https://saloniza.com"),
  openGraph: {
    title: "Saloniza",
    description: "Mais tempo para atender. Menos tempo administrando.",
    locale: "pt_BR",
    type: "website",
    url: "https://saloniza.com",
  },
  robots: process.env.VERCEL_ENV === "production" ? { index: true, follow: true } : { index: false, follow: false },
  applicationName: "Saloniza",
  generator: 'v0.app',
  appleWebApp: {
    capable: true,
    title: "Saloniza",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/brand/favicon.ico" },
    ],
    apple: "/brand/apple-touch-icon.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#fbf6f2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="light" suppressHydrationWarning>
      <body className={`${dmSans.className} ${jetbrainsMono.variable} antialiased`}>
        <Script id="saloniza-theme" strategy="beforeInteractive">
          {`try{var p=location.pathname;var d=false;if(p==="/admin"||p.indexOf("/admin/")===0)d=localStorage.getItem("saloniza-admin-theme")==="dark";else if(p==="/")d=localStorage.getItem("saloniza-account-theme")==="dark";document.documentElement.classList.toggle("light",!d);var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute("content",d?"#171217":"#fbf6f2")}catch(e){document.documentElement.classList.add("light")}`}
        </Script>
        {children}
        <PwaRegister />
        <ThemeToaster />
        <Analytics />
      </body>
    </html>
  )
}
