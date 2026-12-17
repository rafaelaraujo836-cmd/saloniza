import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Saloniza",
    short_name: "Saloniza",
    description: "Gestão do salão de beleza: faturamento, equipe, clientes e serviços",
    start_url: "/app",
    scope: "/app",
    id: "/app",
    display: "standalone",
    background_color: "#171217",
    theme_color: "#171217",
    lang: "pt-BR",
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}
