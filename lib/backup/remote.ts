import {
  SECRET_TABLES,
  assertIsolatedProject,
  hashBytes,
  sealTable,
  type Snapshot,
  type StorageDump,
  type TableDump,
} from "./snapshot"

const TABLE_ORDER = [
  "salons",
  "employees",
  "services",
  "clients",
  "service_appointments",
  "client_payments",
  "incomes",
  "expenses",
  "products",
]

const MAX_OBJECT_BYTES = 20 * 1024 * 1024

type Options = {
  url: string
  key: string
  tables: string[]
  buckets: string[]
  full: boolean
}

function authHeaders(key: string) {
  return { apikey: key, Authorization: `Bearer ${key}` }
}

async function readOk(response: Response, label: string) {
  if (!response.ok) throw new Error(`${label} respondeu ${response.status}.`)
}

export async function exportSnapshot(options: Options, guard: (url: string) => void = assertIsolatedProject): Promise<Snapshot> {
  guard(options.url)
  if (options.full && !isPrivileged(options.key)) {
    throw new Error("Cópia integral requer acesso de serviço no laboratório. Uma chave pública pode devolver tabelas vazias.")
  }
  const tables = options.tables.length > 0 ? options.tables : options.full ? await discoverTables(options) : []
  if (tables.length === 0) throw new Error("Informe BACKUP_TABLES ou BACKUP_SCOPE=full.")
  const buckets = options.buckets.length > 0 ? options.buckets : options.full ? await discoverBuckets(options) : []
  const dumped: TableDump[] = []
  for (const name of orderTables(tables)) {
    if (SECRET_TABLES.includes(name)) continue
    dumped.push(await fetchTable(options, name))
  }
  const objects: StorageDump[] = []
  for (const bucket of buckets) {
    for (const path of await listObjects(options, bucket, "")) {
      objects.push(await downloadObject(options, bucket, path))
    }
  }
  return {
    createdAt: new Date().toISOString(),
    tables: dumped,
    objects,
    excluded: [
      ...SECRET_TABLES,
      "auth.users",
      "auth.identities",
      "auth.mfa_factors",
      "vault.secrets",
      "private.*",
      "schema.functions",
      "schema.policies",
      "schema.triggers",
      "schema.extensions",
    ],
  }
}

export async function applySnapshot(options: Options, snapshot: Snapshot, guard: (url: string) => void = assertIsolatedProject) {
  guard(options.url)
  let pending = snapshot.tables.map((table) => ({ table, status: "" }))
  for (let pass = 0; pass < 3 && pending.length > 0; pass += 1) {
    const retry: Array<{ table: TableDump; status: string }> = []
    for (const item of pending) {
      const status = await upsertTable(options, item.table)
      if (!status.startsWith("2")) retry.push({ table: item.table, status })
    }
    if (retry.length === pending.length) {
      pending = retry
      break
    }
    pending = retry
  }
  if (pending.length > 0) {
    throw new Error(`Não foi possível restaurar ${pending.map((item) => `${item.table.name} (${item.status})`).join(", ")}.`)
  }
  for (const object of snapshot.objects) {
    await uploadObject(options, object)
    await expectObject(options, object)
  }
}

