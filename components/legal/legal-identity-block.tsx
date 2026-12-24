import { legalDocumentLabel, legalIdentity, legalIdentityComplete, legalIdentityPendingMessage } from "@/lib/legal-identity"

export function LegalIdentityBlock() {
  if (!legalIdentityComplete()) {
    return <p className="text-muted-foreground">{legalIdentityPendingMessage()}</p>
  }

  const documentLabel = legalDocumentLabel()
  return (
    <div className="space-y-1 text-muted-foreground">
      <p>
        Responsável: {legalIdentity.operatorName}. {documentLabel}: {legalIdentity.operatorDocument}.
      </p>
      <p>Endereço: {legalIdentity.address}.</p>
      <p>
        Encarregado: {legalIdentity.officerName}
        {legalIdentity.officerEmail ? ` · ${legalIdentity.officerEmail}` : ""}.
      </p>
      {legalIdentity.commercialEmail ? <p>Contato comercial: {legalIdentity.commercialEmail}.</p> : null}
    </div>
  )
}
