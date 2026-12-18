// Read-only checks plus unauthenticated calls that must fail before any side effect.
import assert from "node:assert/strict"
const base = "https://saloniza-git-seguranca-lancamento-araujo3.vercel.app"
async function get(path) {
  const response = await fetch(base + path, {redirect:"error", signal: AbortSignal.timeout(30000)})
  assert.equal(response.status,200,path)
  return response
}
const home = await (await get("/")).text()
assert.ok(home.includes("Mais tempo para atender."))
const offered = [...home.matchAll(/href="\/login\?criar=1&amp;plano=(starter|professional|business)"/g)].map(m=>m[1])
assert.ok(offered.length > 0)
assert.equal(new Set(offered).size,offered.length)
assert.ok(home.includes("Comparar todos os recursos"))
const webhook = await fetch(base + "/api/asaas/webhook", {
  method: "POST", headers: { "content-type": "application/json" }, body: "{}",
})
assert.equal(webhook.status, 401, "Webhook sem autorização")
for(const [path,manifest] of [["/admin","admin"],["/app","salon"],["/profissional","pro"]]){
  const response = await get(path)
  const html = await response.text()
  assert.ok(html.includes('rel="manifest" href="/pwa/' + manifest + '.webmanifest"'))
  const data = await (await get("/pwa/"+manifest+".webmanifest")).json()
  assert.deepEqual([data.id,data.start_url,data.scope],[path,path,path])
  const worker = await get(path+"/sw.js")
  assert.equal(worker.headers.get("service-worker-allowed"),path)
  for(const icon of new Set(data.icons.map(i=>i.src))) {
    assert.match(icon,/^\/brand\/[a-z0-9-]+\.png$/)
    assert.match((await get(icon)).headers.get("content-type"),/image\/png/)
  }
  console.log(path,"OK")
}
assert.equal((await (await get("/api/health")).json()).ok,true)
const session=await get("/api/admin/session")
assert.match(session.headers.get("cache-control"),/no-store/)
assert.equal((await session.json()).authenticated,false)
for (const fn of ["admin_dashboard","admin_demo","admin_publish_offer"]) {
  const resp=await fetch(base+"/api/admin/rpc", {method:"POST",headers:{"content-type":"application/json",origin:base},body:JSON.stringify({fn})})
  assert.equal(resp.status,401,fn)
  assert.match(resp.headers.get("cache-control"),/no-store/)
}
console.log("Catálogo",offered.length,"ofertas. Saúde e bloqueio administrativo OK")
