import { NextResponse } from "next/server"
import QRCode from "qrcode"
import { captureOps } from "@/lib/monitor/capture"
import { createServiceClient } from "@/lib/supabase/service"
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
    { status: 503 },
  )
}

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const key = process.env.ADMIN_MFA_KEY || ""
  if (!supabase || !key) return unavailable()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  }

  const action = String(body.action || "")
  try {
    if (action === "verify" || action === "recover") {
      const challengeId = String(body.challengeId || "")
      if (!/^[0-9a-f-]{36}$/i.test(challengeId)) {
        return NextResponse.json({ error: "O código expirou. Entre de novo." }, { status: 400 })
      }
      if (action === "recover") {
        const recovered = await supabase.rpc("admin_mfa_recover", {
          p_challenge: challengeId,
          p_code_hash: hashRecoveryCode(String(body.code || ""), key),
        })
        if (recovered.error || typeof recovered.data !== "string") {
          return NextResponse.json({ error: "Código de recuperação inválido." }, { status: 401 })
        }
        return NextResponse.json({ token: recovered.data })
      }
      const opened = await supabase.rpc("admin_mfa_open", { p_challenge: challengeId })
      const row = Array.isArray(opened.data) ? opened.data[0] : null
      if (opened.error || !row?.secret_ciphertext) {
        return NextResponse.json({ error: "O código expirou. Entre de novo." }, { status: 401 })
      }
      const step = verifyTotp(
        decryptText(String(row.secret_ciphertext), key),
        String(body.code || ""),
        row.last_step == null ? null : Number(row.last_step),
      )
      if (step == null) {
        await supabase.rpc("admin_mfa_fail", { p_challenge: challengeId })
        return NextResponse.json({ error: "Código inválido." }, { status: 401 })
      }
      const finished = await supabase.rpc("admin_mfa_finish", { p_challenge: challengeId, p_step: step })
      if (finished.error || typeof finished.data !== "string") {
        return NextResponse.json({ error: "Esse código já foi usado. Espere o próximo." }, { status: 401 })
      }
      return NextResponse.json({ token: finished.data })
    }

    const token = String(body.token || "")
    if (!isAdminSessionToken(token)) {
      return NextResponse.json({ error: "Sessão do painel expirada. Entre novamente." }, { status: 401 })
    }

    if (action === "setup-start") {
      const secret = createTotpSecret()
      const begun = await supabase.rpc("admin_mfa_begin", {
        p_token: token,
        p_ciphertext: encryptText(secret, key),
      })
      if (begun.error) return NextResponse.json({ error: "Não foi possível iniciar o segundo fator." }, { status: 400 })
      const otpauth = otpauthUrl(secret, "administrador")
      const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 180, errorCorrectionLevel: "M" })
      return NextResponse.json({ secret, qr })
    }

    if (action === "setup-confirm") {
      const pending = await supabase.rpc("admin_mfa_pending", { p_token: token })
      if (pending.error || typeof pending.data !== "string") {
        return NextResponse.json({ error: "Comece de novo a configuração." }, { status: 400 })
      }
      const step = verifyTotp(decryptText(pending.data, key), String(body.code || ""), null)
      if (step == null) return NextResponse.json({ error: "Código inválido." }, { status: 401 })
      const recoveryCodes = createRecoveryCodes()
      const committed = await supabase.rpc("admin_mfa_commit", {
        p_token: token,
        p_hashes: recoveryCodes.map((code) => hashRecoveryCode(code, key)),
      })
      if (committed.error) return NextResponse.json({ error: "Não foi possível ativar o segundo fator." }, { status: 400 })
      return NextResponse.json({ recoveryCodes })
    }

    if (action === "disable") {
      const disabled = await supabase.rpc("admin_mfa_disable", {
        p_token: token,
        p_password: String(body.password || ""),
      })
      if (disabled.error) return NextResponse.json({ error: "Não foi possível desativar o segundo fator." }, { status: 400 })
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  } catch (error) {
    await captureOps("admin-mfa", error instanceof Error ? error.message : "falha")
    return NextResponse.json({ error: "Não foi possível concluir o segundo fator." }, { status: 500 })
  }
}
