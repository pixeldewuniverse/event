'use client'

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Button, Card, Notice } from '@/components/ui'
import type { useEventData } from '@/hooks/useEventData'
import { DEFAULT_LAYOUT, normalizeLayout, type CardLayout, type TextSpot } from '@/lib/card-layout'
import { createClient } from '@/lib/supabase/client'
import { drawOnTemplate, loadImage, renderCard, toCard } from '@/lib/ticket-card'
import { cn, downloadBlob, ticketUrl } from '@/lib/utils'
import type { EventRow } from '@/types'

type Data = ReturnType<typeof useEventData>
type Target = 'qr' | 'name' | 'code'

const BUCKET = 'checkin-templates'
const MAX_BYTES = 5 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg', 'image/webp']

const pct = (n: number) => Math.round(n * 1000) / 10

function Slider({ label, value, min, max, step = 0.005, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
      <span className="font-semibold">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full accent-[#0f4c5c]" />
      <span className="text-right tabular-nums text-mute">{pct(value)}%</span>
    </label>
  )
}

function TextControls({ title, spot, onChange }: { title: string; spot: TextSpot; onChange: (s: TextSpot) => void }) {
  const set = (p: Partial<TextSpot>) => onChange({ ...spot, ...p })
  return (
    <fieldset className="space-y-1 rounded-xl border border-line p-3">
      <legend className="px-1 font-bold">{title}</legend>
      <div className="flex flex-wrap items-center gap-4 pb-1">
        <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={spot.show} onChange={(e) => set({ show: e.target.checked })} className="size-5 accent-[#0f4c5c]" />
          Tampilkan
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
          Warna
          <input type="color" value={spot.color} onChange={(e) => set({ color: e.target.value })} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-card" />
        </label>
      </div>
      {spot.show && (
        <>
          <Slider label="Kiri–kanan" value={spot.x} min={0.05} max={0.95} onChange={(x) => set({ x })} />
          <Slider label="Atas–bawah" value={spot.y} min={0.03} max={0.99} onChange={(y) => set({ y })} />
          <Slider label="Ukuran huruf" value={spot.size} min={0.015} max={0.15} step={0.002} onChange={(size) => set({ size })} />
        </>
      )}
    </fieldset>
  )
}

/** A 1080×1350 guide PNG the designer can lay under their artwork. */
async function guidePng() {
  const W = 1080, H = 1350
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  x.fillStyle = '#eef3f4'
  x.fillRect(0, 0, W, H)
  const L = DEFAULT_LAYOUT
  const qs = L.qr.size * W
  x.fillStyle = '#ffffff'
  x.fillRect(L.qr.x * W, L.qr.y * H, qs, qs)
  x.setLineDash([18, 12])
  x.lineWidth = 4
  x.strokeStyle = '#ff7a59'
  x.strokeRect(L.qr.x * W, L.qr.y * H, qs, qs)
  x.strokeStyle = '#0f4c5c'
  const band = (y: number, h: number) => x.strokeRect(W * 0.1, y * H - h * 1.02, W * 0.8, h * 1.28)
  band(L.name.y, L.name.size * W)
  band(L.code.y, L.code.size * W)
  x.setLineDash([])
  x.textAlign = 'center'
  x.fillStyle = '#ff7a59'
  x.font = '700 40px sans-serif'
  x.fillText('AREA QR', W / 2, L.qr.y * H + qs / 2 - 20)
  x.font = '400 28px sans-serif'
  x.fillText('biarkan polos & terang', W / 2, L.qr.y * H + qs / 2 + 22)
  x.fillText(`${Math.round(qs)} × ${Math.round(qs)} px`, W / 2, L.qr.y * H + qs / 2 + 62)
  x.fillStyle = '#0f4c5c'
  x.font = '700 34px sans-serif'
  x.fillText('Nama peserta', W / 2, L.name.y * H - 8)
  x.font = '600 28px sans-serif'
  x.fillText('Kode tiket', W / 2, L.code.y * H - 6)
  x.font = '600 30px sans-serif'
  x.fillText('Area bebas untuk desain: logo, judul, tanggal, lokasi', W / 2, 140)
  x.font = '400 26px sans-serif'
  x.fillText('Template 1080 × 1350 px · PNG/JPG · maks 5 MB', W / 2, 190)
  x.fillText('Posisi bisa digeser lagi di aplikasi setelah upload', W / 2, H - 60)
  return new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))
}

