"use client"

import { useEffect, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { PhotoPicker } from "@/components/salon/photo-picker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Slider } from "@/components/ui/slider"
import { cn } from "@/lib/utils"

type PhotoFormat = "square" | "portrait" | "cover"

type CropPreset = {
  viewW: number
  viewH: number
  outW: number
  outH: number
  picker: "square" | "portrait" | "cover"
}

const CROP_PRESETS: Record<PhotoFormat, CropPreset> = {
  square: { viewW: 220, viewH: 220, outW: 512, outH: 512, picker: "square" },
  portrait: { viewW: 216, viewH: 384, outW: 576, outH: 1024, picker: "portrait" },
  cover: { viewW: 320, viewH: 120, outW: 1280, outH: 480, picker: "cover" },
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    if (!src.startsWith("blob:")) image.crossOrigin = "anonymous"
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Não foi possível carregar a imagem."))
    image.src = src
  })
}

function coverScaleRect(naturalWidth: number, naturalHeight: number, viewW: number, viewH: number) {
  return Math.max(viewW / naturalWidth, viewH / naturalHeight)
}

function clampPan(value: number, natural: number, scale: number, viewSize: number) {
  const limit = Math.max(0, (natural * scale - viewSize) / 2)
  return Math.min(limit, Math.max(-limit, value))
}

async function cropPhoto(image: HTMLImageElement, zoom: number, panX: number, panY: number, preset: CropPreset) {
  const { viewW, viewH, outW, outH } = preset
  const scale = coverScaleRect(image.naturalWidth, image.naturalHeight, viewW, viewH) * zoom
  const srcW = viewW / scale
  const srcH = viewH / scale
  const srcX = image.naturalWidth / 2 - (viewW / 2 + panX) / scale
  const srcY = image.naturalHeight / 2 - (viewH / 2 + panY) / scale
  const canvas = document.createElement("canvas")
  canvas.width = outW
  canvas.height = outH
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Não foi possível ajustar a foto.")
  context.drawImage(image, srcX, srcY, srcW, srcH, 0, 0, outW, outH)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92))
  if (!blob) throw new Error("Não foi possível ajustar a foto. Escolha o arquivo de novo.")
  return new File([blob], "foto.jpg", { type: "image/jpeg" })
}

