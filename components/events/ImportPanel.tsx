'use client'

import { useMemo, useState } from 'react'
import { Button, Card, Notice, Textarea } from '@/components/ui'
import { parseParticipants, type ImportRow } from '@/lib/import'
import { createClient } from '@/lib/supabase/client'
import { makeCode, maxCodeNumber } from '@/lib/utils'
import type { EventRow, Participant } from '@/types'

type Planned = ImportRow & { code: string; skip?: string }

/** Assigns codes: the sheet's "No." column when present, otherwise the next free number. */
function plan(rows: ImportRow[], prefix: string, existing: Participant[]): Planned[] {
  const taken = new Set(existing.map((p) => p.code.toUpperCase()))
  let next = maxCodeNumber(prefix, existing.map((p) => p.code))
  // Reserve numbers the sheet uses so auto-numbered rows don't collide with them
  rows.forEach((r) => {
    if (/^\d+$/.test(r.no)) next = Math.max(next, Number(r.no))
  })
  const out: Planned[] = []
  for (const r of rows) {
    let code: string
    if (/^\d+$/.test(r.no)) code = makeCode(prefix, Number(r.no))
    else {
      do code = makeCode(prefix, ++next)
      while (taken.has(code.toUpperCase()))
    }
    if (taken.has(code.toUpperCase())) out.push({ ...r, code, skip: 'kode sudah ada' })
    else {
      taken.add(code.toUpperCase())
      out.push({ ...r, code })
    }
  }
  return out
}

export function ImportPanel({
  event,
  people,
  onDone,
}: {
  event: EventRow
  people: Participant[]
  onDone: (rows: Participant[], message: string) => void
}) {
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const planned = useMemo(() => (text.trim() ? plan(parseParticipants(text), event.code_prefix, people) : []), [text, event.code_prefix, people])
  const ready = planned.filter((p) => !p.skip)
  const skipped = planned.length - ready.length

  async function onFile(f: File | undefined) {
    if (!f) return
    if (/\.xlsx?$/i.test(f.name)) {
      setErr('File Excel belum didukung langsung. Simpan sebagai CSV dulu (File → Save As → CSV), atau salin tabelnya lalu tempel di kotak ini.')
      return
    }
    setErr(null)
    setFileName(f.name)
    setText(await f.text())
  }

  async function commit() {
    setBusy(true)
    setErr(null)
    const sb = createClient()
    const inserted: Participant[] = []
    for (let i = 0; i < ready.length; i += 200) {
      const chunk = ready.slice(i, i + 200).map((r) => ({
        event_id: event.id,
        code: r.code,
        name: r.name,
        phone: r.phone || null,
        email: r.email || null,
        instagram: r.instagram || null,
        payment_status: r.payment_status || null,
        note: r.note || null,
      }))
      const { data, error } = await sb.from('checkin_participants').insert(chunk).select()
      if (error) {
        setBusy(false)
        setErr(`Gagal menyimpan setelah ${inserted.length} peserta: ${error.message}`)
        if (inserted.length) onDone(inserted, `${inserted.length} peserta tersimpan sebelum terjadi error.`)
        return
      }
      inserted.push(...(data as Participant[]))
    }
    setBusy(false)
    setText('')
    setFileName(null)
    onDone(inserted, `${inserted.length} peserta diimpor${skipped ? `, ${skipped} dilewati karena kodenya sudah ada` : ''}.`)
  }

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="text-lg font-extrabold">Impor peserta</h2>
        <p className="text-sm text-mute">
          Upload CSV (export dari Google Sheets/Excel) atau tempel langsung dari spreadsheet. Kolom yang dikenali: No., Nama/Name,
          WhatsApp/HP, Email, Instagram, Status pembayaran, Catatan/Remarks. Baris judul di atas tabel dan baris kosong otomatis
          dilewati. Kolom &quot;No.&quot; menjadi kode tiket ({event.code_prefix}-001).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line bg-card px-4 font-semibold hover:bg-mist">
          Pilih file CSV
          <input type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {fileName && <span className="text-sm text-mute">{fileName}</span>}
      </div>
      <Textarea
        rows={6}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setFileName(null)
        }}
        placeholder={'Nama, WhatsApp\nRina Saputri, 081234567890\nBudi Santoso, 081298765432'}
        className="font-mono text-sm"
      />
      {err && <Notice tone="bad">{err}</Notice>}
      {planned.length > 0 && (
        <div className="space-y-3">
          <p className="font-semibold">
            Pratinjau: {ready.length} peserta siap diimpor{skipped ? `, ${skipped} dilewati` : ''}.
          </p>
          <div className="max-h-72 overflow-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-mist text-left text-mute">
                <tr>
                  <th className="px-3 py-2">Kode</th>
                  <th className="px-3 py-2">Nama</th>
                  <th className="px-3 py-2">WhatsApp</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {planned.map((r, i) => (
                  <tr key={i} className={r.skip ? 'text-mute line-through' : ''}>
                    <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">{r.code}</td>
                    <td className="px-3 py-1.5">{r.name}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">{r.phone || '—'}</td>
                    <td className="px-3 py-1.5">{r.skip ?? r.payment_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button variant="primary" onClick={commit} disabled={busy || !ready.length}>
            {busy ? 'Mengimpor…' : `Impor ${ready.length} peserta`}
          </Button>
        </div>
      )}
    </Card>
  )
}
