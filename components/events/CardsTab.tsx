'use client'

import { useEffect, useState } from 'react'
import { Button, Notice } from '@/components/ui'
import { canvasToBlob, cardFileName, cardsPdf, cardsZip, renderCard, toCard } from '@/lib/ticket-card'
import { downloadBlob, safeFileName } from '@/lib/utils'
import type { EventRow, Participant } from '@/types'

const PAGE = 24

export function CardsTab({ event, people }: { event: EventRow; people: Participant[] }) {
  const [limit, setLimit] = useState(PAGE)
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const visible = people.slice(0, limit)
  const design = `${event.name}:${event.event_date}:${event.event_time}:${event.venue}:${event.template_url}:${JSON.stringify(event.card_layout)}`
  const keyOf = (p: Participant) => `${p.id}:${p.name}:${p.code}:${design}`

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      for (const p of visible) {
        if (cancelled) return
        const key = keyOf(p)
        if (previews[key]) continue
        try {
          const url = (await renderCard(toCard(event, p))).toDataURL('image/png')
          if (!cancelled) setPreviews((prev) => ({ ...prev, [key]: url }))
        } catch (e) {
          if (!cancelled) setErr(e instanceof Error ? e.message : String(e))
          return
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // previews intentionally excluded: it only caches results
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.length, people, event])

  const base = safeFileName(`Kartu-QR-${event.name}`)

  async function pdf() {
    setErr(null)
    try {
      const blob = await cardsPdf(people.map((p) => toCard(event, p)), event.name, (n) => setProgress(`Menyusun PDF ${n}/${people.length}…`))
      downloadBlob(blob, `${base}.pdf`)
    } catch (e) {
      setErr(String(e))
    }
    setProgress(null)
  }

  async function zip() {
    setErr(null)
    try {
      const blob = await cardsZip(people.map((p) => toCard(event, p)), (n) => setProgress(`Menyusun ZIP ${n}/${people.length}…`))
      downloadBlob(blob, `${base}.zip`)
    } catch (e) {
      setErr(String(e))
    }
    setProgress(null)
  }

  async function one(p: Participant) {
    const c = toCard(event, p)
    downloadBlob(await canvasToBlob(await renderCard(c)), cardFileName(c))
  }

  if (!people.length) return <Notice>Tambahkan peserta dulu di tab Peserta & kirim.</Notice>

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold">Kartu QR</h2>
          <p className="text-mute">
            QR di kartu sama dengan QR di link tiket WhatsApp. Cetak untuk peserta yang tidak punya WA, atau bagikan PNG-nya.{' '}
            {event.template_url ? 'Memakai desain template event ini.' : 'Memakai desain bawaan; upload desain sendiri di Pengaturan → Desain kartu.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={pdf} disabled={!!progress}>
            Unduh PDF ({people.length} kartu)
          </Button>
          <Button onClick={zip} disabled={!!progress}>
            Unduh PNG (ZIP)
          </Button>
        </div>
      </div>
      {progress && <Notice>{progress}</Notice>}
      {err && <Notice tone="bad">{err}</Notice>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
        {visible.map((p) => (
          <figure key={p.id} className="rounded-2xl border border-line bg-card p-2">
            {previews[keyOf(p)] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[keyOf(p)]} alt={`Kartu QR ${p.name}`} className="w-full rounded-xl" />
            ) : (
              <div className={`w-full animate-pulse rounded-xl bg-mist ${event.template_url ? 'aspect-[4/5]' : 'aspect-[3/4]'}`} />
            )}
            <Button size="sm" className="mt-2 w-full" onClick={() => one(p)}>
              Unduh PNG
            </Button>
          </figure>
        ))}
      </div>
      {limit < people.length && (
        <Button onClick={() => setLimit((l) => l + PAGE)}>Tampilkan lagi ({people.length - limit} tersisa)</Button>
      )}
    </div>
  )
}
