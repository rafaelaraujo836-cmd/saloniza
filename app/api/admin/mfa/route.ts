import { NextResponse } from "next/server"
import QRCode from "qrcode"
import { ADMIN_COOKIE, adminCookieOptions, adminRpc, readAdminCookie } from "@/lib/admin/server"
import { captureOps } from "@/lib/monitor/capture"
import {
  createRecoveryCodes,
  createTotpSecret,
  decryptText,
  encryptText,
  hashRecoveryCode,
  isAdminSessionToken,
  otpauthUrl,
  verifyTotp,
} from "@/lib/security/totp"

function unavailable() {
  return NextResponse.json(
    { error: "O segundo fator ainda não está configurado no servidor." },
    { status: 503, headers: { "cache-control": "no-store" } },
  )
}

function json(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status, headers: { "cache-control": "no-store" } })
  return response
}

export async function POST(request: Request) {
  const key = process.env.ADMIN_MFA_KEY || ""
  if (!key) return unavailable()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return json({ error: "Pedido inválido." }, 400)
  }

  const action = String(body.action || "")
  try {
    if (action === "verify" || action === "recover") {
      const challengeId = String(body.challengeId || "")
      if (!/^[0-9a-f-]{36}$/i.test(challengeId)) {
        return json({ error: "O código expirou. Entre de novo." }, 400)
      }
      if (action === "recover") {
        const recovered = await adminRpc<string>("admin_mfa_recover", {
          p_challenge: challengeId,
          p_code_hash: hashRecoveryCode(String(body.code || ""), key),
        })
        if (recovered.error || !isAdminSessionToken(recovered.data || "")) {
          return json({ error: "Código de recuperação inválido." }, 401)
        }
        const response = json({ ok: true })
        response.cookies.set(ADMIN_COOKIE, recovered.data || "", adminCookieOptions())
        return response
      }
      const opened = await adminRpc<Array<{ secret_ciphertext: string; last_step: number | null }>>("admin_mfa_open", {
        p_challenge: challengeId,
      })
      const row = Array.isArray(opened.data) ? opened.data[0] : null
      if (opened.error || !row?.secret_ciphertext) {
        return json({ error: "O código expirou. Entre de novo." }, 401)
      }
      const step = verifyTotp(
        decryptText(String(row.secret_ciphertext), key),
        String(body.code || ""),
        row.last_step == null ? null : Number(row.last_step),
      )
      if (step == null) {
        await adminRpc("admin_mfa_fail", { p_challenge: challengeId })
        return json({ error: "Código inválido." }, 401)
      }
      const finished = await adminRpc<string>("admin_mfa_finish", { p_challenge: challengeId, p_step: step })
      if (finished.error || !isAdminSessionToken(finished.data || "")) {
        return json({ error: "Esse código já foi usado. Espere o próximo." }, 401)
      }
      const response = json({ ok: true })
      response.cookies.set(ADMIN_COOKIE, finished.data || "", adminCookieOptions())
      return response
    }

    const token = await readAdminCookie()
    if (!isAdminSessionToken(token)) {
      return json({ error: "Sessão do painel expirada. Entre novamente." }, 401)
    }

    if (action === "setup-start") {
      const secret = createTotpSecret()
      const begun = await adminRpc("admin_mfa_begin", {
        p_token: token,
        p_ciphertext: encryptText(secret, key),
      })
      if (begun.error) return json({ error: "Não foi possível iniciar o segundo fator." }, 400)
      const otpauth = otpauthUrl(secret, "administrador")
      const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 180, errorCorrectionLevel: "M" })
      return json({ secret, qr })
    }

    if (action === "setup-confirm") {
      const pending = await adminRpc<string>("admin_mfa_pending", { p_token: token })
      if (pending.error || typeof pending.data !== "string") {
        return json({ error: "Comece de novo a configuração." }, 400)
      }
      const step = verifyTotp(decryptText(pending.data, key), String(body.code || ""), null)
      if (step == null) return json({ error: "Código inválido." }, 401)
      const recoveryCodes = createRecoveryCodes()
      const committed = await adminRpc("admin_mfa_commit", {
        p_token: token,
        p_hashes: recoveryCodes.map((code) => hashRecoveryCode(code, key)),
      })
      if (committed.error) return json({ error: "Não foi possível preparar o segundo fator." }, 400)
      return json({ recoveryCodes, armed: false })
    }

    if (action === "setup-arm") {
      const armed = await adminRpc("admin_mfa_arm", {
        p_token: token,
        p_code_hash: hashRecoveryCode(String(body.code || ""), key),
      })
      if (armed.error) return json({ error: armed.error }, 401)
      return json({ ok: true })
    }

    if (action === "disable") {
      return json({ error: "O segundo fator permanece obrigatório depois de ativado." }, 403)
    }

    return json({ error: "Pedido inválido." }, 400)
  } catch (error) {
    await captureOps("admin-mfa", error instanceof Error ? error.message : "falha")
    return json({ error: "Não foi possível concluir o segundo fator." }, 500)
  }
}
