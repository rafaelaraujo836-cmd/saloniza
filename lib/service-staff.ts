export function serviceStaffIds(service: { employee_id?: string | null; employee_ids?: string[] | null } | null | undefined) {
  if (!service) return []
  const listed = (service.employee_ids || []).filter(Boolean)
  if (listed.length > 0) return [...new Set(listed)]
  return service.employee_id ? [service.employee_id] : []
}

export function attendedEmployeeId(
  appointment: { employee_id?: string | null } | null | undefined,
  service: { employee_id?: string | null; employee_ids?: string[] | null } | null | undefined,
) {
  if (appointment?.employee_id) return appointment.employee_id
  const staff = serviceStaffIds(service)
  return staff.length === 1 ? staff[0] : null
}

export function appointmentEmployeeId(
  service: { employee_id?: string | null; employee_ids?: string[] | null } | null | undefined,
  selectedId: string,
) {
  const staff = serviceStaffIds(service)
  if (staff.length === 1) return staff[0]
  if (staff.length > 1) return staff.includes(selectedId) ? selectedId : null
  return selectedId || null
}
