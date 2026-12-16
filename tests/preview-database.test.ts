import assert from "node:assert/strict"
import test from "node:test"
import { previewPointsAtProduction } from "../lib/preview-database.ts"

const production = "https://lwtmajevcszsnhirowkx.supabase.co"

test("o preview não usa o banco de produção para pagamento", () => {
  assert.equal(previewPointsAtProduction({ VERCEL_ENV: "preview", NEXT_PUBLIC_SUPABASE_URL: production }), true)
})

test("produção e um banco separado seguem liberados", () => {
  assert.equal(previewPointsAtProduction({ VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: production }), false)
  assert.equal(previewPointsAtProduction({ VERCEL_ENV: "preview", NEXT_PUBLIC_SUPABASE_URL: "https://outroprojeto.supabase.co" }), false)
  assert.equal(previewPointsAtProduction({ NEXT_PUBLIC_SUPABASE_URL: production }), false)
})
