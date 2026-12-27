import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { authCookieName, authProfileFromPath } from "../lib/supabase/profile.ts"
import { adminRpcAllowed } from "../lib/admin/guard.ts"

test("Os três manifestos iniciam no próprio escopo com ícones PNG de tamanho correto", () => {
  const icons = new Set()
  for (const [name, path] of Object.entries({ admin: "/admin", salon: "/app", pro: "/profissional" })) {
    const manifest = JSON.parse(readFileSync("public/pwa/" + name + ".webmanifest", "utf8"))
    assert.deepEqual([manifest.id, manifest.scope, manifest.start_url], [path, path, path])
    assert.equal(manifest.display, "standalone")
    icons.add(manifest.icons[0].src)
    for (const icon of manifest.icons) {
      const png = readFileSync("public" + icon.src)
      assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), icon.sizes)
    }
  }
  assert.equal(icons.size, 3)
})

test("O link público de agendamento não reutiliza a sessão do proprietário", () => {
  const source = readFileSync("components/booking/public-booking.tsx", "utf8")
  assert.equal(source.includes("createPublicBookingClient"), true)
  assert.equal(source.includes("createClient("), false)
})

test("Área do salão, link profissional e recuperação administrativa usam cookies distintos", () => {
  const profiles = ["/app", "/profissional/equipe", "/admin/redefinir-senha", "/admin"].map(authProfileFromPath)
  assert.equal(new Set(profiles.map(authCookieName)).size, 4)
  assert.equal(authProfileFromPath("/redefinir-senha?voltar=%2Fprofissional%2Fequipe"), "staff")
  assert.equal(authCookieName("adminGoogle"), "saloniza-admin-google")
})

test("RPC genérico não pode configurar segundo fator nem chamar funções desconhecidas", () => {
  for (const name of ["admin_mfa_begin", "admin_mfa_commit", "admin_mfa_arm", "admin_require", "admin_unknown"]) {
    assert.equal(adminRpcAllowed(name), false)
  }
})
