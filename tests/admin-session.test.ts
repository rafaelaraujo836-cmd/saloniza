import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { adminRpcAllowed } from "../lib/admin/guard.ts"
import { ADMIN_COOKIE_MAX_AGE_SECONDS, adminSessionState } from "../lib/admin/session-policy.ts"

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


describe("admin session persistence", () => {
  it("keeps the cookie within the existing eight hour absolute lifetime", () => {
    assert.equal(ADMIN_COOKIE_MAX_AGE_SECONDS, 8 * 60 * 60)
  })
  it("does not treat an unavailable database as an expired session", () => {
    assert.equal(adminSessionState({ data: true, error: null }), "valid")
    assert.equal(adminSessionState({ data: false, error: null }), "expired")
    assert.equal(adminSessionState({ data: null, error: null }), "unavailable")
    assert.equal(adminSessionState({ data: false, error: "connection" }), "unavailable")
  })
})
