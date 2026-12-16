export const CHARACTER_IDS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"] as const

const COLORS = ["#8d5a4a", "#3d6b58", "#4a5d8d", "#8d4a6a", "#6a5a3d", "#3d5a6a", "#5a3d6a", "#6a3d3d", "#3d6a4a", "#4a3d8d", "#8d6a3d", "#3d4a6a"]

export function characterIndex(id: string) {
  const number = Number(id)
  if (!Number.isInteger(number) || number < 1 || number > 12) return 0
  return number - 1
}

export function CharacterFace({ id, className }: { id: string; className?: string }) {
  const color = COLORS[characterIndex(id)]
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden>
      <rect x="4" y="1" width="8" height="8" fill={color} />
      <rect x="5" y="4" width="2" height="2" fill="#fff" />
      <rect x="9" y="4" width="2" height="2" fill="#fff" />
      <rect x="6" y="7" width="4" height="1" fill="#1a1a1a" />
      <rect x="3" y="10" width="10" height="5" fill={color} />
    </svg>
  )
}

export const STAFF_ROLES: { id: "manager" | "sub_manager" | "moderator" | "employee" | "apprentice"; label: string }[] = [
  { id: "manager", label: "Gerente" },
  { id: "sub_manager", label: "Subgerente" },
  { id: "moderator", label: "Moderador" },
  { id: "employee", label: "Profissional" },
  { id: "apprentice", label: "Aprendiz" },
]

export function roleLabel(role: string) {
  return STAFF_ROLES.find((item) => item.id === role)?.label || "Profissional"
}
