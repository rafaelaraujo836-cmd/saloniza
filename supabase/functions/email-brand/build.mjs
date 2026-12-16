import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const png = readFileSync(join(here, "../../../public/brand/email-header.png"))
const source = `import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const png = Uint8Array.from(atob(${JSON.stringify(png.toString("base64"))}), (char) => char.charCodeAt(0));
Deno.serve(() => new Response(png, {
  headers: {
    "Content-Type": "image/png",
    "Cache-Control": "public, max-age=86400",
    "Access-Control-Allow-Origin": "*",
  },
}));
`
writeFileSync(join(here, "index.ts"), source)
mkdirSync(here, { recursive: true })
console.log(source.length)
