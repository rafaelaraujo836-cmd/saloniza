import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { adminRpcAllowed } from "../lib/admin/guard.ts"

describe("admin rpc allowlist", () => {
  it("aceita operações do painel e bloqueia a emissão do token", () => {
    assert.equal(adminRpcAllowed("admin_session_ok"), true)
    assert.equal(adminRpcAllowed("admin_sign_out"), true)
    assert.equal(adminRpcAllowed("admin_sign_in"), false)
    assert.equal(adminRpcAllowed("admin_sign_in_google"), false)
    assert.equal(adminRpcAllowed("admin_mfa_open"), false)
    assert.equal(adminRpcAllowed("admin_mfa_pending"), false)
    assert.equal(adminRpcAllowed("public_booking"), false)
    assert.equal(adminRpcAllowed("admin_Sign_In"), false)
  })
})
