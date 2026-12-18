"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import type { SupabaseClient, User } from "@supabase/supabase-js"
import { isPastStart, isSlotFree, normalizeDayHours } from "@/lib/booking"
import { commissionShare } from "@/lib/commission"
import { planAccessFromFeatures, planLabel, parseCatalog, type AccountBlock, type CatalogPlan, type PlatformSupport } from "@/lib/plan-access"
import type { SubscriptionPlanId } from "@/lib/subscription-plans"
import { attendedEmployeeId } from "@/lib/service-staff"
import { sanitizeImageFile } from "@/lib/security/image"
import { stageSupabasePhoto } from "@/lib/stage-photo"
import { createClient } from "@/lib/supabase/client"
import { rememberLocalAppointment } from "@/lib/local-appointment"
import { supabaseErrorMessage } from "@/lib/supabase/errors"
import { getSupabaseEnv } from "@/lib/supabase/env"
import { applyTheme, clearAccountTheme, rememberAccountTheme, type SalonTheme } from "@/lib/theme"
import type {
  Client,
  Employee,
  EmployeeCommission,
  Expense,
  Income,
  RecurringExpense,
  Payment,
  Product,
  ProductSale,
  ProductStockEntry,
  DayHours,
  Salon,
  SalonService,
  ServiceAppointment,
  BeforeAfterCase,
} from "@/lib/types"

type EmployeeInput = {
  name: string
  cpf: string
  phone: string
  salary: number
  pay_type: "salary" | "commission" | "both"
  commission_scope: "general" | "per_service"
  commission_percent: number | null
  tag: string
  email: string
  role: Employee["role"]
  character_id: string
  showcase_highlight: boolean
  showcase_tags: string[]
}

type ClientInput = {
  name: string
  cpf: string
  phone: string
  email: string
  tag: string
  notes: string
  message_channel: Client["message_channel"]
  tags: string[]
  message_opt_out: boolean
}

type ServiceInput = {
  name: string
  price: number
  duration_minutes: number
  employee_ids: string[]
  commission_percent: number | null
}

type PaymentInput = {
  client_id: string
  service_id: string | null
  service_name: string
  amount: number
  paid_at: string
  payment_method?: string | null
}

type ExpenseInput = {
  name: string
  amount: number
  spent_at: string
}

type RecurringExpenseInput = {
  name: string
  amount: number
  due_day: number
  starts_at: string
}

type IncomeInput = {
  name: string
  amount: number
  received_at: string
}

type ProductInput = {
  name: string
  description: string
  quantity: number
  cost_price: number
  sale_price: number
  count_cost: boolean
  count_revenue: boolean
  count_profit: boolean
  show_public: boolean
  entered_at: string
}

type ProductSaleInput = {
  quantity: number
  sold_at: string
}

type AppointmentInput = {
  client_id: string
  service_id: string | null
  service_name: string
  scheduled_at: string
  starts_at: string
  duration_minutes: number
  employee_id: string | null
  notes: string
}

type BookingSettingsInput = {
  booking_enabled: boolean
  opens_at: string
  closes_at: string
  open_days: number[]
  day_hours: DayHours[]
  booking_slug?: string
}

type BeforeAfterInput = {
  client_id: string
  service_id: string | null
  service_name: string
  notes: string
  captured_at: string
}

type SalonInput = {
  name: string
  document_type: "cpf" | "cnpj" | null
  document: string
  whatsapp: string
}

function ensureAppointmentFree(list: ServiceAppointment[], input: AppointmentInput, ignoreId?: string) {
  const blocks = list
    .filter((item) => item.scheduled_at === input.scheduled_at && item.id !== ignoreId)
    .map((item) => ({
      employeeId: item.employee_id,
      startsAt: item.starts_at,
      durationMinutes: item.duration_minutes,
    }))
  if (!isSlotFree(blocks, input.employee_id, input.starts_at, input.duration_minutes)) {
    throw new Error("Esse horário cruza com outro atendimento dessa profissional.")
  }
  if (!isPastStart(input.scheduled_at, input.starts_at)) return
  const current = ignoreId ? list.find((item) => item.id === ignoreId) : undefined
  const sameTime =
    current &&
    current.scheduled_at === input.scheduled_at &&
    current.starts_at.slice(0, 5) === input.starts_at.slice(0, 5)
  if (!sameTime) throw new Error("Esse horário já passou.")
}

