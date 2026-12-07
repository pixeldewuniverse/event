'use client'

import { useState, type FormEvent } from 'react'
import { Button, Field, Input, Notice, Textarea } from '@/components/ui'
import { DEFAULT_WA_TEMPLATE, TEMPLATE_KEYS } from '@/lib/utils'
import type { EventInput, EventRow } from '@/types'

const empty: EventInput = {
  name: '',
  event_date: null,
  event_time: null,
  venue: null,
  description: null,
  code_prefix: 'TK',
  wa_template: null,
}

export function EventForm({
  initial,
  submitLabel,
  showTemplate,
  onSubmit,
  onCancel,
}: {
  initial?: EventRow
  submitLabel: string
  showTemplate?: boolean
  onSubmit: (v: EventInput) => Promise<string | null>
  onCancel?: () => void
}) {
  const [v, setV] = useState<EventInput>(() =>
    initial
      ? {
          name: initial.name,
          event_date: initial.event_date,
          event_time: initial.event_time,
          venue: initial.venue,
          description: initial.description,
          code_prefix: initial.code_prefix,
          wa_template: initial.wa_template,
        }
      : empty
  )
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const set = <K extends keyof EventInput>(k: K, val: EventInput[K]) => setV((p) => ({ ...p, [k]: val }))
  const opt = (s: string) => (s.trim() ? s : null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const err = await onSubmit({
      ...v,
      name: v.name.trim(),
      code_prefix: (v.code_prefix || 'TK').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'TK',
      wa_template: v.wa_template?.trim() ? v.wa_template : null,
    })
    setBusy(false)
    setMsg(err ? { tone: 'bad', text: err } : initial ? { tone: 'ok', text: 'Tersimpan.' } : null)
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Nama event">
        <Input required value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="Morning Flow Yoga" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tanggal">
          <Input type="date" value={v.event_date ?? ''} onChange={(e) => set('event_date', opt(e.target.value))} />
        </Field>
        <Field label="Jam">
          <Input value={v.event_time ?? ''} onChange={(e) => set('event_time', opt(e.target.value))} placeholder="06.30–08.00 WIB" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <Field label="Lokasi">
          <Input value={v.venue ?? ''} onChange={(e) => set('venue', opt(e.target.value))} placeholder="Christmas Market ASHTA" />
        </Field>
        <Field label="Prefix kode tiket" hint={`Contoh: ${v.code_prefix || 'TK'}-001`}>
          <Input value={v.code_prefix} maxLength={6} onChange={(e) => set('code_prefix', e.target.value.toUpperCase())} />
        </Field>
      </div>
      <Field label="Info untuk peserta" hint="Tampil di halaman tiket: dress code, barang yang dibawa, kontak panitia.">
        <Textarea rows={3} value={v.description ?? ''} onChange={(e) => set('description', opt(e.target.value))} />
      </Field>
      {showTemplate && (
        <Field
          label="Template pesan WhatsApp"
          hint={
            <>
              Kosongkan untuk memakai template bawaan. Isian otomatis:{' '}
              {TEMPLATE_KEYS.map((k) => (
                <code key={k} className="mr-1 rounded bg-mist px-1">
                  {k}
                </code>
              ))}
            </>
          }
        >
          <Textarea
            rows={10}
            value={v.wa_template ?? ''}
            placeholder={DEFAULT_WA_TEMPLATE}
            onChange={(e) => set('wa_template', e.target.value)}
          />
        </Field>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy || !v.name.trim()}>
          {busy ? 'Menyimpan…' : submitLabel}
        </Button>
        {onCancel && (
          <Button onClick={onCancel} disabled={busy}>
            Batal
          </Button>
        )}
      </div>
    </form>
  )
}
