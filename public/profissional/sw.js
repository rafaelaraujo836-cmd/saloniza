self.addEventListener("install", () => {
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === "navigate" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/profissional")) {
    event.respondWith(fetch(request, { cache: "no-store" }))
  }
})
