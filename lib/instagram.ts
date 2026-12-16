export function instagramHandle(value: string) {
  const raw = value.trim()
  const fromUrl = raw.match(/instagram\.com\/([A-Za-z0-9._]+)/i)
  const name = (fromUrl?.[1] || raw.replace(/^@+/, "")).replace(/[^A-Za-z0-9._]/g, "")
  if (!/^[A-Za-z0-9._]{1,30}$/.test(name)) return ""
  return name
}

export function instagramHref(value: string) {
  const handle = instagramHandle(value)
  return handle ? `https://www.instagram.com/${handle}/` : null
}

export function instagramLabel(value: string) {
  const handle = instagramHandle(value)
  return handle ? `@${handle}` : ""
}
