export function commissionShare(
  employee: { pay_type: string; commission_scope: string; commission_percent: number | null } | undefined,
  service: { commission_percent: number | null } | undefined,
  baseAmount: number,
) {
  if (!employee || employee.pay_type === "salary" || baseAmount <= 0) return null
  const percent = employee.commission_scope === "per_service" ? service?.commission_percent ?? null : employee.commission_percent
  if (percent == null || percent <= 0) return null
  return { percent, amount: Math.round(baseAmount * percent) / 100 }
}
