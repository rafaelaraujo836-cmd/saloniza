import { initials } from "@/lib/format"

export function ListAvatar({ photo, name }: { photo: string | null; name: string }) {
  return (
    <div className="w-12 h-12 rounded-xl overflow-hidden bg-secondary flex items-center justify-center text-sm font-semibold text-muted-foreground shrink-0">
      {photo ? <img src={photo} alt="" className="w-full h-full object-cover" /> : initials(name)}
    </div>
  )
}