import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { randomBytes } from "node:crypto"
import { writeEncrypted, readEncrypted } from "../scripts/backup/store.ts"
import { sealTable, hashBytes } from "../lib/backup/snapshot.ts"

test("restaura pacote cifrado local com relação e arquivo e rejeita adulteração", () => {
  const dir = mkdtempSync(join(tmpdir(),"saloniza-fixture-"))
  try {
    const key = randomBytes(32).toString("base64")
    const bytes = Buffer.from("imagem-ficticia")
    const snapshot = {
      createdAt:new Date().toISOString(),excluded:[],
      tables:[sealTable("clients",[{id:"a"}]),sealTable("client_payments",[{client_id:"a",amount:80}])],
      objects:[{bucket:"salon-private",path:"lab/sample",contentType:"application/octet-stream",base64:bytes.toString("base64"),sha256:hashBytes(bytes)}],
    }
    const {fileName} = writeEncrypted(dir,snapshot,key)
    assert.deepEqual(readEncrypted(dir,key,fileName),snapshot)
    const file = join(dir,fileName)
    const damaged = readFileSync(file)
    damaged[0] ^= 1
    writeFileSync(file,damaged)
    assert.throws(()=>readEncrypted(dir,key,fileName),/SHA-256/)
  } finally { rmSync(dir,{recursive:true,force:true}) }
})