export function CardDesignTab({ event, data }: { event: EventRow; data: Data }) {
  const [layout, setLayout] = useState<CardLayout>(() => normalizeLayout(event.card_layout))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)
  const [builtIn, setBuiltIn] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<{ target: Target; dx: number; dy: number } | null>(null)
  const [active, setActive] = useState<Target | null>(null)

  const sample = data.people[0] ?? { name: 'Nama Peserta', code: `${event.code_prefix}-001`, token: '00000000-0000-4000-8000-000000000000' }
  const sampleCard = { name: sample.name, code: sample.code, qrText: ticketUrl(sample.token) }

  const update = (l: CardLayout) => {
    setLayout(normalizeLayout(l))
    setDirty(true)
  }

  // Live preview
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await document.fonts.ready
      const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
      if (!event.template_url) {
        const c = await renderCard(toCard(event, sample))
        if (!cancelled) setBuiltIn(c.toDataURL('image/png'))
        return
      }
      try {
        const img = await loadImage(event.template_url)
        if (cancelled || !canvasRef.current) return
        setDims({ w: img.naturalWidth, h: img.naturalHeight })
        drawOnTemplate(img, layout, sampleCard, font, canvasRef.current)
        const g = canvasRef.current.getContext('2d')!
        if (active) {
          const W = canvasRef.current.width, H = canvasRef.current.height
          g.setLineDash([10, 8])
          g.lineWidth = Math.max(2, W / 300)
          g.strokeStyle = '#ff7a59'
          if (active === 'qr') g.strokeRect(layout.qr.x * W, layout.qr.y * H, layout.qr.size * W, layout.qr.size * W)
          else {
            const s = layout[active]
            g.strokeRect(W * 0.05, s.y * H - s.size * W * 1.05, W * 0.9, s.size * W * 1.4)
          }
        }
      } catch (e) {
        if (!cancelled) setMsg({ tone: 'bad', text: e instanceof Error ? e.message : String(e) })
      }
    })()
    return () => {
      cancelled = true
    }
    // sampleCard is derived from sample; listing sample fields keeps the effect stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, layout, active, sample.name, sample.code, sample.token])

  // Drag QR / name / code directly on the preview
  function frac(e: RPointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, ratio: r.height / r.width }
  }
  function onDown(e: RPointerEvent<HTMLCanvasElement>) {
    const { fx, fy, ratio } = frac(e)
    const q = layout.qr
    const qh = q.size / ratio
    let target: Target | null = null
    if (fx >= q.x && fx <= q.x + q.size && fy >= q.y && fy <= q.y + qh) target = 'qr'
    else {
      const near = (s: TextSpot) => s.show && Math.abs(fy - (s.y - (s.size / ratio) * 0.35)) < (s.size / ratio) * 0.9
      if (near(layout.code)) target = 'code'
      else if (near(layout.name)) target = 'name'
    }
    if (!target) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const ox = target === 'qr' ? q.x : layout[target].x
    const oy = target === 'qr' ? q.y : layout[target].y
    dragRef.current = { target, dx: fx - ox, dy: fy - oy }
    setActive(target)
  }
  function onMove(e: RPointerEvent<HTMLCanvasElement>) {
    const d = dragRef.current
    if (!d) return
    const { fx, fy } = frac(e)
    const nx = fx - d.dx
    const ny = fy - d.dy
    if (d.target === 'qr') update({ ...layout, qr: { ...layout.qr, x: nx, y: ny } })
    else update({ ...layout, [d.target]: { ...layout[d.target], x: nx, y: ny } })
  }
  function onUp() {
    dragRef.current = null
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setMsg(null)
    if (!TYPES.includes(file.type)) return setMsg({ tone: 'bad', text: 'Format harus PNG, JPG, atau WebP.' })
    if (file.size > MAX_BYTES) return setMsg({ tone: 'bad', text: `Ukuran file ${(file.size / 1048576).toFixed(1)} MB; maksimal 5 MB.` })
    setBusy('Mengupload desain…')
    const sb = createClient()
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${event.id}/${Date.now()}.${ext}`
    const up = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: '31536000' })
    if (up.error) {
      setBusy(null)
      return setMsg({
        tone: 'bad',
        text: /bucket/i.test(up.error.message)
          ? 'Penyimpanan template belum disiapkan. Jalankan supabase/card-template.sql di SQL Editor.'
          : `Upload gagal: ${up.error.message}`,
      })
    }
    const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
    const nextLayout = event.card_layout ? layout : DEFAULT_LAYOUT
    const { data: row, error } = await sb.from('checkin_events').update({ template_url: url, card_layout: nextLayout }).eq('id', event.id).select().single()
    setBusy(null)
    if (error) return setMsg({ tone: 'bad', text: error.message })
    await removeObject(event.template_url)
    data.setEvent(row as EventRow)
    setLayout(normalizeLayout(nextLayout))
    setDirty(false)
    setMsg({ tone: 'ok', text: 'Desain terpasang. Geser QR, nama, dan kode di pratinjau sampai pas, lalu simpan.' })
  }

  async function removeObject(url: string | null) {
    const path = url?.split(`/${BUCKET}/`)[1]
    if (path) await createClient().storage.from(BUCKET).remove([decodeURIComponent(path)])
  }

  async function saveLayout() {
    setBusy('Menyimpan…')
    const { data: row, error } = await createClient().from('checkin_events').update({ card_layout: layout }).eq('id', event.id).select().single()
    setBusy(null)
    if (error) return setMsg({ tone: 'bad', text: error.message })
    data.setEvent(row as EventRow)
    setDirty(false)
    setMsg({ tone: 'ok', text: 'Tata letak tersimpan. Tiket, PDF, dan PNG sekarang memakai desain ini.' })
  }

  async function removeTemplate() {
    setBusy('Menghapus…')
    const { data: row, error } = await createClient().from('checkin_events').update({ template_url: null }).eq('id', event.id).select().single()
    setBusy(null)
    if (error) return setMsg({ tone: 'bad', text: error.message })
    await removeObject(event.template_url)
    data.setEvent(row as EventRow)
    setDims(null)
    setMsg({ tone: 'info', text: 'Kembali ke desain bawaan.' })
  }

  const ratioWarn = dims && Math.abs(dims.h / dims.w - 1.25) > 0.2
  const smallWarn = dims && dims.w < 800

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="text-xl font-extrabold">Desain kartu QR</h2>
            <p className="text-sm text-mute">
              Upload desain sesuai tema event. Aplikasi menempelkan QR, nama, dan kode tiap peserta di atasnya, lalu dipakai di halaman tiket,
              PDF, dan PNG.
            </p>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>
              <b>PNG atau JPG</b>, maksimal 5 MB, portrait <b>1080 × 1350 px</b> (4:5).
            </li>
            <li>
              Sisakan <b>area polos & terang</b> untuk QR (sekitar setengah lebar desain) dan ruang untuk nama + kode.
            </li>
            <li>Jangan tulis nama peserta di desain; itu diisi otomatis.</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <label className={cn('inline-flex min-h-11 cursor-pointer items-center rounded-xl px-4 font-semibold', 'bg-lagoon text-white hover:bg-lagoon-deep', busy && 'pointer-events-none opacity-50')}>
              {event.template_url ? 'Ganti desain' : 'Upload desain'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => {
                upload(e.target.files?.[0])
                e.target.value = ''
              }} />
            </label>
            <Button onClick={async () => downloadBlob(await guidePng(), 'panduan-template-kartu-QR-1080x1350.png')}>Unduh panduan ukuran</Button>
            {event.template_url && (
              <Button variant="danger" onClick={removeTemplate} disabled={!!busy}>
                Pakai desain bawaan
              </Button>
            )}
          </div>
          {busy && <Notice>{busy}</Notice>}
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          {dims && (
            <p className="text-sm text-mute">
              Desain sekarang: {dims.w} × {dims.h} px.
              {smallWarn && ' Resolusinya agak kecil; hasil cetak bisa kurang tajam.'}
              {ratioWarn && ' Rasionya bukan 4:5; tetap bisa dipakai, tapi PDF akan menyesuaikan ukuran kartu.'}
            </p>
          )}
        </Card>

        {event.template_url && (
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold">Posisi & ukuran</h3>
              <Button size="sm" variant="quiet" onClick={() => update(DEFAULT_LAYOUT)}>
                Reset ke posisi awal
              </Button>
            </div>
            <p className="text-sm text-mute">Geser langsung di pratinjau, atau atur dengan slider.</p>
            <fieldset className="space-y-1 rounded-xl border border-line p-3">
              <legend className="px-1 font-bold">QR code</legend>
              <Slider label="Kiri–kanan" value={layout.qr.x} min={0} max={1 - layout.qr.size} onChange={(x) => update({ ...layout, qr: { ...layout.qr, x } })} />
              <Slider label="Atas–bawah" value={layout.qr.y} min={0} max={0.95} onChange={(y) => update({ ...layout, qr: { ...layout.qr, y } })} />
              <Slider label="Ukuran" value={layout.qr.size} min={0.2} max={0.9} onChange={(size) => update({ ...layout, qr: { ...layout.qr, size } })} />
              {layout.qr.size < 0.3 && <p className="text-sm text-[#8a6300] dark:text-warn">QR kecil lebih lambat terbaca kamera. Disarankan minimal 35%.</p>}
            </fieldset>
            <TextControls title="Nama peserta" spot={layout.name} onChange={(name) => update({ ...layout, name })} />
            <TextControls title="Kode tiket" spot={layout.code} onChange={(code) => update({ ...layout, code })} />
            <Button variant="primary" onClick={saveLayout} disabled={!dirty || !!busy}>
              {dirty ? 'Simpan tata letak' : 'Tersimpan'}
            </Button>
          </Card>
        )}
      </div>

      <div className="lg:sticky lg:top-4 lg:self-start">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-extrabold">Pratinjau</h3>
            <span className="text-sm text-mute">contoh: {sample.name}</span>
          </div>
          {event.template_url ? (
            <canvas
              ref={canvasRef}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => !dragRef.current && setActive(null)}
              className="block h-auto w-full cursor-move touch-none rounded-xl bg-mist"
              aria-label="Pratinjau kartu QR; geser QR, nama, atau kode untuk memindahkan"
            />
          ) : builtIn ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={builtIn} alt="Pratinjau desain bawaan" className="w-full rounded-xl" />
          ) : (
            <div className="aspect-[3/4] w-full animate-pulse rounded-xl bg-mist" />
          )}
          <p className="mt-3 text-sm text-mute">
            {event.template_url
              ? 'Coba scan QR di pratinjau ini dengan kamera HP untuk memastikan tetap terbaca.'
              : 'Ini desain bawaan. Upload desain untuk menggantinya.'}
          </p>
        </Card>
      </div>
    </div>
  )
}