type SalonContextValue = {
  user: User
  salon: Salon
  employees: Employee[]
  clients: Client[]
  services: SalonService[]
  payments: Payment[]
  expenses: Expense[]
  recurringExpenses: RecurringExpense[]
  incomes: Income[]
  recurringIncomes: RecurringExpense[]
  products: Product[]
  productSales: ProductSale[]
  productStock: ProductStockEntry[]
  appointments: ServiceAppointment[]
  commissions: EmployeeCommission[]
  beforeAfterCases: BeforeAfterCase[]
  search: string
  setSearch: (value: string) => void
  reload: () => Promise<void>
  saveSalon: (input: SalonInput, photo: File | null, removePhoto?: boolean, cover?: File | null, removeCover?: boolean) => Promise<void>
  saveTheme: (theme: SalonTheme) => Promise<void>
  saveBookingSettings: (input: BookingSettingsInput) => Promise<void>
  saveBookingMessage: (message: string) => Promise<void>
  startSubscriptionCheckout: (plan: SubscriptionPlanId) => Promise<{ url?: string; already?: boolean; paid?: boolean }>
  confirmSubscriptionPayment: () => Promise<boolean>
  cancelSubscription: () => Promise<void>
  access: ReturnType<typeof planAccessFromFeatures>
  catalog: CatalogPlan[]
  support: PlatformSupport
  accountBlocked: AccountBlock
  trialEndsAt: string | null
  saveWhatsAppSettings: (input: {
    enabled: boolean
    phoneNumberId: string
    accessToken: string
    confirmTemplate: string
    reminderTemplate: string
    noticeConfirm: string
    noticeReminder1h: string
    noticeReminder24h: string
    noticeAtTime: string
    reminder24hTemplate: string
    atTimeTemplate: string
  }) => Promise<void>
  createEmployee: (input: EmployeeInput, photo: File | null) => Promise<void>
  updateEmployee: (id: string, input: EmployeeInput, photo: File | null) => Promise<void>
  deleteEmployee: (id: string) => Promise<void>
  createClient: (input: ClientInput, photo: File | null) => Promise<void>
  updateClient: (id: string, input: ClientInput, photo: File | null) => Promise<void>
  deleteClient: (id: string) => Promise<void>
  createService: (input: ServiceInput, photo: File | null) => Promise<void>
  updateService: (id: string, input: ServiceInput, photo: File | null) => Promise<void>
  deleteService: (id: string) => Promise<void>
  addPayment: (input: PaymentInput) => Promise<void>
  settleAppointmentPayment: (id: string, paid: boolean) => Promise<{ employeeName: string | null; commissionAmount: number | null }>
  recordClientPayment: (input: {
    name: string
    phone: string
    service_id: string | null
    service_name: string
    amount: number
    paid_at: string
    payment_method?: string | null
  }) => Promise<void>
  deletePayment: (id: string) => Promise<void>
  addExpense: (input: ExpenseInput) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  addRecurringExpense: (input: RecurringExpenseInput) => Promise<void>
  deleteRecurringExpense: (id: string) => Promise<void>
  addIncome: (input: IncomeInput) => Promise<void>
  deleteIncome: (id: string) => Promise<void>
  addRecurringIncome: (input: RecurringExpenseInput) => Promise<void>
  deleteRecurringIncome: (id: string) => Promise<void>
  createProduct: (input: ProductInput, photo: File | null) => Promise<void>
  updateProduct: (id: string, input: ProductInput, photo: File | null) => Promise<void>
  deleteProduct: (id: string) => Promise<void>
  sellProduct: (id: string, input: ProductSaleInput) => Promise<void>
  createAppointment: (input: AppointmentInput) => Promise<void>
  updateAppointment: (id: string, input: AppointmentInput) => Promise<void>
  deleteAppointment: (id: string) => Promise<void>
  setVisitStatus: (id: string, status: ServiceAppointment["visit_status"]) => Promise<void>
  createBeforeAfter: (input: BeforeAfterInput, before: File, after: File) => Promise<void>
  updateBeforeAfter: (id: string, input: BeforeAfterInput, before: File | null, after: File | null) => Promise<void>
  deleteBeforeAfter: (id: string) => Promise<void>
  signOut: () => Promise<void>
}

const SalonContext = createContext<SalonContextValue | null>(null)

function asNumber(value: unknown) {
  return Number(value || 0)
}

const publicPhotoFolders = new Set(["salon", "cover", "employees", "services"])

async function loadSalonRow(client: SupabaseClient, userId: string) {
  const fromView = await client.from("salons_client").select("*").eq("owner_id", userId).maybeSingle()
  if (!fromView.error) return fromView
  if (!/salons_client|schema cache|could not find the table/i.test(fromView.error.message || "")) return fromView
  const fromTable = await client.from("salons").select("*").eq("owner_id", userId).maybeSingle()
  if (fromTable.data && typeof fromTable.data === "object") {
    const row = fromTable.data as { whatsapp_access_token?: string | null; whatsapp_token_configured?: boolean }
    row.whatsapp_token_configured = row.whatsapp_token_configured || Boolean(row.whatsapp_access_token)
    row.whatsapp_access_token = null
  }
  return fromTable
}

async function uploadPhoto(supabase: SupabaseClient, userId: string, folder: string, file: File) {
  const clean = await sanitizeImageFile(file)
  const path = `${userId}/${folder}/${crypto.randomUUID()}.${clean.ext}`
  const bucket = publicPhotoFolders.has(folder) ? "salon-media" : "salon-private"
  const { error } = await supabase.storage.from(bucket).upload(path, clean.bytes, {
    contentType: clean.type,
    upsert: false,
  })
  if (error) throw new Error(supabaseErrorMessage(error))
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

async function saveWithPhoto(
  supabase: SupabaseClient,
  url: string | null,
  visible: boolean,
  save: (photoUrl: string | null) => Promise<void>,
) {
  if (!url) {
    await save(null)
    return
  }
  const staged = await stageSupabasePhoto(supabase, url, visible)
  try {
    await save(staged.nextUrl)
  } catch (error) {
    await staged.rollback()
    throw error
  }
  await staged.commit()
}

function SetupScreen() {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-card border border-border rounded-xl p-6 space-y-4">
        <h1 className="text-xl font-semibold">Conecte o Supabase</h1>
        <p className="text-sm text-muted-foreground">
          Crie o arquivo <span className="text-foreground">.env.local</span> na pasta do projeto com a URL e a chave pública do seu projeto. O modelo está em{" "}
          <span className="text-foreground">supabase/env.local.example</span>.
        </p>
        <pre className="text-xs bg-secondary rounded-lg p-4 overflow-auto text-foreground">{`NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sua_chave_publica`}</pre>
        <p className="text-sm text-muted-foreground">
          Depois, no SQL Editor do Supabase, execute{" "}
          <span className="text-foreground">supabase/migrations/20261117214500_salon_platform.sql</span> e reinicie o servidor.
        </p>
      </div>
    </div>
  )
}

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
      <p className="text-sm text-muted-foreground">Carregando o salão...</p>
    </div>
  )
}

