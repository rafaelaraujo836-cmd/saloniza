const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export type CleanImage = {
  bytes: Uint8Array
  type: "image/jpeg" | "image/png" | "image/webp"
  ext: "jpg" | "png" | "webp"
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value)
}

function stripJpeg(bytes: Uint8Array) {
  if (!startsWith(bytes, [0xff, 0xd8])) throw new Error("A imagem não é um JPEG válido.")
  const output: number[] = [0xff, 0xd8]
  let offset = 2
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break
    const marker = bytes[offset + 1]
    if (marker === 0xda) {
      output.push(...bytes.subarray(offset))
      return Uint8Array.from(output)
    }
    if (marker === 0xd9) break
    const length = (bytes[offset + 2] << 8) + bytes[offset + 3]
    if (length < 2 || offset + 2 + length > bytes.length) throw new Error("A imagem JPEG está incompleta.")
    const drop = marker === 0xe1 || marker === 0xfe
    if (!drop) output.push(...bytes.subarray(offset, offset + 2 + length))
    offset += 2 + length
  }
  throw new Error("A imagem JPEG está incompleta.")
}

function stripPng(bytes: Uint8Array) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (!startsWith(bytes, signature)) throw new Error("A imagem não é um PNG válido.")
  const output: number[] = [...signature]
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0)
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    const chunkEnd = offset + 12 + length
    if (chunkEnd > bytes.length) throw new Error("A imagem PNG está incompleta.")
    const drop = type === "tEXt" || type === "iTXt" || type === "zTXt" || type === "eXIf" || type === "tIME"
    if (!drop) output.push(...bytes.subarray(offset, chunkEnd))
    offset = chunkEnd
    if (type === "IEND") return Uint8Array.from(output)
  }
  throw new Error("A imagem PNG está incompleta.")
}

export function sanitizeImageBytes(bytes: Uint8Array, declaredType = "") {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("A foto precisa ter no máximo 5 MB.")
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { bytes: stripJpeg(bytes), type: "image/jpeg", ext: "jpg" } satisfies CleanImage
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) {
    return { bytes: stripPng(bytes), type: "image/png", ext: "png" } satisfies CleanImage
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes.length > 12 &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return { bytes, type: "image/webp", ext: "webp" } satisfies CleanImage
  }
  if (declaredType) throw new Error("Envie a foto em JPG, PNG ou WebP.")
  throw new Error("Envie a foto em JPG, PNG ou WebP.")
}

export async function sanitizeImageFile(file: File) {
  if (!file.type.startsWith("image/") && file.size > 0) {
    throw new Error("Envie um arquivo de imagem.")
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  return sanitizeImageBytes(bytes, file.type)
}
