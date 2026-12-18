export default function AreaLoading() {
  return <main role="status" className="mx-auto max-w-5xl space-y-6 p-6 motion-safe:animate-pulse">
    <span className="sr-only">Carregando…</span>
    <div className="h-7 w-48 rounded-lg bg-muted" />
    <div className="h-32 rounded-xl bg-muted" />
    {[1, 2, 3].map(i => <div key={i} className="h-10 rounded-lg bg-muted" />)}
  </main>
}