function PhotoAdjuster({
  source,
  preset,
  onApply,
  onCancel,
}: {
  source: string
  preset: CropPreset
  onApply: (file: File) => void
  onCancel: () => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)
  const [viewW, setViewW] = useState(preset.viewW)
  const [viewH, setViewH] = useState(preset.viewH)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [natural, setNatural] = useState({ width: 0, height: 0 })
  const [pending, setPending] = useState(false)
  const ready = natural.width > 0 && natural.height > 0
  const scale = ready ? coverScaleRect(natural.width, natural.height, viewW, viewH) * zoom : 1

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const update = () => {
      setViewW(frame.clientWidth || preset.viewW)
      setViewH(frame.clientHeight || preset.viewH)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [preset.viewW, preset.viewH])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      setZoom((current) => Math.min(3, Math.max(1, current + (event.deltaY < 0 ? 0.08 : -0.08))))
    }
    frame.addEventListener("wheel", onWheel, { passive: false })
    return () => frame.removeEventListener("wheel", onWheel)
  }, [])

  useEffect(() => {
    if (!ready) return
    const base = coverScaleRect(natural.width, natural.height, viewW, viewH) * zoom
    setPan((current) => ({
      x: clampPan(current.x, natural.width, base, viewW),
      y: clampPan(current.y, natural.height, base, viewH),
    }))
  }, [zoom, viewW, viewH, ready, natural.width, natural.height])

  function changeZoom(next: number) {
    setZoom(Math.min(3, Math.max(1, next)))
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Arraste para posicionar. Use o zoom ou a roda do mouse para aproximar.</p>
      <div
        ref={frameRef}
        role="application"
        aria-label="Enquadramento da foto"
        className={cn(
          "relative mx-auto max-w-full shrink-0 cursor-grab touch-none overflow-hidden rounded-xl bg-background ring-1 ring-accent active:cursor-grabbing",
          preset.picker === "portrait"
            ? "aspect-[9/16] w-[min(100%,13.5rem)]"
            : preset.picker === "cover"
              ? "aspect-[8/3] w-full"
              : "aspect-square w-[220px]",
        )}
        onPointerDown={(event) => {
          if (!ready) return
          dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
          try {
            event.currentTarget.setPointerCapture(event.pointerId)
          } catch {
            // The drag still follows the pointer while it stays over the frame.
          }
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current
          if (!drag || !ready) return
          setPan({
            x: clampPan(drag.panX + event.clientX - drag.x, natural.width, scale, viewW),
            y: clampPan(drag.panY + event.clientY - drag.y, natural.height, scale, viewH),
          })
        }}
        onPointerUp={() => {
          dragRef.current = null
        }}
        onPointerCancel={() => {
          dragRef.current = null
        }}
      >
        <img
          ref={imageRef}
          src={source}
          alt=""
          draggable={false}
          crossOrigin={source.startsWith("blob:") ? undefined : "anonymous"}
          onLoad={(event) => {
            const image = event.currentTarget
            setZoom(1)
            setPan({ x: 0, y: 0 })
            setNatural({ width: image.naturalWidth, height: image.naturalHeight })
          }}
          className="absolute left-1/2 top-1/2 max-w-none select-none"
          style={
            ready
              ? {
                  width: natural.width * scale,
                  height: natural.height * scale,
                  transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))`,
                }
              : { width: "100%", height: "100%", objectFit: "cover", transform: "translate(-50%, -50%)" }
          }
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Zoom</span>
          <span>{zoom.toFixed(1)}x</span>
        </div>
        <Slider
          min={1}
          max={3}
          step={0.01}
          value={[zoom]}
          onValueChange={(value) => changeZoom(value[0] ?? 1)}
          aria-label="Zoom da foto"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={!ready || pending}
          onClick={async () => {
            const image = imageRef.current
            if (!image || !ready) return
            setPending(true)
            try {
              const cropPreset = { ...preset, viewW, viewH }
              onApply(await cropPhoto(image, zoom, pan.x, pan.y, cropPreset))
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Não foi possível ajustar a foto.")
              setPending(false)
            }
          }}
        >
          {pending ? "Aplicando..." : "Aplicar"}
        </Button>
      </div>
    </div>
  )
}

export function PhotoCropDialog({
  source,
  format,
  title,
  onClose,
  onApply,
}: {
  source: string | null
  format: PhotoFormat
  title: string
  onClose: () => void
  onApply: (file: File) => void
}) {
  return (
    <Dialog open={Boolean(source)} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className={cn(
          "max-h-[90vh] overflow-y-auto",
          format === "cover" ? "top-auto bottom-4 translate-y-0 sm:max-w-3xl" : "sm:max-w-sm",
        )}
        showCloseButton
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {source ? (
          <PhotoAdjuster
            key={source}
            source={source}
            preset={CROP_PRESETS[format]}
            onCancel={onClose}
            onApply={onApply}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function PersonPhoto({
  existing,
  name,
  hint,
  format = "square",
  allowRemove = false,
  onChange,
}: {
  existing: string | null
  name: string
  hint: string
  format?: PhotoFormat
  allowRemove?: boolean
  onChange: (file: File | null) => void
}) {
  const preset = CROP_PRESETS[format]
  const [preview, setPreview] = useState<string | null>(existing)
  const [source, setSource] = useState<string | null>(existing)
  const [adjusting, setAdjusting] = useState(false)
  const [applying, setApplying] = useState(false)
  const localSourceRef = useRef<string | null>(null)
  const previewRef = useRef<string | null>(existing)

  function applyPreview(file: File) {
    if (previewRef.current?.startsWith("blob:") && previewRef.current !== localSourceRef.current) {
      URL.revokeObjectURL(previewRef.current)
    }
    const previewUrl = URL.createObjectURL(file)
    previewRef.current = previewUrl
    setPreview(previewUrl)
    onChange(file)
  }

  useEffect(() => {
    return () => {
      if (localSourceRef.current) URL.revokeObjectURL(localSourceRef.current)
      if (previewRef.current?.startsWith("blob:")) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  useEffect(() => {
    const match = existing?.match(/\/(salon-private|salon-media)\/([^?]+)/)
    if (!match) return
    const bucket = match[1]
    const path = decodeURIComponent(match[2])
    const folder = path.split("/")[1]
    if (bucket !== "salon-private" && folder !== "clients" && folder !== "before-after" && folder !== "internal") return
    let cancel = false
    createClient().storage.from(bucket).createSignedUrl(path, 60 * 30).then(({ data }) => {
      if (cancel || !data?.signedUrl || previewRef.current?.startsWith("blob:")) return
      previewRef.current = data.signedUrl
      setPreview(data.signedUrl)
      setSource(data.signedUrl)
    })
    return () => {
      cancel = true
    }
  }, [existing])

  async function onFile(next: File | null) {
    if (!next) return
    if (localSourceRef.current) URL.revokeObjectURL(localSourceRef.current)
    const url = URL.createObjectURL(next)
    localSourceRef.current = url
    setSource(url)
    setApplying(true)
    try {
      const image = await loadImage(url)
      applyPreview(await cropPhoto(image, 1, 0, 0, preset))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível preparar a foto.")
      setPreview(url)
      onChange(next)
    } finally {
      setApplying(false)
    }
  }

  function clearPhoto() {
    if (localSourceRef.current) {
      URL.revokeObjectURL(localSourceRef.current)
      localSourceRef.current = null
    }
    if (previewRef.current?.startsWith("blob:")) URL.revokeObjectURL(previewRef.current)
    previewRef.current = null
    setPreview(null)
    setSource(null)
    setAdjusting(false)
    onChange(null)
  }

  return (
    <div className="space-y-2">
      <div className={cn("flex gap-4", format === "square" ? "items-center" : "flex-col sm:flex-row sm:items-start")}>
        <PhotoPicker preview={preview} name={name} shape={preset.picker} onFile={onFile} />
        <div className="space-y-2 min-w-0">
          <p className="text-xs text-muted-foreground">{hint}</p>
          <div className="flex flex-wrap gap-2">
            {source ? (
              <Button type="button" variant="outline" size="sm" disabled={applying} onClick={() => setAdjusting(true)}>
                {applying ? "Preparando..." : "Ajustar foto"}
              </Button>
            ) : null}
            {allowRemove && preview ? (
              <Button type="button" variant="outline" size="sm" onClick={clearPhoto}>
                Excluir foto
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <Dialog open={adjusting && Boolean(source)} onOpenChange={(open) => !open && setAdjusting(false)}>
        <DialogContent
          className={cn("max-h-[90vh] overflow-y-auto", format === "cover" ? "sm:max-w-lg" : "sm:max-w-sm")}
          showCloseButton
        >
          <DialogHeader>
            <DialogTitle>Ajustar foto</DialogTitle>
          </DialogHeader>
          {source ? (
            <PhotoAdjuster
              key={source}
              source={source}
              preset={preset}
              onCancel={() => setAdjusting(false)}
              onApply={(cropped) => {
                applyPreview(cropped)
                setAdjusting(false)
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}