async function discoverTables(options: Options) {
  const response = await fetch(`${options.url}/rest/v1/`, {
    headers: { ...authHeaders(options.key), Accept: "application/openapi+json" },
    signal: AbortSignal.timeout(20000),
  })
  await readOk(response, "A listagem de tabelas")
  const spec = (await response.json()) as { paths?: Record<string, unknown> }
  return Object.keys(spec.paths || {})
    .map((path) => path.replace(/^\//, ""))
    .filter((name) => name && !name.includes("/") && !name.startsWith("rpc/"))
}

async function discoverBuckets(options: Options) {
  const response = await fetch(`${options.url}/storage/v1/bucket`, {
    headers: authHeaders(options.key),
    signal: AbortSignal.timeout(20000),
  })
  await readOk(response, "A listagem de arquivos")
  const buckets = (await response.json()) as Array<{ name?: string }>
  return buckets.map((bucket) => bucket.name).filter((name): name is string => Boolean(name))
}

export function parseContentRange(header: string | null) {
  if (!header) return null
  const match = /(?:items\s+)?(\d+)-(\d+)\/(\d+|\*)/i.exec(header.trim())
  if (!match) return null
  return {
    start: Number(match[1]),
    end: Number(match[2]),
    total: match[3] === "*" ? null : Number(match[3]),
  }
}

async function fetchTable(options: Options, name: string): Promise<TableDump> {
  const rows: Record<string, unknown>[] = []
  let offset = 0
  for (;;) {
    const response = await fetch(`${options.url}/rest/v1/${encodeURIComponent(name)}?select=*`, {
      headers: {
        ...authHeaders(options.key),
        Accept: "application/json",
        Prefer: "count=exact",
        Range: `${offset}-${offset + 999}`,
      },
      signal: AbortSignal.timeout(30000),
    })
    if (response.status === 416) break
    await readOk(response, `A tabela ${name}`)
    const page = (await response.json()) as Record<string, unknown>[]
    if (!Array.isArray(page)) throw new Error(`A tabela ${name} não retornou linhas.`)
    rows.push(...page)
    const range = parseContentRange(response.headers.get("content-range"))
    if (range?.total !== null && range?.total !== undefined) {
      if (rows.length >= range.total) break
      if (page.length === 0) throw new Error(`A tabela ${name} interrompeu a paginação antes do total informado.`)
      offset = range.end + 1
      continue
    }
    if (page.length < 1000) break
    offset += page.length
  }
  return sealTable(name, rows)
}

async function listObjects(options: Options, bucket: string, prefix: string): Promise<string[]> {
  const paths: string[] = []
  let offset = 0
  for (;;) {
    const response = await fetch(`${options.url}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
      method: "POST",
      headers: { ...authHeaders(options.key), "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: "name", order: "asc" } }),
      signal: AbortSignal.timeout(20000),
    })
    await readOk(response, `O bucket ${bucket}`)
    const page = (await response.json()) as Array<{ name: string; id: string | null }>
    for (const item of page) {
      const path = `${prefix}${item.name}`
      if (item.id) paths.push(path)
      else paths.push(...(await listObjects(options, bucket, `${path}/`)))
    }
    if (page.length < 100) break
    offset += 100
  }
  return paths
}

async function downloadObject(options: Options, bucket: string, path: string): Promise<StorageDump> {
  const response = await fetch(objectUrl(options.url, bucket, path), {
    headers: authHeaders(options.key),
    signal: AbortSignal.timeout(30000),
  })
  await readOk(response, `O arquivo ${bucket}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length > MAX_OBJECT_BYTES) throw new Error(`O arquivo ${bucket}/${path} passa de 20 MB.`)
  return {
    bucket,
    path,
    contentType: response.headers.get("content-type") || "application/octet-stream",
    sha256: hashBytes(bytes),
    base64: bytes.toString("base64"),
  }
}

async function upsertTable(options: Options, table: TableDump) {
  if (table.rows.length === 0) return "201"
  const response = await fetch(`${options.url}/rest/v1/${encodeURIComponent(table.name)}?on_conflict=id`, {
    method: "POST",
    headers: {
      ...authHeaders(options.key),
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(table.rows),
    signal: AbortSignal.timeout(30000),
  })
  if (response.ok) return String(response.status)
  let code = ""
  try {
    const json = (await response.json()) as { code?: string }
    code = json.code || ""
  } catch {
    code = ""
  }
  return code ? `${response.status} ${code}` : String(response.status)
}

async function uploadObject(options: Options, object: StorageDump) {
  const bytes = Buffer.from(object.base64, "base64")
  const response = await fetch(objectUrl(options.url, object.bucket, object.path), {
    method: "POST",
    headers: {
      ...authHeaders(options.key),
      "Content-Type": object.contentType,
      "x-upsert": "true",
    },
    body: bytes,
    signal: AbortSignal.timeout(30000),
  })
  await readOk(response, `A restauração do arquivo ${object.bucket}`)
}

async function expectObject(options: Options, object: StorageDump) {
  const restored = await downloadObject(options, object.bucket, object.path)
  if (restored.sha256 !== object.sha256) throw new Error(`O arquivo restaurado ${object.bucket}/${object.path} não confere.`)
}

function objectUrl(url: string, bucket: string, path: string) {
  const encoded = path.split("/").map((part) => encodeURIComponent(part)).join("/")
  return `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`
}

function orderTables(names: string[]) {
  const unique = [...new Set(names)]
  return unique.sort((a, b) => {
    const ai = TABLE_ORDER.indexOf(a)
    const bi = TABLE_ORDER.indexOf(b)
    const left = ai === -1 ? 100 + unique.indexOf(a) : ai
    const right = bi === -1 ? 100 + unique.indexOf(b) : bi
    return left - right
  })
}

function isPrivileged(key: string) {
  if (key.startsWith("sb_secret_")) return true
  try {
    return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role === "service_role"
  } catch { return false }
}

export function isPrivilegedBackupKey(key: string) {
  return isPrivileged(key)
}
