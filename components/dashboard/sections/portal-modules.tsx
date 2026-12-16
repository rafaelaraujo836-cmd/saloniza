"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CharacterFace, CHARACTER_IDS } from "@/lib/characters"
import { sectionHref } from "@/lib/sections"
import { createClient } from "@/lib/supabase/client"
import { supabaseErrorMessage } from "@/lib/supabase/errors"
import { MediaImage } from "@/components/salon/media-image"
import { useSalon } from "@/components/salon/salon-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatBRL, formatShortDate } from "@/lib/format"
import type { Section } from "@/lib/types"

const card = "rounded-xl border border-border bg-card p-5"
const field = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"

function saoPauloDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date)
}

function weekOf(anchor: string) {
  const date = new Date(`${anchor}T12:00:00`)
  const monday = new Date(date)
  monday.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday)
    day.setDate(monday.getDate() + index)
    return day.toISOString().slice(0, 10)
  })
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

const shortcuts: { id: Section; label: string }[] = [
  { id: "schedule", label: "Agenda" },
  { id: "finance", label: "Finanças" },
  { id: "operations", label: "Gestão" },
  { id: "products", label: "Estoque" },
  { id: "tools", label: "Ferramentas" },
  { id: "room", label: "Sala" },
]

export function PortalShortcuts() {
  const router = useRouter()
  return (
    <div className="flex flex-wrap gap-2">
      {shortcuts.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => router.push(sectionHref(item.id))}
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-foreground hover:bg-secondary"
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

type PresenceRow = { employee_id: string; day: string; checked_in_at: string }

export function OperationsSection() {
  const { employees, clients } = useSalon()
  const [rows, setRows] = useState<PresenceRow[]>([])
  const today = saoPauloDay()
  const days = weekOf(today)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("staff_presence")
      .select("employee_id, day, checked_in_at")
      .gte("day", days[0])
      .lte("day", days[6])
      .then(({ data, error }) => {
        if (error) toast.error(supabaseErrorMessage(error))
        else setRows((data || []) as PresenceRow[])
      })
  }, [days[0], days[6]])

  const presentToday = rows.filter((row) => row.day === today).length

  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className="text-base font-semibold">Gestão da equipe</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {employees.length} pessoas na equipe · {clients.length} clientes · {presentToday} presenças hoje.
        </p>
        <div className="mt-4">
          <PortalShortcuts />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          O dono da conta continua com acesso total. No portal da profissional, a agenda permanece. Aprendiz não vê comissão. O financeiro continua só com o dono.
        </p>
      </section>
      <PresenceSection />
    </div>
  )
}

