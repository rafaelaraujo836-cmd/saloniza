import manifest from "@/lib/legacy-manifest"

export function GET() {
  return Response.json(manifest(), { headers: { "content-type": "application/manifest+json" } })
}
