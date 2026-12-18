import assert from "node:assert/strict"
import test from "node:test"
import { stageOwnedPhoto, type MediaStorage } from "../lib/media-move.ts"

function memoryStorage() {
  const files = new Set(["salon-media/owner/before-after/foto.jpg"])
  const calls: string[] = []
  const storage: MediaStorage = {
    async copy(fromBucket, path, toBucket) {
      calls.push(`copy:${fromBucket}->${toBucket}`)
      if (!files.has(`${fromBucket}/${path}`)) throw new Error("origem ausente")
      files.add(`${toBucket}/${path}`)
    },
    async remove(bucket, path) {
      calls.push(`remove:${bucket}`)
      files.delete(`${bucket}/${path}`)
    },
    async canRead(bucket, path) {
      calls.push(`read:${bucket}`)
      return files.has(`${bucket}/${path}`)
    },
  }
  return { files, calls, storage }
}

test("publicar copia para o bucket público, confere a leitura e só então remove a original", async () => {
  const media = memoryStorage()
  media.files.delete("salon-media/owner/before-after/foto.jpg")
  media.files.add("salon-private/owner/before-after/foto.jpg")
  const url = "https://exemplo/storage/v1/object/public/salon-private/owner/before-after/foto.jpg"
  const staged = await stageOwnedPhoto(media.storage, url, true)
  assert.match(staged.nextUrl, /\/salon-media\//)
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), true)
  await staged.commit()
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), false)
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), true)
  assert.deepEqual(media.calls, ["copy:salon-private->salon-media", "read:salon-media", "remove:salon-private"])
})

test("retirar da vitrine copia para o bucket privado e mantém a original até confirmar", async () => {
  const media = memoryStorage()
  const url = "https://exemplo/storage/v1/object/public/salon-media/owner/before-after/foto.jpg"
  const staged = await stageOwnedPhoto(media.storage, url, false)
  assert.match(staged.nextUrl, /\/salon-private\//)
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), true)
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), true)
  await staged.commit()
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), false)
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), true)
  assert.deepEqual(media.calls, ["copy:salon-media->salon-private", "read:salon-private", "remove:salon-media"])
})

test("se a cópia não abre, a original permanece", async () => {
  const media = memoryStorage()
  media.storage.canRead = async () => false
  const url = "https://exemplo/storage/v1/object/public/salon-media/owner/before-after/foto.jpg"
  await assert.rejects(() => stageOwnedPhoto(media.storage, url, false), /original foi mantida/)
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), true)
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), false)
})

test("falha ao apagar a imagem pública não confirma e a próxima tentativa conclui", async () => {
  const media = memoryStorage()
  let failOnce = true
  const original = media.storage.remove
  media.storage.remove = async (bucket, path) => {
    if (failOnce && bucket === "salon-media") {
      failOnce = false
      throw new Error("rede")
    }
    await original(bucket, path)
  }
  const url = "https://exemplo/storage/v1/object/public/salon-media/owner/before-after/foto.jpg"
  const staged = await stageOwnedPhoto(media.storage, url, false)
  await assert.rejects(() => staged.commit(), /Tente de novo/)
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), true)
  const again = await stageOwnedPhoto(media.storage, url, false)
  await again.commit()
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), false)
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), true)
})

test("falha ao salvar desfaz a cópia e preserva a original", async () => {
  const media = memoryStorage()
  const url = "https://exemplo/storage/v1/object/public/salon-media/owner/before-after/foto.jpg"
  const staged = await stageOwnedPhoto(media.storage, url, false)
  await staged.rollback()
  assert.equal(media.files.has("salon-media/owner/before-after/foto.jpg"), true)
  assert.equal(media.files.has("salon-private/owner/before-after/foto.jpg"), false)
})

test("um destino preexistente não é apagado ao reverter uma edição", async () => {
  const media = memoryStorage()
  const path = "owner/before-after/foto.jpg"
  media.files.add("salon-private/" + path)
  media.storage.copy = async () => { throw new Error("duplicate") }
  const staged = await stageOwnedPhoto(media.storage, "/salon-media/" + path, false)
  await staged.rollback()
  assert.equal(media.files.size, 2)
})