export function SalonProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [salon, setSalon] = useState<Salon | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [services, setServices] = useState<SalonService[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpense[]>([])
  const [incomes, setIncomes] = useState<Income[]>([])
  const [recurringIncomes, setRecurringIncomes] = useState<RecurringExpense[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [productSales, setProductSales] = useState<ProductSale[]>([])
  const [productStock, setProductStock] = useState<ProductStockEntry[]>([])
  const [appointments, setAppointments] = useState<ServiceAppointment[]>([])
  const [commissions, setCommissions] = useState<EmployeeCommission[]>([])
  const [beforeAfterCases, setBeforeAfterCases] = useState<BeforeAfterCase[]>([])
  const [search, setSearch] = useState("")
  const [featureIds, setFeatureIds] = useState<string[] | null>(null)
  const [catalog, setCatalog] = useState<CatalogPlan[]>([])
  const [support, setSupport] = useState<PlatformSupport>({ owner_name: "", company_name: "", phone: "", email: "" })
  const [accountBlocked, setAccountBlocked] = useState<AccountBlock>(null)
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const leavingRef = useRef(false)

  const load = useCallback(async (client: SupabaseClient, userId: string) => {
    const [salonRes, employeesRes, clientsRes, servicesRes, staffRes, paymentsRes, expensesRes, recurringRes, incomesRes, recurringIncomesRes, productsRes, salesRes, stockRes, appointmentsRes, commissionsRes, beforeAfterRes] = await Promise.all([
      loadSalonRow(client, userId),
      client.from("employees").select("*").order("name"),
      client.from("clients").select("*").order("name"),
      client.from("services").select("*").order("name"),
      client.from("service_employees").select("service_id, employee_id"),
      client.from("client_payments").select("*").order("created_at", { ascending: false }),
      client.from("expenses").select("*").order("spent_at", { ascending: false }),
      client.from("recurring_expenses").select("*").order("created_at", { ascending: false }),
      client.from("incomes").select("*").order("received_at", { ascending: false }),
      client.from("recurring_incomes").select("*").order("created_at", { ascending: false }),
      client.from("products").select("*").order("name"),
      client.from("product_sales").select("*").order("sold_at", { ascending: false }),
      client.from("product_stock_entries").select("*").order("entered_at", { ascending: false }),
      client.from("service_appointments").select("*").order("scheduled_at", { ascending: true }),
      client.from("employee_commissions").select("*").order("earned_at", { ascending: false }),
      client.from("before_after_cases").select("*").order("captured_at", { ascending: false }),
    ])

    const firstError =
      salonRes.error ||
      employeesRes.error ||
      clientsRes.error ||
      servicesRes.error ||
      staffRes.error ||
      paymentsRes.error ||
      expensesRes.error ||
      recurringRes.error ||
      incomesRes.error ||
      recurringIncomesRes.error ||
      productsRes.error ||
      salesRes.error ||
      stockRes.error ||
      appointmentsRes.error ||
      commissionsRes.error ||
      beforeAfterRes.error

    if (firstError) {
      setError(supabaseErrorMessage(firstError))
      return
    }

    let salonRow = salonRes.data as Salon | null
    if (!salonRow) {
      const created = await client
        .from("salons")
        .insert({ owner_id: userId, name: "Meu salão" })
        .select("*")
        .single()
      if (created.error) {
        setError(supabaseErrorMessage(created.error))
        return
      }
      salonRow = created.data as Salon
    }

    setError(null)
    const opensAt = String(salonRow.opens_at || "09:00").slice(0, 5)
    const closesAt = String(salonRow.closes_at || "19:00").slice(0, 5)
    const openDays = Array.isArray(salonRow.open_days) && salonRow.open_days.length ? salonRow.open_days.map(Number) : [0, 1, 2, 3, 4, 5, 6]
    setSalon({
      ...salonRow,
      booking_slug: salonRow.booking_slug || null,
      booking_enabled: salonRow.booking_enabled !== false,
      opens_at: opensAt,
      closes_at: closesAt,
      slot_minutes: Number(salonRow.slot_minutes) || 30,
      open_days: openDays,
      day_hours: normalizeDayHours(salonRow.day_hours, opensAt, closesAt, openDays),
      whatsapp_notify_enabled: salonRow.whatsapp_notify_enabled === true,
      whatsapp_phone_number_id: salonRow.whatsapp_phone_number_id || null,
      whatsapp_token_configured: salonRow.whatsapp_token_configured === true || Boolean(salonRow.whatsapp_access_token),
      whatsapp_access_token: null,
      whatsapp_confirm_template: salonRow.whatsapp_confirm_template || null,
      whatsapp_reminder_template: salonRow.whatsapp_reminder_template || null,
      whatsapp_booking_message: salonRow.whatsapp_booking_message || null,
      subscription_plan: salonRow.subscription_plan === "professional" || salonRow.subscription_plan === "business" ? salonRow.subscription_plan : "starter",
      subscription_active: salonRow.subscription_active !== false,
      subscription_cancelled_at: salonRow.subscription_cancelled_at || null,
      asaas_subscription_id: salonRow.asaas_subscription_id || null,
      asaas_pending_subscription_id: salonRow.asaas_pending_subscription_id || null,
      loyalty_goal: Number(salonRow.loyalty_goal) >= 2 ? Number(salonRow.loyalty_goal) : 10,
      theme: salonRow.theme === "dark" ? "dark" : "light",
      address: salonRow.address || "",
      showcase_highlights: salonRow.showcase_highlights || "",
      completion_rule: salonRow.completion_rule === "manual" ? "manual" : "payment",
      owner_character_id: /^\d{2}$/.test(salonRow.owner_character_id || "") ? salonRow.owner_character_id : "01",
      notice_confirm: salonRow.notice_confirm || null,
      notice_reminder_1h: salonRow.notice_reminder_1h || null,
      notice_reminder_24h: salonRow.notice_reminder_24h || null,
      notice_at_time: salonRow.notice_at_time || null,
      whatsapp_reminder_24h_template: salonRow.whatsapp_reminder_24h_template || null,
      whatsapp_at_time_template: salonRow.whatsapp_at_time_template || null,
    })
    const theme: SalonTheme = salonRow.theme === "dark" ? "dark" : "light"
    applyTheme(theme)
    rememberAccountTheme(theme)
    setEmployees((employeesRes.data || []).map((row) => ({
      ...row,
      salary: asNumber(row.salary),
      pay_type: row.pay_type === "commission" || row.pay_type === "both" ? row.pay_type : "salary",
      commission_scope: row.commission_scope === "per_service" ? "per_service" : "general",
      commission_percent: row.commission_percent == null ? null : asNumber(row.commission_percent),
      email: row.email || null,
      portal_slug: row.portal_slug || null,
      portal_enabled: row.portal_enabled, portal_agenda: row.portal_agenda,
      portal_phone: row.portal_phone, portal_commissions: row.portal_commissions,
      role: row.role === "manager" || row.role === "sub_manager" || row.role === "moderator" || row.role === "apprentice" ? row.role : "employee",
      character_id: /^(0[1-9]|1[0-2])$/.test(row.character_id || "") ? row.character_id : "01",
      showcase_highlight: row.showcase_highlight === true,
      showcase_tags: Array.isArray(row.showcase_tags) ? row.showcase_tags.filter((item: unknown) => typeof item === "string") : [],
    })))
    setClients((clientsRes.data || []).map((row) => ({
      ...row,
      email: row.email || null,
      listed: row.listed !== false,
      notes: row.notes || "",
      message_channel: row.message_channel === "phone" || row.message_channel === "email" ? row.message_channel : "whatsapp",
      tags: Array.isArray(row.tags) ? row.tags.filter((item: unknown) => typeof item === "string") : [],
      message_opt_out: row.message_opt_out === true,
    })))
    const staffByService = new Map<string, string[]>()
    for (const link of staffRes.data || []) {
      const current = staffByService.get(link.service_id) || []
      current.push(link.employee_id)
      staffByService.set(link.service_id, current)
    }
    setServices((servicesRes.data || []).map((row) => {
      const linked = staffByService.get(row.id) || []
      const employee_ids = linked.length > 0 ? linked : row.employee_id ? [row.employee_id] : []
      return {
        ...row,
        price: asNumber(row.price),
        employee_id: employee_ids.length === 1 ? employee_ids[0] : null,
        employee_ids,
        commission_percent: row.commission_percent == null ? null : asNumber(row.commission_percent),
      }
    }))
    setPayments((paymentsRes.data || []).map((row) => ({
      ...row,
      amount: asNumber(row.amount),
      payment_method: row.payment_method || null,
      appointment_id: row.appointment_id || null,
    })))
    setExpenses((expensesRes.data || []).map((row) => ({ ...row, amount: asNumber(row.amount) })))
    setRecurringExpenses((recurringRes.data || []).map((row) => ({
      ...row,
      amount: asNumber(row.amount),
      due_day: asNumber(row.due_day),
    })))
    setIncomes((incomesRes.data || []).map((row) => ({ ...row, amount: asNumber(row.amount) })))
    setRecurringIncomes((recurringIncomesRes.data || []).map((row) => ({
      ...row,
      amount: asNumber(row.amount),
      due_day: asNumber(row.due_day),
    })))
    setProducts((productsRes.data || []).map((row) => ({
      ...row,
      description: row.description || "",
      quantity: asNumber(row.quantity),
      cost_price: asNumber(row.cost_price),
      sale_price: asNumber(row.sale_price),
      count_cost: Boolean(row.count_cost),
      count_revenue: Boolean(row.count_revenue),
      count_profit: Boolean(row.count_profit),
      show_public: row.show_public === true,
    })))
    setProductSales((salesRes.data || []).map((row) => ({
      ...row,
      quantity: asNumber(row.quantity),
      unit_cost: asNumber(row.unit_cost),
      unit_price: asNumber(row.unit_price),
    })))
    setProductStock((stockRes.data || []).map((row) => ({
      ...row,
      quantity: asNumber(row.quantity),
      unit_cost: asNumber(row.unit_cost),
    })))
    setAppointments((appointmentsRes.data || []).map((row) => ({
      ...row,
      notes: row.notes || "",
      starts_at: String(row.starts_at || "09:00").slice(0, 5),
      duration_minutes: asNumber(row.duration_minutes) || 60,
      employee_id: row.employee_id || null,
      payment_status: row.payment_status === "paid" || row.payment_status === "unpaid" ? row.payment_status : "pending",
      visit_status: row.visit_status === "completed" || row.visit_status === "cancelled" ? row.visit_status : "scheduled",
    })))
    setCommissions((commissionsRes.data || []).map((row) => ({
      ...row,
      base_amount: asNumber(row.base_amount),
      percent: asNumber(row.percent),
      amount: asNumber(row.amount),
    })))
    setBeforeAfterCases(
      (beforeAfterRes.data || []).map((row) => ({
        ...row,
        service_name: row.service_name || row.tag || row.title || "",
        notes: row.notes || "",
        show_public: row.show_public === true,
      })),
    )
    const gateRes = await client.rpc("current_salon_gate")
    if (!gateRes.error && gateRes.data) {
      const gate = gateRes.data as { demo?: string; employee_limit?: number | null; client_limit?: number | null; feature_ids?: unknown; catalog?: unknown; support?: Record<string, unknown>; blocked?: unknown; trial_ends_at?: unknown }
      setFeatureIds(Array.isArray(gate.feature_ids) ? gate.feature_ids.filter((id): id is string => typeof id === "string") : [])
      setCatalog(parseCatalog(gate.catalog))
      setSalon(current => current ? { ...current, demo: gate.demo, employee_limit: gate.employee_limit, client_limit: gate.client_limit } : current)
      const info = gate.support || {}
      setSupport({
        owner_name: String(info.owner_name || ""),
        company_name: String(info.company_name || ""),
        phone: String(info.phone || ""),
        email: String(info.email || ""),
      })
      setAccountBlocked(gate.blocked === "inactive" || gate.blocked === "subscription" ? gate.blocked : null)
      setTrialEndsAt(typeof gate.trial_ends_at === "string" ? gate.trial_ends_at : null)
    }
    const referralCode = window.localStorage.getItem("saloniza-referral")
    if (referralCode) {
      const claimed = await client.rpc("claim_referral", { p_code: referralCode })
      if (!claimed.error) window.localStorage.removeItem("saloniza-referral")
    }
  }, [])

  useEffect(() => {
    if (!getSupabaseEnv()) {
      setLoading(false)
      return
    }

    const client = createClient()
    setSupabase(client)

    let active = true

    client.auth.getUser().then(async ({ data, error: authError }) => {
      if (!active) return
      if (authError || !data.user) {
        router.replace("/login")
        return
      }
      setUser(data.user)
      await load(client, data.user.id)
      if (active) setLoading(false)
    })

    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      if (!session && !leavingRef.current) router.replace("/login")
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [load, router])

  useEffect(() => {
    if (!supabase || !user) return
    const pull = () => {
      void load(supabase, user.id)
    }
    const timer = window.setInterval(pull, 20_000)
    window.addEventListener("focus", pull)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", pull)
    }
  }, [load, supabase, user])

  const requireClient = useCallback(async () => {
    if (!supabase) throw new Error("Sessão expirada. Entre novamente.")
    const { data, error: authError } = await supabase.auth.getUser()
    if (authError || !data.user) {
      router.replace("/login")
      throw new Error("Sessão expirada. Entre novamente.")
    }
    return { supabase, user: data.user }
  }, [supabase, router])

  const refresh = useCallback(async () => {
    if (!supabase || !user) return
    await load(supabase, user.id)
  }, [load, supabase, user])

  const value = useMemo<SalonContextValue | null>(() => {
    if (!user || !salon) return null
    const access = planAccessFromFeatures(featureIds, salon.subscription_plan)
    if (salon.employee_limit !== undefined) access.employeeLimit = salon.employee_limit
    if (salon.client_limit !== undefined) access.clientLimit = salon.client_limit

    return {
      user,
      salon,
      access,
      catalog,
      support,
      accountBlocked,
      trialEndsAt,
      employees,
      clients,
      services,
      payments,
      expenses,
      recurringExpenses,
      incomes,
      recurringIncomes,
      products,
      productSales,
      productStock,
      appointments,
      commissions,
      beforeAfterCases,
      search,
      setSearch,
      reload: refresh,
      async saveSalon(input, photo, removePhoto = false, cover = null, removeCover = false) {
        const { supabase: client, user: current } = await requireClient()
        const logo_url = photo ? await uploadPhoto(client, current.id, "salon", photo) : removePhoto ? null : salon.logo_url
        const cover_url = cover ? await uploadPhoto(client, current.id, "cover", cover) : removeCover ? null : salon.cover_url
        const { error: saveError } = await client
          .from("salons")
          .update({
            name: input.name.trim() || "Meu salão",
            document_type: input.document_type,
            document: input.document.trim() || null,
            whatsapp: input.whatsapp.trim() || null,
            logo_url,
            cover_url,
            updated_at: new Date().toISOString(),
          })
          .eq("id", salon.id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async saveTheme(theme) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("salons").update({ theme }).eq("id", salon.id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        setSalon((current) => current ? { ...current, theme } : current)
        applyTheme(theme)
        rememberAccountTheme(theme)
      },
      async saveBookingSettings(input) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client
          .from("salons")
          .update({
            booking_enabled: input.booking_enabled,
            opens_at: input.opens_at,
            closes_at: input.closes_at,
            open_days: input.open_days,
            day_hours: input.day_hours,
            booking_slug: input.booking_slug || salon.booking_slug || crypto.randomUUID().replace(/-/g, "").slice(0, 12),
            updated_at: new Date().toISOString(),
          })
          .eq("id", salon.id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async saveBookingMessage(message) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client
          .from("salons")
          .update({
            whatsapp_booking_message: message.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", salon.id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async startSubscriptionCheckout(plan) {
        const response = await fetch("/api/asaas/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan, price: catalog.find(p=>p.id===plan)?.price }),
        })
        const payload = await response.json().catch(() => ({})) as { error?: string; url?: string; already?: boolean; paid?: boolean }
        if (!response.ok) throw new Error(payload.error || "Não foi possível abrir o pagamento.")
        if (payload.paid) await refresh()
        return payload
      },
      async confirmSubscriptionPayment() {
        const response = await fetch("/api/asaas/sync", { method: "POST" })
        const payload = await response.json().catch(() => ({})) as { error?: string; changed?: boolean }
        if (!response.ok) throw new Error(payload.error || "Não foi possível confirmar o pagamento.")
        if (payload.changed) await refresh()
        return Boolean(payload.changed)
      },
      async cancelSubscription() {
        const response = await fetch("/api/asaas/cancel", { method: "POST" })
        const payload = await response.json().catch(() => ({})) as { error?: string }
        if (!response.ok) throw new Error(payload.error || "Não foi possível cancelar o plano.")
        await refresh()
      },
      async saveWhatsAppSettings(input) {
        if (!access.whatsappIntegration) {
          throw new Error(`A integração de WhatsApp não está no plano ${planLabel(salon.subscription_plan)}.`)
        }
        const { supabase: client } = await requireClient()
        let legacyToken: string | null = null
        if (input.accessToken.trim()) {
          const saved = await client.rpc("save_whatsapp_credentials", {
            p_phone_number_id: input.phoneNumberId.trim(),
            p_access_token: input.accessToken.trim(),
            p_enabled: input.enabled,
          })
          if (saved.error && /schema cache|could not find the function/i.test(saved.error.message)) {
            legacyToken = input.accessToken.trim()
          } else if (saved.error) {
            throw new Error(supabaseErrorMessage(saved.error))
          }
        }
        const { error: saveError } = await client
          .from("salons")
          .update({
            whatsapp_notify_enabled: input.enabled,
            whatsapp_phone_number_id: input.phoneNumberId.trim() || null,
            ...(legacyToken ? { whatsapp_access_token: legacyToken } : {}),
            whatsapp_confirm_template: input.confirmTemplate.trim() || null,
            whatsapp_reminder_template: input.reminderTemplate.trim() || null,
            notice_confirm: input.noticeConfirm.trim() || null,
            notice_reminder_1h: input.noticeReminder1h.trim() || null,
            notice_reminder_24h: input.noticeReminder24h.trim() || null,
            notice_at_time: input.noticeAtTime.trim() || null,
            whatsapp_reminder_24h_template: input.reminder24hTemplate.trim() || null,
            whatsapp_at_time_template: input.atTimeTemplate.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", salon.id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async createEmployee(input, photo) {
        const limit = access.employeeLimit
        if (limit != null && employees.length >= limit) {
          throw new Error(`O plano ${planLabel(salon.subscription_plan)} permite até ${limit} profissionais.`)
        }
        const { supabase: client, user: current } = await requireClient()
        const photo_url = photo ? await uploadPhoto(client, current.id, "employees", photo) : null
        const { error: saveError } = await client.from("employees").insert({
          owner_id: current.id,
          name: input.name.trim(),
          cpf: input.cpf.trim(),
          phone: input.phone.trim(),
          salary: input.pay_type === "commission" ? 0 : input.salary,
          pay_type: input.pay_type,
          commission_scope: input.pay_type === "salary" ? null : input.commission_scope,
          commission_percent: input.pay_type !== "salary" && input.commission_scope === "general" ? input.commission_percent : null,
          tag: input.tag.trim() || null,
          email: input.email.trim().toLowerCase() || null,
          photo_url,
          role: input.role,
          character_id: input.character_id,
          showcase_highlight: input.showcase_highlight,
          showcase_tags: input.showcase_tags,
        })
        if (saveError) throw new Error(saveError.code === "23505" ? "Esse e-mail já está em outra funcionária." : supabaseErrorMessage(saveError))
        await refresh()
      },
      async updateEmployee(id, input, photo) {
        const { supabase: client, user: current } = await requireClient()
        const currentPhoto = employees.find((item) => item.id === id)?.photo_url || null
        const photo_url = photo ? await uploadPhoto(client, current.id, "employees", photo) : currentPhoto
        const { error: saveError } = await client
          .from("employees")
          .update({
            name: input.name.trim(),
            cpf: input.cpf.trim(),
            phone: input.phone.trim(),
            salary: input.pay_type === "commission" ? 0 : input.salary,
            pay_type: input.pay_type,
            commission_scope: input.pay_type === "salary" ? null : input.commission_scope,
            commission_percent: input.pay_type !== "salary" && input.commission_scope === "general" ? input.commission_percent : null,
            tag: input.tag.trim() || null,
            email: input.email.trim().toLowerCase() || null,
            photo_url,
            role: input.role,
            character_id: input.character_id,
            showcase_highlight: input.showcase_highlight,
            showcase_tags: input.showcase_tags,
          })
          .eq("id", id)
        if (saveError) throw new Error(saveError.code === "23505" ? "Esse e-mail já está em outra funcionária." : supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteEmployee(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("employees").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async createClient(input, photo) {
        const limit = access.clientLimit
        const listed = clients.filter((item) => item.listed).length
        if (limit != null && listed >= limit) {
          throw new Error(`O plano ${planLabel(salon.subscription_plan)} permite até ${limit} clientes.`)
        }
        const { supabase: client, user: current } = await requireClient()
        const photo_url = photo ? await uploadPhoto(client, current.id, "clients", photo) : null
        const { error: saveError } = await client.from("clients").insert({
          owner_id: current.id,
          name: input.name.trim(),
          cpf: input.cpf.trim() || null,
          phone: input.phone.trim() || null,
          email: input.email.trim() || null,
          tag: input.tag.trim() || null,
          photo_url,
          notes: input.notes.trim(),
          message_channel: input.message_channel,
          tags: input.tags,
          message_opt_out: input.message_opt_out,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async updateClient(id, input, photo) {
        const { supabase: client, user: current } = await requireClient()
        const currentPhoto = clients.find((item) => item.id === id)?.photo_url || null
        const photo_url = photo ? await uploadPhoto(client, current.id, "clients", photo) : currentPhoto
        const { error: saveError } = await client
          .from("clients")
          .update({
            name: input.name.trim(),
            cpf: input.cpf.trim() || null,
            phone: input.phone.trim() || null,
            email: input.email.trim() || null,
            tag: input.tag.trim() || null,
            photo_url,
            notes: input.notes.trim(),
            message_channel: input.message_channel,
            tags: input.tags,
            message_opt_out: input.message_opt_out,
          })
          .eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteClient(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("clients").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async createService(input, photo) {
        const { supabase: client, user: current } = await requireClient()
        const photo_url = photo ? await uploadPhoto(client, current.id, "services", photo) : null
        const employeeIds = [...new Set(input.employee_ids.filter(Boolean))]
        const { data: created, error: saveError } = await client.from("services").insert({
          owner_id: current.id,
          name: input.name.trim(),
          price: input.price,
          duration_minutes: input.duration_minutes,
          employee_id: employeeIds.length === 1 ? employeeIds[0] : null,
          commission_percent: input.commission_percent,
          photo_url,
        }).select("id").single()
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        if (employeeIds.length > 0) {
          const { error: linkError } = await client.from("service_employees").insert(
            employeeIds.map((employee_id) => ({ owner_id: current.id, service_id: created.id, employee_id })),
          )
          if (linkError) {
            await client.from("services").delete().eq("id", created.id)
            throw new Error(supabaseErrorMessage(linkError))
          }
        }
        await refresh()
      },
      async updateService(id, input, photo) {
        const { supabase: client, user: current } = await requireClient()
        const currentPhoto = services.find((item) => item.id === id)?.photo_url || null
        const photo_url = photo ? await uploadPhoto(client, current.id, "services", photo) : currentPhoto
        const employeeIds = [...new Set(input.employee_ids.filter(Boolean))]
        const { error: saveError } = await client
          .from("services")
          .update({
            name: input.name.trim(),
            price: input.price,
            duration_minutes: input.duration_minutes,
            employee_id: employeeIds.length === 1 ? employeeIds[0] : null,
            commission_percent: input.commission_percent,
            photo_url,
          })
          .eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        const { error: clearError } = await client.from("service_employees").delete().eq("service_id", id)
        if (clearError) throw new Error(supabaseErrorMessage(clearError))
        if (employeeIds.length > 0) {
          const { error: linkError } = await client.from("service_employees").insert(
            employeeIds.map((employee_id) => ({ owner_id: current.id, service_id: id, employee_id })),
          )
          if (linkError) throw new Error(supabaseErrorMessage(linkError))
        }
        await refresh()
      },
      async deleteService(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("services").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async addPayment(input) {
        const { supabase: client, user: current } = await requireClient()
        const { error: saveError } = await client.from("client_payments").insert({
          owner_id: current.id,
          client_id: input.client_id,
          service_id: input.service_id,
          service_name: input.service_name.trim(),
          amount: input.amount,
          paid_at: input.paid_at,
          payment_method: input.payment_method || null,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async recordClientPayment(input) {
        const { supabase: client, user: current } = await requireClient()
        const name = input.name.trim()
        const phone = input.phone.trim()
        const phoneDigits = phone.replace(/\D/g, "")
        const { data: existing, error: listError } = await client
          .from("clients")
          .select("id, name, phone")
          .eq("owner_id", current.id)
        if (listError) throw new Error(supabaseErrorMessage(listError))
        const rows = existing || []
        const byPhone = phoneDigits.length >= 10
          ? rows.find((row) => String(row.phone || "").replace(/\D/g, "") === phoneDigits)
          : undefined
        const byName = rows.find((row) => String(row.name || "").trim().toLowerCase() === name.toLowerCase())
        const match = byPhone || byName
        let clientId = match?.id || ""
        if (!clientId) {
          const { data: created, error: createError } = await client
            .from("clients")
            .insert({
              owner_id: current.id,
              name,
              phone: phone || null,
              listed: true,
            })
            .select("id")
            .single()
          if (createError) throw new Error(supabaseErrorMessage(createError))
          clientId = created.id
        } else {
          await client.from("clients").update({
            listed: true,
            ...(match && !match.phone && phone ? { phone } : {}),
          }).eq("id", clientId)
        }
        const { error: saveError } = await client.from("client_payments").insert({
          owner_id: current.id,
          client_id: clientId,
          service_id: input.service_id,
          service_name: input.service_name.trim(),
          amount: input.amount,
          paid_at: input.paid_at,
          payment_method: input.payment_method || null,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async settleAppointmentPayment(id, paid) {
        const { supabase: client, user: current } = await requireClient()
        const appointment = appointments.find((item) => item.id === id)
        if (!appointment) throw new Error("Agendamento não encontrado.")
        let employeeName: string | null = null
        let commissionAmount: number | null = null
        if (paid) {
          const service = services.find((item) => item.id === appointment.service_id)
          const { error: payError } = await client.from("client_payments").insert({
            owner_id: current.id,
            client_id: appointment.client_id,
            service_id: appointment.service_id,
            service_name: appointment.service_name,
            amount: service?.price ?? 0,
            paid_at: appointment.scheduled_at,
            appointment_id: appointment.id,
          })
          if (payError && payError.code !== "23505") throw new Error(supabaseErrorMessage(payError))
          const { error: listError } = await client.from("clients").update({ listed: true }).eq("id", appointment.client_id)
          if (listError) throw new Error(supabaseErrorMessage(listError))
          const employee = employees.find((item) => item.id === attendedEmployeeId(appointment, service))
          employeeName = employee?.name || null
          const baseAmount = service?.price ?? 0
          const share = commissionShare(employee, service, baseAmount)
          if (employee && share) {
            const { error: commissionError } = await client.from("employee_commissions").insert({
              owner_id: current.id,
              employee_id: employee.id,
              appointment_id: appointment.id,
              service_name: appointment.service_name,
              base_amount: baseAmount,
              percent: share.percent,
              amount: share.amount,
              earned_at: appointment.scheduled_at,
            })
            if (commissionError && commissionError.code !== "23505") throw new Error(supabaseErrorMessage(commissionError))
            commissionAmount = share.amount
          }
        }
        const { error: statusError } = await client
          .from("service_appointments")
          .update({
            payment_status: paid ? "paid" : "unpaid",
            ...(paid && salon.completion_rule !== "manual" ? { visit_status: "completed" } : {}),
          })
          .eq("id", appointment.id)
        if (statusError) throw new Error(supabaseErrorMessage(statusError))
        await refresh()
        return { employeeName, commissionAmount }
      },
      async deletePayment(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("client_payments").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async addExpense(input) {
        const { supabase: client, user: current } = await requireClient()
        const { error: saveError } = await client.from("expenses").insert({
          owner_id: current.id,
          name: input.name.trim(),
          amount: input.amount,
          spent_at: input.spent_at,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteExpense(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("expenses").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async addRecurringExpense(input) {
        const { supabase: client, user: current } = await requireClient()
        const dueDay = Math.min(31, Math.max(1, Math.floor(input.due_day)))
        const { error: saveError } = await client.from("recurring_expenses").insert({
          owner_id: current.id,
          name: input.name.trim(),
          amount: input.amount,
          due_day: dueDay,
          starts_at: input.starts_at,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteRecurringExpense(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("recurring_expenses").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async addIncome(input) {
        const { supabase: client, user: current } = await requireClient()
        const { error: saveError } = await client.from("incomes").insert({
          owner_id: current.id,
          name: input.name.trim(),
          amount: input.amount,
          received_at: input.received_at,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteIncome(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("incomes").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async addRecurringIncome(input) {
        const { supabase: client, user: current } = await requireClient()
        const dueDay = Math.min(31, Math.max(1, Math.floor(input.due_day)))
        const { error: saveError } = await client.from("recurring_incomes").insert({
          owner_id: current.id,
          name: input.name.trim(),
          amount: input.amount,
          due_day: dueDay,
          starts_at: input.starts_at,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteRecurringIncome(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("recurring_incomes").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async createProduct(input, photo) {
        if (!access.products) {
          throw new Error(`Produtos e estoque entram no plano Profissional. O plano ativo é ${planLabel(salon.subscription_plan)}.`)
        }
        const { supabase: client, user: current } = await requireClient()
        const uploaded = photo ? await uploadPhoto(client, current.id, "products", photo) : null
        const quantity = Math.max(0, Math.floor(input.quantity))
        await saveWithPhoto(client, uploaded, input.show_public, async (photo_url) => {
          const { data, error: saveError } = await client
            .from("products")
            .insert({
              owner_id: current.id,
              name: input.name.trim(),
              description: input.description.trim(),
              quantity,
              cost_price: input.cost_price,
              sale_price: input.sale_price,
              count_cost: input.count_cost,
              count_revenue: input.count_revenue,
              count_profit: input.count_profit,
              show_public: input.show_public,
              photo_url,
            })
            .select("id")
            .single()
          if (saveError) throw new Error(supabaseErrorMessage(saveError))
          if (quantity > 0) {
            const { error: entryError } = await client.from("product_stock_entries").insert({
              owner_id: current.id,
              product_id: data.id,
              quantity,
              unit_cost: input.cost_price,
              entered_at: input.entered_at,
            })
            if (entryError) {
              await client.from("products").delete().eq("id", data.id)
              throw new Error(supabaseErrorMessage(entryError))
            }
          }
        })
        await refresh()
      },
      async updateProduct(id, input, photo) {
        const { supabase: client, user: current } = await requireClient()
        const currentProduct = products.find((item) => item.id === id)
        if (!currentProduct) throw new Error("Produto não encontrado.")
        const quantity = Math.max(0, Math.floor(input.quantity))
        const uploaded = photo ? await uploadPhoto(client, current.id, "products", photo) : currentProduct.photo_url
        await saveWithPhoto(client, uploaded, input.show_public, async (photo_url) => {
          const { error: saveError } = await client
            .from("products")
            .update({
              name: input.name.trim(),
              description: input.description.trim(),
              quantity,
              cost_price: input.cost_price,
              sale_price: input.sale_price,
              count_cost: input.count_cost,
              count_revenue: input.count_revenue,
              count_profit: input.count_profit,
              show_public: input.show_public,
              photo_url,
            })
            .eq("id", id)
          if (saveError) throw new Error(supabaseErrorMessage(saveError))
        })
        const added = quantity - currentProduct.quantity
        if (added > 0) {
          const { error: entryError } = await client.from("product_stock_entries").insert({
            owner_id: current.id,
            product_id: id,
            quantity: added,
            unit_cost: input.cost_price,
            entered_at: input.entered_at,
          })
          if (entryError) {
            await client.from("products").update({ quantity: currentProduct.quantity }).eq("id", id)
            throw new Error(supabaseErrorMessage(entryError))
          }
        }
        await refresh()
      },
      async deleteProduct(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("products").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async sellProduct(id, input) {
        const { supabase: client, user: current } = await requireClient()
        const product = products.find((item) => item.id === id)
        if (!product) throw new Error("Produto não encontrado.")
        const quantity = Math.floor(input.quantity)
        if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Informe quantas unidades foram vendidas.")
        if (quantity > product.quantity) throw new Error("Não há estoque suficiente.")
        const { data: updated, error: stockError } = await client
          .from("products")
          .update({ quantity: product.quantity - quantity })
          .eq("id", id)
          .eq("quantity", product.quantity)
          .select("id")
        if (stockError) throw new Error(supabaseErrorMessage(stockError))
        if (!updated?.length) throw new Error("O estoque mudou. Abra o produto de novo.")
        const { error: saleError } = await client.from("product_sales").insert({
          owner_id: current.id,
          product_id: id,
          quantity,
          unit_cost: product.cost_price,
          unit_price: product.sale_price,
          sold_at: input.sold_at,
        })
        if (saleError) {
          await client.from("products").update({ quantity: product.quantity }).eq("id", id)
          throw new Error(supabaseErrorMessage(saleError))
        }
        await refresh()
      },
      async createAppointment(input) {
        const { supabase: client, user: current } = await requireClient()
        ensureAppointmentFree(appointments, input)
        const { data: created, error: saveError } = await client.from("service_appointments").insert({
          owner_id: current.id,
          client_id: input.client_id,
          service_id: input.service_id,
          service_name: input.service_name.trim(),
          scheduled_at: input.scheduled_at,
          starts_at: input.starts_at,
          duration_minutes: input.duration_minutes,
          employee_id: input.employee_id,
          notes: input.notes.trim(),
        }).select("id").single()
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        if (created?.id) rememberLocalAppointment(created.id)
        await refresh()
      },
      async updateAppointment(id, input) {
        const { supabase: client } = await requireClient()
        ensureAppointmentFree(appointments, input, id)
        const { error: saveError } = await client
          .from("service_appointments")
          .update({
            client_id: input.client_id,
            service_id: input.service_id,
            service_name: input.service_name.trim(),
            scheduled_at: input.scheduled_at,
            starts_at: input.starts_at,
            duration_minutes: input.duration_minutes,
            employee_id: input.employee_id,
            notes: input.notes.trim(),
          })
          .eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteAppointment(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("service_appointments").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async setVisitStatus(id, status) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("service_appointments").update({ visit_status: status }).eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async createBeforeAfter(input, before, after) {
        if (!access.gallery) {
          throw new Error(`A galeria entra no plano Profissional. O plano ativo é ${planLabel(salon.subscription_plan)}.`)
        }
        const { supabase: client, user: current } = await requireClient()
        if (!input.client_id) throw new Error("Escolha a cliente.")
        const before_photo_url = await uploadPhoto(client, current.id, "before-after", before)
        const after_photo_url = await uploadPhoto(client, current.id, "before-after", after)
        const { error: saveError } = await client.from("before_after_cases").insert({
          owner_id: current.id,
          client_id: input.client_id,
          title: "",
          tag: null,
          service_id: input.service_id,
          service_name: input.service_name.trim(),
          notes: input.notes.trim(),
          before_photo_url,
          after_photo_url,
          captured_at: input.captured_at,
        })
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async updateBeforeAfter(id, input, before, after) {
        const { supabase: client, user: current } = await requireClient()
        const currentCase = beforeAfterCases.find((item) => item.id === id)
        if (!currentCase) throw new Error("Registro não encontrado.")
        if (!input.client_id) throw new Error("Escolha a cliente.")
        const before_photo_url = before ? await uploadPhoto(client, current.id, "before-after", before) : currentCase.before_photo_url
        const after_photo_url = after ? await uploadPhoto(client, current.id, "before-after", after) : currentCase.after_photo_url
        const { error: saveError } = await client
          .from("before_after_cases")
          .update({
            client_id: input.client_id,
            title: "",
            tag: null,
            service_id: input.service_id,
            service_name: input.service_name.trim(),
            notes: input.notes.trim(),
            before_photo_url,
            after_photo_url,
            captured_at: input.captured_at,
          })
          .eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async deleteBeforeAfter(id) {
        const { supabase: client } = await requireClient()
        const { error: saveError } = await client.from("before_after_cases").delete().eq("id", id)
        if (saveError) throw new Error(supabaseErrorMessage(saveError))
        await refresh()
      },
      async signOut() {
        leavingRef.current = true
        try {
          if (supabase) await supabase.auth.signOut({ scope: "local" })
        } catch (signOutError) {
          leavingRef.current = false
          throw signOutError
        }
        clearAccountTheme()
        applyTheme("light")
        window.location.assign("/login")
      },
    }
  }, [user, salon, employees, clients, services, payments, expenses, recurringExpenses, incomes, recurringIncomes, products, productSales, productStock, appointments, commissions, beforeAfterCases, search, featureIds, catalog, support, accountBlocked, trialEndsAt, requireClient, refresh, router])

  if (!getSupabaseEnv()) return <SetupScreen />
  if (loading) return <LoadingScreen />
  if (!value) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-card border border-border rounded-xl p-6 space-y-4">
          <h1 className="text-xl font-semibold">Não foi possível abrir o salão</h1>
          <p className="text-sm text-muted-foreground">{error || "Verifique a sessão e o banco de dados."}</p>
          <button
            className="text-sm text-accent"
            onClick={async () => {
              if (supabase) await supabase.auth.signOut({ scope: "local" })
              clearAccountTheme()
              applyTheme("light")
              router.replace("/login")
            }}
          >
            Sair
          </button>
        </div>
      </div>
    )
  }

  return (
    <SalonContext.Provider value={value}>
      {error ? (
        <div className="fixed top-4 left-1/2 z-50 w-[min(640px,calc(100%-2rem))] -translate-x-1/2 rounded-lg border border-destructive/40 bg-card px-4 py-3 text-sm text-foreground shadow-lg">
          {error}
        </div>
      ) : null}
      {children}
    </SalonContext.Provider>
  )
}

export function useSalon() {
  const context = useContext(SalonContext)
  if (!context) throw new Error("useSalon precisa estar dentro do SalonProvider")
  return context
}