export function PresenceSection() {
  const { employees } = useSalon()
  const [anchor, setAnchor] = useState(() => saoPauloDay())
  const [rows, setRows] = useState<PresenceRow[]>([])
  const days = weekOf(anchor)
  const labels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("staff_presence")
      .select("employee_id, day, checked_in_at")
      .gte("day", days[0])
      .lte("day", days[6])
      .then(({ data, error }) => {
        if (!error) setRows((data || []) as PresenceRow[])
      })
  }, [days[0], days[6]])

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Presença da semana</h2>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setAnchor(addDays(anchor, -7))}>Semana anterior</Button>
          <Button type="button" variant="outline" onClick={() => setAnchor(saoPauloDay())}>Esta semana</Button>
          <Button type="button" variant="outline" onClick={() => setAnchor(addDays(anchor, 7))}>Próxima</Button>
        </div>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Horário de Brasília. A profissional marca presença no portal dela.</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Pessoa</th>
              {days.map((day, index) => (
                <th key={day} className="px-2 py-2 font-medium">{labels[index]} {day.slice(8)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {employees.map((employee) => (
              <tr key={employee.id} className="border-t border-border">
                <td className="py-2 pr-3">{employee.name}</td>
                {days.map((day) => {
                  const hit = rows.find((row) => row.employee_id === employee.id && row.day === day)
                  return <td key={day} className="px-2 py-2">{hit ? "Presente" : "—"}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {employees.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma profissional cadastrada.</p> : null}
      </div>
    </section>
  )
}

export function IntelligenceSection() {
  const { appointments, payments, commissions, clients, employees } = useSalon()
  const [days, setDays] = useState(30)
  const [inactiveDays, setInactiveDays] = useState(30)
  const today = saoPauloDay()
  const start = addDays(today, -days)

  const inPeriod = appointments.filter((item) => item.scheduled_at >= start && item.scheduled_at <= today)
  const paid = payments.filter((item) => item.paid_at >= start && item.paid_at <= today)
  const periodCommissions = commissions.filter((item) => item.earned_at >= start && item.earned_at <= today)
  const ticket = paid.length ? paid.reduce((sum, item) => sum + item.amount, 0) / paid.length : 0

  const byEmployee = employees.map((employee) => ({
    name: employee.name,
    amount: periodCommissions.filter((item) => item.employee_id === employee.id).reduce((sum, item) => sum + item.amount, 0),
  })).filter((item) => item.amount > 0)

  const frequency = useMemo(() => {
    const daily = new Map<string, number>()
    for (const item of inPeriod) daily.set(item.scheduled_at, (daily.get(item.scheduled_at) || 0) + 1)
    return [...daily.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-14)
  }, [inPeriod])

  const inactive = clients.filter((client) => {
    const last = appointments.filter((item) => item.client_id === client.id).map((item) => item.scheduled_at).sort().at(-1)
    if (!last) return true
    return last < addDays(today, -inactiveDays)
  })

  const suggestions = clients.flatMap((client) => {
    const visits = appointments.filter((item) => item.client_id === client.id && item.scheduled_at >= addDays(today, -90))
    if (visits.length < 4) return []
    const names = new Map<string, number>()
    for (const visit of visits) names.set(visit.service_name, (names.get(visit.service_name) || 0) + 1)
    const top = [...names.entries()].sort((a, b) => b[1] - a[1])[0]
    if (!top || top[1] < 3) return []
    return [`${client.name}: repetiu ${top[0]} ${top[1]} vezes em 90 dias. Vale oferecer um plano mensal desse serviço.`]
  }).slice(0, 8)

  function exportInactive() {
    const lines = ["nome,ultimo_atendimento", ...inactive.map((client) => {
      const last = appointments.filter((item) => item.client_id === client.id).map((item) => item.scheduled_at).sort().at(-1) || ""
      return `${client.name.replaceAll(",", " ")},${last}`
    })]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "clientes-sem-retorno.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[7, 30, 90].map((value) => (
          <button key={value} type="button" onClick={() => setDays(value)} className={`rounded-lg px-3 py-1.5 text-sm ${days === value ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground"}`}>
            {value} dias
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <section className={card}><p className="text-sm text-muted-foreground">Atendimentos</p><p className="mt-1 text-2xl font-semibold">{inPeriod.length}</p></section>
        <section className={card}><p className="text-sm text-muted-foreground">Ticket médio</p><p className="mt-1 text-2xl font-semibold">{formatBRL(ticket)}</p></section>
        <section className={card}><p className="text-sm text-muted-foreground">Comissões no período</p><p className="mt-1 text-2xl font-semibold">{formatBRL(periodCommissions.reduce((sum, item) => sum + item.amount, 0))}</p></section>
      </div>
      <section className={card}>
        <h2 className="text-base font-semibold">Comissões por profissional</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {byEmployee.length === 0 ? <li className="text-muted-foreground">Nenhuma comissão nesse período.</li> : byEmployee.map((item) => (
            <li key={item.name} className="flex justify-between gap-3"><span>{item.name}</span><span>{formatBRL(item.amount)}</span></li>
          ))}
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold">Frequência de visitas</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {frequency.length === 0 ? <li className="text-muted-foreground">Sem atendimentos no período.</li> : frequency.map(([day, count]) => (
            <li key={day} className="flex justify-between gap-3"><span>{formatShortDate(day)}</span><span>{count}</span></li>
          ))}
        </ul>
      </section>
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Clientes sem retorno</h2>
          <div className="flex gap-2">
            {[30, 60, 90].map((value) => (
              <button key={value} type="button" onClick={() => setInactiveDays(value)} className={`rounded-lg px-3 py-1.5 text-sm ${inactiveDays === value ? "bg-accent text-accent-foreground" : "bg-secondary"}`}>{value} dias</button>
            ))}
            <Button type="button" variant="outline" onClick={exportInactive}>Exportar CSV</Button>
          </div>
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {inactive.slice(0, 20).map((client) => <li key={client.id}>{client.name}</li>)}
          {inactive.length === 0 ? <li className="text-muted-foreground">Nenhuma cliente nesse filtro.</li> : null}
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold">Sugestão de plano</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {suggestions.length === 0 ? <li className="text-muted-foreground">Ainda não há repetição suficiente para sugerir um plano.</li> : suggestions.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>
    </div>
  )
}

type TaskRow = { id: string; title: string; details: string; column_name: "todo" | "doing" | "done" }
type DocRow = { id: string; title: string; body: string }
type ShotRow = { id: string; image_url: string; caption: string }

export function ToolsSection() {
  const { user, reload } = useSalon()
  const [tasks, setTasks] = useState<TaskRow[]>([])
  const [docs, setDocs] = useState<DocRow[]>([])
  const [shots, setShots] = useState<ShotRow[]>([])
  const [title, setTitle] = useState("")
  const [docTitle, setDocTitle] = useState("")
  const [docBody, setDocBody] = useState("")
  const [caption, setCaption] = useState("")

  async function load() {
    const supabase = createClient()
    const [taskRes, docRes, shotRes] = await Promise.all([
      supabase.from("team_tasks").select("id, title, details, column_name").order("position"),
      supabase.from("team_documents").select("id, title, body").order("created_at", { ascending: false }),
      supabase.from("team_gallery").select("id, image_url, caption").order("created_at", { ascending: false }),
    ])
    if (taskRes.error) toast.error(supabaseErrorMessage(taskRes.error))
    setTasks((taskRes.data || []) as TaskRow[])
    setDocs((docRes.data || []) as DocRow[])
    setShots((shotRes.data || []) as ShotRow[])
  }

  useEffect(() => { void load() }, [])

  async function addTask(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from("team_tasks").insert({ owner_id: user.id, title: title.trim(), column_name: "todo", position: tasks.length })
    if (error) return toast.error(supabaseErrorMessage(error))
    setTitle("")
    await load()
  }

  async function move(task: TaskRow) {
    const next = task.column_name === "todo" ? "doing" : task.column_name === "doing" ? "done" : "todo"
    const supabase = createClient()
    const { error } = await supabase.from("team_tasks").update({ column_name: next }).eq("id", task.id)
    if (error) return toast.error(supabaseErrorMessage(error))
    await load()
  }

  async function addDoc(event: React.FormEvent) {
    event.preventDefault()
    if (!docTitle.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from("team_documents").insert({ owner_id: user.id, title: docTitle.trim(), body: docBody.trim() })
    if (error) return toast.error(supabaseErrorMessage(error))
    setDocTitle("")
    setDocBody("")
    await load()
  }

  async function addShot(file: File | null) {
    if (!file) return
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      toast.error("Envie uma imagem de até 5 MB.")
      return
    }
    const supabase = createClient()
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg"
    const path = `${user.id}/internal/${crypto.randomUUID()}.${ext}`
    const uploaded = await supabase.storage.from("salon-private").upload(path, file, { contentType: file.type })
    if (uploaded.error) return toast.error(supabaseErrorMessage(uploaded.error))
    const image_url = supabase.storage.from("salon-private").getPublicUrl(path).data.publicUrl
    const { error } = await supabase.from("team_gallery").insert({ owner_id: user.id, image_url, caption: caption.trim() })
    if (error) return toast.error(supabaseErrorMessage(error))
    setCaption("")
    await load()
    await reload()
  }

  const columns: TaskRow["column_name"][] = ["todo", "doing", "done"]
  const columnLabel = { todo: "A fazer", doing: "Fazendo", done: "Feito" }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Aqui ficam os recados internos do salão. Nada desta página aparece para a cliente nem entra na agenda.
      </p>
      <section className={card}>
        <h2 className="text-base font-semibold">Tarefas do salão</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use para o que a equipe precisa fazer fora do atendimento: comprar tinta, ligar para a fornecedora, organizar o estoque. A tarefa começa em A fazer. Mover passa para Fazendo e depois para Feito. Mover de novo devolve para A fazer.
        </p>
        <form onSubmit={addTask} className="mt-3 flex gap-2">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: comprar tinta" />
          <Button type="submit">Adicionar</Button>
        </form>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {columns.map((column) => (
            <div key={column} className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium">{columnLabel[column]}</p>
              <ul className="mt-2 space-y-2">
                {tasks.filter((task) => task.column_name === column).map((task) => (
                  <li key={task.id} className="rounded-md bg-secondary/50 px-3 py-2 text-sm">
                    <p>{task.title}</p>
                    <button type="button" className="mt-1 text-xs text-primary" onClick={() => void move(task)}>Mover</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold">Anotações do salão</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Guarde um texto para consultar depois: horário combinado da equipe, regra da casa ou lista de material. Fica só nesta conta.
        </p>
        <form onSubmit={addDoc} className="mt-3 space-y-2">
          <Input value={docTitle} onChange={(event) => setDocTitle(event.target.value)} placeholder="Ex.: horário da equipe" />
          <Textarea value={docBody} onChange={(event) => setDocBody(event.target.value)} placeholder="Escreva a regra, a lista ou o combinado" />
          <Button type="submit">Guardar</Button>
        </form>
        <ul className="mt-4 space-y-3">
          {docs.map((doc) => (
            <li key={doc.id}>
              <p className="text-sm font-medium">{doc.title}</p>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{doc.body}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold">Fotos internas</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Guarde foto de estoque, nota ou referência de cor. A imagem fica só aqui, com até 5 MB. Para a cliente ver uma foto na página de agendamento, use a galeria de antes e depois e marque Publicar na vitrine.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Ex.: estoque de esmaltes" />
          <Input type="file" accept="image/*" onChange={(event) => void addShot(event.target.files?.[0] || null)} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {shots.map((shot) => (
            <figure key={shot.id}>
              <MediaImage src={shot.image_url} alt="" className="aspect-square w-full rounded-lg object-cover" />
              {shot.caption ? <figcaption className="mt-1 text-xs text-muted-foreground">{shot.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
      </section>
    </div>
  )
}

type RoomPerson = { actor: string; display_name: string; character_id: string; x: number; y: number }
type RoomNote = { id: string; actor: string; author_name: string; body: string; recipient_actor: string | null; created_at: string }

export function RoomSection() {
  const { user, salon, employees, reload } = useSalon()
  const [people, setPeople] = useState<RoomPerson[]>([])
  const [notes, setNotes] = useState<RoomNote[]>([])
  const [text, setText] = useState("")
  const [recipient, setRecipient] = useState("")

  async function load() {
    const supabase = createClient()
    const [presence, messages] = await Promise.all([
      supabase.from("room_presence").select("actor, display_name, character_id, x, y"),
      supabase.from("room_messages").select("id, actor, author_name, body, recipient_actor, created_at").order("created_at", { ascending: false }).limit(40),
    ])
    setPeople((presence.data || []) as RoomPerson[])
    setNotes(((messages.data || []) as RoomNote[]).reverse())
  }

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), 4000)
    return () => window.clearInterval(timer)
  }, [])

  async function move(x: number, y: number) {
    const supabase = createClient()
    const { error } = await supabase.from("room_presence").upsert({
      owner_id: user.id,
      actor: "owner",
      display_name: salon.name || "Dono",
      character_id: salon.owner_character_id || "01",
      x,
      y,
      updated_at: new Date().toISOString(),
    }, { onConflict: "owner_id,actor" })
    if (error) return toast.error(supabaseErrorMessage(error))
    await load()
  }

  async function say(event: React.FormEvent) {
    event.preventDefault()
    const body = text.trim().slice(0, 280)
    if (!body) return
    const supabase = createClient()
    const { error } = await supabase.from("room_messages").insert({
      owner_id: user.id,
      actor: "owner",
      author_name: salon.name || "Dono",
      body,
      recipient_actor: recipient || null,
    })
    if (error) return toast.error(supabaseErrorMessage(error))
    setText("")
    await load()
    await reload()
  }

  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className="text-base font-semibold">Sala da equipe</h2>
        <p className="mt-1 text-sm text-muted-foreground">Clique num quadrado para se posicionar. A profissional entra pelo portal dela.</p>
        <div className="mt-4 grid w-full max-w-md grid-cols-8 gap-1">
          {Array.from({ length: 64 }, (_, index) => {
            const x = index % 8
            const y = Math.floor(index / 8)
            const here = people.filter((person) => person.x === x && person.y === y)
            return (
              <button key={index} type="button" onClick={() => void move(x, y)} className="relative flex aspect-square items-center justify-center rounded-sm bg-secondary">
                {here.map((person) => <CharacterFace key={person.actor} id={person.character_id} className="h-5 w-5" />)}
              </button>
            )
          })}
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {people.map((person) => <li key={person.actor}>{person.display_name}</li>)}
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold">Conversa</h2>
        <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-sm">
          {notes.map((note) => (
            <li key={note.id}>
              <span className="font-medium">{note.author_name}</span>
              {note.recipient_actor ? <span className="text-muted-foreground"> · direta</span> : null}
              <span>: {note.body}</span>
            </li>
          ))}
        </ul>
        <form onSubmit={say} className="mt-3 space-y-2">
          <select value={recipient} onChange={(event) => setRecipient(event.target.value)} className={field}>
            <option value="">Canal da equipe</option>
            {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
          </select>
          <div className="flex gap-2">
            <Input value={text} maxLength={280} onChange={(event) => setText(event.target.value)} placeholder="Mensagem" />
            <Button type="submit">Enviar</Button>
          </div>
        </form>
      </section>
    </div>
  )
}

export function ProfileSection() {
  const { user, salon, reload } = useSalon()
  const [character, setCharacter] = useState(salon.owner_character_id || "01")
  const [pending, setPending] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    const supabase = createClient()
    const { error } = await supabase.from("salons").update({ owner_character_id: character }).eq("id", salon.id)
    setPending(false)
    if (error) return toast.error(supabaseErrorMessage(error))
    toast.success("Perfil salvo")
    await reload()
  }

  return (
    <form onSubmit={save} className={`${card} max-w-xl space-y-4`}>
      <h2 className="text-base font-semibold">Seu perfil</h2>
      <p className="text-sm text-muted-foreground">{user.email}</p>
      <p className="text-sm text-muted-foreground">O nome, o endereço e as fotos do salão continuam em Configurações.</p>
      <div>
        <p className="text-sm font-medium">Personagem da sala</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {CHARACTER_IDS.map((id) => (
            <button key={id} type="button" onClick={() => setCharacter(id)} className={`rounded-lg border p-1 ${character === id ? "border-primary" : "border-border"}`}>
              <CharacterFace id={id} className="h-10 w-10" />
            </button>
          ))}
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar personagem"}</Button>
    </form>
  )
}

const DEFAULT_CONFIRM = "Olá, {NOME_DO_CLIENTE}! Seu horário foi confirmado em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nData: {DATA}\nHora: {HORA}\nEndereço: {ENDERECO}"
const DEFAULT_1H = "Olá, {NOME_DO_CLIENTE}! Lembrete: seu horário em {NOME_DO_ESTABELECIMENTO} é daqui a 1 hora.\n\nServiço: {SERVICO}\nData: Hoje\nHora: {HORA}\nEndereço: {ENDERECO}"
const DEFAULT_24 = "Olá, {NOME_DO_CLIENTE}! Amanhã você tem horário em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nData: {DATA}\nHora: {HORA}\nEndereço: {ENDERECO}"
const DEFAULT_AT = "Olá, {NOME_DO_CLIENTE}! Chegou o horário do seu agendamento em {NOME_DO_ESTABELECIMENTO}.\n\nServiço: {SERVICO}\nEndereço: {ENDERECO}"

export function SalonExtras() {
  const { salon, reload } = useSalon()
  const [address, setAddress] = useState(salon.address || "")
  const [highlights, setHighlights] = useState(salon.showcase_highlights || "")
  const [slug, setSlug] = useState(salon.booking_slug || "")
  const [rule, setRule] = useState(salon.completion_rule || "payment")
  const [confirm, setConfirm] = useState(salon.notice_confirm || DEFAULT_CONFIRM)
  const [oneHour, setOneHour] = useState(salon.notice_reminder_1h || DEFAULT_1H)
  const [dayBefore, setDayBefore] = useState(salon.notice_reminder_24h || DEFAULT_24)
  const [atTime, setAtTime] = useState(salon.notice_at_time || DEFAULT_AT)
  const [template24, setTemplate24] = useState(salon.whatsapp_reminder_24h_template || "")
  const [templateAt, setTemplateAt] = useState(salon.whatsapp_at_time_template || "")
  const [linkKind, setLinkKind] = useState<"r" | "f">("r")
  const [linkCode, setLinkCode] = useState("")
  const [linkTarget, setLinkTarget] = useState("/")
  const [links, setLinks] = useState<{ id: string; kind: string; code: string; target: string; hits: number }[]>([])
  const [failures, setFailures] = useState<{ id: string; kind: string; error: string | null; created_at: string }[]>([])
  const [pending, setPending] = useState(false)

  async function loadLinks() {
    const supabase = createClient()
    const [linkRes, failRes] = await Promise.all([
      supabase.from("marketing_links").select("id, kind, code, target, hits").order("created_at", { ascending: false }),
      supabase.from("whatsapp_messages").select("id, kind, error, created_at").not("error", "is", null).order("created_at", { ascending: false }).limit(8),
    ])
    setLinks(linkRes.data || [])
    setFailures((failRes.data || []) as { id: string; kind: string; error: string | null; created_at: string }[])
  }

  useEffect(() => { void loadLinks() }, [])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const nextSlug = slug.trim().toLowerCase()
    if (nextSlug && !/^[a-z0-9]{4,32}$/.test(nextSlug)) {
      toast.error("O endereço público usa de 4 a 32 letras e números.")
      return
    }
    setPending(true)
    const supabase = createClient()
    const { error } = await supabase.from("salons").update({
      address: address.trim(),
      showcase_highlights: highlights.trim(),
      ...(nextSlug ? { booking_slug: nextSlug } : {}),
      completion_rule: rule,
      notice_confirm: confirm.trim() || null,
      notice_reminder_1h: oneHour.trim() || null,
      notice_reminder_24h: dayBefore.trim() || null,
      notice_at_time: atTime.trim() || null,
      whatsapp_reminder_24h_template: template24.trim() || null,
      whatsapp_at_time_template: templateAt.trim() || null,
    }).eq("id", salon.id)
    setPending(false)
    if (error) return toast.error(error.code === "23505" ? "Esse endereço público já está em uso." : supabaseErrorMessage(error))
    toast.success("Dados da vitrine salvos")
    await reload()
  }

  async function addLink(event: React.FormEvent) {
    event.preventDefault()
    const code = linkCode.trim().toLowerCase()
    const target = linkTarget.trim()
    if (!/^[a-z0-9]{3,32}$/.test(code)) return toast.error("O código usa letras e números.")
    if (!target.startsWith("/") && !target.startsWith("https://")) return toast.error("O destino começa com / ou https://")
    const supabase = createClient()
    const { error } = await supabase.from("marketing_links").insert({
      owner_id: salon.owner_id,
      kind: linkKind,
      code,
      target,
    })
    if (error) return toast.error(supabaseErrorMessage(error))
    setLinkCode("")
    await loadLinks()
  }

  return (
    <div className="space-y-6 lg:col-span-2">
      <form onSubmit={save} className={`${card} space-y-4`}>
        <div>
          <h2 className="text-base font-semibold">Vitrine e mensagens</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A confirmação e o lembrete de 1 hora continuam no cartão do WhatsApp Business. Os textos novos entram no lembrete de 24 horas e no aviso na hora.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="salon-address">Endereço</Label>
          <Input id="salon-address" value={address} onChange={(event) => setAddress(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="salon-highlights">Destaques da vitrine</Label>
          <Textarea id="salon-highlights" value={highlights} onChange={(event) => setHighlights(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="salon-slug">Endereço público</Label>
          <Input id="salon-slug" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase())} />
          <p className="text-xs text-muted-foreground">O link atual /agendar continua. /v/endereço abre o mesmo agendamento.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="completion-rule">Quando o atendimento conta como concluído</Label>
          <select id="completion-rule" className={field} value={rule} onChange={(event) => setRule(event.target.value === "manual" ? "manual" : "payment")}>
            <option value="payment">Quando o pagamento é marcado como pago</option>
            <option value="manual">Só quando alguém marca concluído na ficha</option>
          </select>
        </div>
        <NoticeField label="Confirmação" value={confirm} onChange={setConfirm} />
        <NoticeField label="Lembrete de 1 hora" value={oneHour} onChange={setOneHour} />
        <NoticeField label="Lembrete de 24 horas" value={dayBefore} onChange={setDayBefore} />
        <NoticeField label="Na hora do compromisso" value={atTime} onChange={setAtTime} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="tpl-24">Modelo Meta do lembrete de 24 horas</Label>
            <Input id="tpl-24" value={template24} onChange={(event) => setTemplate24(event.target.value)} placeholder="Opcional" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tpl-at">Modelo Meta do aviso na hora</Label>
            <Input id="tpl-at" value={templateAt} onChange={(event) => setTemplateAt(event.target.value)} placeholder="Opcional" />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Sem o nome do modelo aprovado na Meta, o texto sai como mensagem comum e pode ser recusado fora da janela de conversa. A falha fica registrada abaixo.</p>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar vitrine"}</Button>
      </form>
      <section className={card}>
        <h2 className="text-base font-semibold">Links curtos</h2>
        <form onSubmit={addLink} className="mt-3 grid gap-2 sm:grid-cols-4">
          <select className={field} value={linkKind} onChange={(event) => setLinkKind(event.target.value === "f" ? "f" : "r")}>
            <option value="r">/r/código</option>
            <option value="f">/f/id</option>
          </select>
          <Input value={linkCode} onChange={(event) => setLinkCode(event.target.value)} placeholder="código" />
          <Input value={linkTarget} onChange={(event) => setLinkTarget(event.target.value)} placeholder="/agendar ou https://" />
          <Button type="submit">Criar</Button>
        </form>
        <ul className="mt-3 space-y-2 text-sm">
          {links.map((link) => (
            <li key={link.id}>{link.kind === "f" ? `/f/${link.id}` : `/r/${link.code}`} → {link.target} · {link.hits} acessos</li>
          ))}
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold">Falhas de envio</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {failures.length === 0 ? <li className="text-muted-foreground">Nenhuma falha recente.</li> : failures.map((item) => (
            <li key={item.id}>{item.kind}: {item.error}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function NoticeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Textarea value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}
