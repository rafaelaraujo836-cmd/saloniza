import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/termos", "/privacidade", "/cookies"],
      disallow: ["/admin", "/app", "/profissional", "/login", "/api/", "/agendar", "/auth/"],
    },
    sitemap: "https://saloniza.com/sitemap.xml",
  }
}
