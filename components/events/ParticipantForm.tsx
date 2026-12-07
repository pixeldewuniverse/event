'use client'

import { useState, type FormEvent } from 'react'
import { Button, Field, Input, Notice } from '@/components/ui'
import { normalizePhone } from '@/lib/utils'
import type { Participant, ParticipantInput } from '@/types'

export function ParticipantForm({
  initial,
  prefixHint,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}: {
  initial?: Participant
  prefixHint?: string
  submitLabel: string
  onSubmit: (v: ParticipantInput) => Promise<string | null>
  onCancel: () => void
  onDelete?: () => void
}) {
  const [v, setV] = useState({
    code: initial?.code ?? '',
    name: initial?.name ?? '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    instagram: initial?.instagram ?? '',
    payment_status: initial?.payment_status ?? '',
    note: initial?.note ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }))
  const n = (s: string) => (s.trim() ? s.trim() : null)
  const phoneBad = v.phone.trim() !== '' && !normalizePhone(v.phone)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const error = await onSubmit({
      code: v.code.trim().toUpperCase() || undefined,
      name: v.name.trim(),
      phone: n(v.phone),
      email: n(v.email),
      instagram: n(v.instagram),
      payment_status: n(v.payment_status),
      note: n(v.note),
    })
    setBusy(false)
    if (error) setErr(error)
    else if (!initial) setV({ code: '', name: '', phone: '', email: '', instagram: '', payment_status: v.payment_status, note: '' })
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <Field label="Kode">
          <Input value={v.code} onChange={set('code')} placeholder={prefixHint ?? 'otomatis'} />
        </Field>
        <Field label="Nama">
          <Input required value={v.name} onChange={set('name')} autoFocus={!initial} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="No. WhatsApp" hint={phoneBad ? 'Nomor tidak dikenali' : undefined}>
          <Input inputMode="tel" value={v.phone} onChange={set('phone')} placeholder="0812…" />
        </Field>
        <Field label="Email">
          <Input type="email" value={v.email} onChange={set('email')} />
        </Field>
        <Field label="Instagram">
          <Input value={v.instagram} onChange={set('instagram')} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status pembayaran">
          <Input list="pay-status" value={v.payment_status} onChange={set('payment_status')} placeholder="Paid / Unpaid / Free" />
          <datalist id="pay-status">
            <option value="Paid" />
            <option value="Unpaid" />
            <option value="Free" />
          </datalist>
        </Field>
        <Field label="Catatan">
          <Input value={v.note} onChange={set('note')} placeholder="mis. KOL, dari WA Sales" />
        </Field>
      </div>
      {err && <Notice tone="bad">{err}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={busy || !v.name.trim()}>
          {busy ? 'Menyimpan…' : submitLabel}
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Batal
        </Button>
        {onDelete && (
          <Button
            variant="danger"
            className="ml-auto"
            onClick={() => (confirmDel ? onDelete() : setConfirmDel(true))}
            disabled={busy}
          >
            {confirmDel ? 'Yakin hapus? Tiket jadi tidak berlaku' : 'Hapus peserta'}
          </Button>
        )}
      </div>
    </form>
  )
}
