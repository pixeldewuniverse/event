'use client'

import { useState } from 'react'
import { Badge, Button, Input, Notice, Stat } from '@/components/ui'
import type { useEventData } from '@/hooks/useEventData'
import { createClient } from '@/lib/supabase/client'
import { downloadBlob, fmtDateTime, fmtTime, isUnpaid, safeFileName, toCsv } from '@/lib/utils'
import type { EventRow, Participant } from '@/types'

type Data = ReturnType<typeof useEventData>

export function AttendanceTab({ event, data }: { event: EventRow; data: Data }) {
  const { people, patchPeople } = data
  const [q, setQ] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const hadir = people.filter((p) => p.checked_in_at)
  const unpaidIn = hadir.filter((p) => isUnpaid(p.payment_status)).length
  const pct = people.length ? Math.round((hadir.length / people.length) * 100) : 0

  const rows = [...people]
    .filter((p) => !q.trim() || `${p.code} ${p.name}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => {
      if (a.checked_in_at && b.checked_in_at) return b.checked_in_at.localeCompare(a.checked_in_at)
      if (a.checked_in_at) return -1
      if (b.checked_in_at) return 1
      return a.code.localeCompare(b.code, undefined, { numeric: true })
    })

  async function setIn(p: Participant, on: boolean) {
    setErr(null)
    const checked_in_at = on ? new Date().toISOString() : null
    patchPeople([{ ...p, checked_in_at }])
    const { error } = await createClient().from('checkin_participants').update({ checked_in_at }).eq('id', p.id)
    if (error) {
      patchPeople([p])
      setErr(error.message)
    }
  }

  function exportCsv() {
    const csv = toCsv([
      ['Kode', 'Nama', 'WhatsApp', 'Email', 'Instagram', 'Status pembayaran', 'Catatan', 'Tiket terkirim', 'Kehadiran', 'Jam masuk'],
      ...people.map((p) => [
        p.code,
        p.name,
        p.phone,
        p.email,
        p.instagram,
        p.payment_status,
        p.note,
        fmtDateTime(p.sent_at),
        p.checked_in_at ? 'Hadir' : 'Belum',
        fmtDateTime(p.checked_in_at),
      ]),
    ])
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${safeFileName(`Kehadiran-${event.name}`)}.csv`)
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Hadir" value={hadir.length} tone="ok" />
        <Stat label="Belum hadir" value={people.length - hadir.length} />
        <Stat label="Tingkat kehadiran" value={`${pct}%`} />
        <Stat label="Hadir tapi belum bayar" value={unpaidIn} tone={unpaidIn ? 'warn' : undefined} />
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-mist" aria-hidden>
        <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau kode" className="max-w-xs" />
        <Button onClick={exportCsv} disabled={!people.length}>
          Unduh CSV
        </Button>
        <span className="text-sm text-mute">Data diperbarui otomatis dari semua HP scanner.</span>
      </div>
      {err && <Notice tone="bad">{err}</Notice>}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <span className="w-16 font-semibold tabular-nums text-coral">{p.code}</span>
            <span className="min-w-0 flex-1 basis-40 font-semibold">{p.name}</span>
            {p.payment_status && <Badge tone={isUnpaid(p.payment_status) ? 'warn' : 'neutral'}>{p.payment_status}</Badge>}
            {p.checked_in_at ? <Badge tone="ok">Hadir {fmtTime(p.checked_in_at)}</Badge> : <Badge>Belum</Badge>}
            {p.checked_in_at ? (
              <Button size="sm" variant="quiet" onClick={() => setIn(p, false)}>
                Batalkan
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setIn(p, true)}>
                Check-in manual
              </Button>
            )}
          </li>
        ))}
        {rows.length === 0 && <li className="p-6 text-center text-mute">Belum ada peserta.</li>}
      </ul>
    </div>
  )
}
