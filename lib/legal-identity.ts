export type LegalOperatorKind = "cpf" | "cnpj"

export type LegalIdentity = {
  operatorKind: LegalOperatorKind
  operatorName: string
  operatorDocument: string
  address: string
  officerName: string
  officerEmail: string
  commercialEmail: string
}

// Preencha somente com os dados reais do responsável. Não invente CPF, CNPJ, endereço ou contato.
// A operação começa em conta CPF. Troque operatorKind para "cnpj" quando a migração fiscal acontecer.
export const legalIdentity: LegalIdentity = {
  operatorKind: "cpf",
  operatorName: "",
  operatorDocument: "",
  address: "",
  officerName: "",
  officerEmail: "",
  commercialEmail: "",
}

export function legalDocumentLabel(kind: LegalOperatorKind = legalIdentity.operatorKind) {
  return kind === "cnpj" ? "CNPJ" : "CPF"
}

export function legalIdentityComplete(identity: LegalIdentity = legalIdentity) {
  return Boolean(
    identity.operatorName.trim() &&
    identity.operatorDocument.trim() &&
    identity.address.trim() &&
    identity.officerName.trim() &&
    identity.officerEmail.trim(),
  )
}

export function legalIdentityPendingMessage(identity: LegalIdentity = legalIdentity) {
  if (legalIdentityComplete(identity)) return ""
  return `Os dados do responsável ainda precisam ser preenchidos: nome, ${legalDocumentLabel(identity.operatorKind)}, endereço, nome e e-mail do encarregado. Enquanto isso, esta página não declara conformidade integral com a LGPD.`
}
