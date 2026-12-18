export type Section =
  | "overview"
  | "people"
  | "clients"
  | "services"
  | "products"
  | "finance"
  | "schedule"
  | "whatsapp"
  | "reminders"
  | "hours"
  | "loyalty"
  | "plans"
  | "gallery"
  | "subscription"
  | "settings"
  | "operations"
  | "intelligence"
  | "tools"
  | "presence"
  | "room"
  | "profile"

export type DayHours = {
  day: number
  open: boolean
  opens_at: string
  closes_at: string
}

export type Salon = {
  effective_plan?: Salon["subscription_plan"]
  demo?: string
  employee_limit?: number | null
  client_limit?: number | null
  id: string
  owner_id: string
  name: string
  document_type: "cpf" | "cnpj" | null
  document: string | null
  whatsapp: string | null
  logo_url: string | null
  cover_url: string | null
  booking_slug: string | null
  booking_enabled: boolean
  opens_at: string
  closes_at: string
  slot_minutes: number
  open_days: number[]
  day_hours: DayHours[]
  whatsapp_notify_enabled: boolean
  whatsapp_phone_number_id: string | null
  whatsapp_access_token: string | null
  whatsapp_token_configured?: boolean
  whatsapp_confirm_template: string | null
  whatsapp_reminder_template: string | null
  whatsapp_booking_message: string | null
  subscription_plan: "starter" | "professional" | "business"
  subscription_active: boolean
  subscription_cancelled_at: string | null
  asaas_subscription_id: string | null
  asaas_pending_subscription_id: string | null
  loyalty_goal: number
  theme: "light" | "dark"
  address: string
  showcase_highlights: string
  completion_rule: "payment" | "manual"
  owner_character_id: string
  notice_confirm: string | null
  notice_reminder_1h: string | null
  notice_reminder_24h: string | null
  notice_at_time: string | null
  whatsapp_reminder_24h_template: string | null
  whatsapp_at_time_template: string | null
}

export type PayType = "salary" | "commission" | "both"
export type CommissionScope = "general" | "per_service"
export type StaffRole = "manager" | "sub_manager" | "moderator" | "employee" | "apprentice"
export type MessageChannel = "whatsapp" | "phone" | "email"
export type VisitStatus = "scheduled" | "cancelled" | "completed"

export type Employee = {
  id: string
  owner_id: string
  name: string
  cpf: string
  phone: string
  salary: number
  pay_type: PayType
  commission_scope: CommissionScope
  commission_percent: number | null
  tag: string | null
  photo_url: string | null
  email: string | null
  portal_slug: string | null
  payout_cycle?: string
  portal_enabled?: boolean
  portal_agenda?: boolean
  portal_phone?: boolean
  portal_commissions?: boolean
  role: StaffRole
  character_id: string
  showcase_highlight: boolean
  showcase_tags: string[]
  created_at: string
}

export type Client = {
  id: string
  owner_id: string
  name: string
  cpf: string | null
  phone: string | null
  email: string | null
  tag: string | null
  photo_url: string | null
  listed: boolean
  notes: string
  message_channel: MessageChannel
  tags: string[]
  message_opt_out: boolean
  created_at: string
}

export type SalonService = {
  id: string
  owner_id: string
  name: string
  photo_url: string | null
  price: number
  duration_minutes: number
  employee_id: string | null
  employee_ids: string[]
  commission_percent: number | null
}

export type Payment = {
  id: string
  owner_id: string
  client_id: string
  service_id: string | null
  service_name: string
  amount: number
  paid_at: string
  payment_method: string | null
  appointment_id: string | null
  created_at: string
}

export type Expense = {
  id: string
  owner_id: string
  name: string
  amount: number
  spent_at: string
  created_at: string
}

export type Income = {
  id: string
  owner_id: string
  name: string
  amount: number
  received_at: string
  created_at: string
}

export type RecurringExpense = {
  id: string
  owner_id: string
  name: string
  amount: number
  due_day: number
  starts_at: string
  created_at: string
}

export type Product = {
  id: string
  owner_id: string
  name: string
  description: string
  photo_url: string | null
  quantity: number
  cost_price: number
  sale_price: number
  count_cost: boolean
  count_revenue: boolean
  count_profit: boolean
  show_public: boolean
  created_at: string
}

export type ProductStockEntry = {
  id: string
  owner_id: string
  product_id: string
  quantity: number
  unit_cost: number
  entered_at: string
  created_at: string
}

export type ProductSale = {
  id: string
  owner_id: string
  product_id: string
  quantity: number
  unit_cost: number
  unit_price: number
  sold_at: string
  created_at: string
}

export type ServiceAppointment = {
  id: string
  owner_id: string
  client_id: string
  service_id: string | null
  service_name: string
  scheduled_at: string
  starts_at: string
  duration_minutes: number
  employee_id: string | null
  notes: string
  payment_status: "pending" | "paid" | "unpaid"
  visit_status: VisitStatus
  public_token?: string | null
  created_at: string
}

export type EmployeeCommission = {
  settled_on?: string | null
  reversed_at?: string | null
  id: string
  owner_id: string
  employee_id: string
  appointment_id: string | null
  service_name: string
  base_amount: number
  percent: number
  amount: number
  earned_at: string
  created_at: string
}

export type BeforeAfterCase = {
  id: string
  owner_id: string
  client_id: string
  service_id: string | null
  service_name: string
  notes: string
  before_photo_url: string
  after_photo_url: string
  captured_at: string
  show_public: boolean
  created_at: string
}
