'use client'

import { useMemo, useState } from 'react'
import { ImportPanel } from '@/components/events/ImportPanel'
import { ParticipantForm } from '@/components/events/ParticipantForm'
import { Badge, Button, btnClass, Card, Input, Notice } from '@/components/ui'
import type { useEventData } from '@/hooks/useEventData'
import { createClient } from '@/lib/supabase/client'
import { cn, fillTemplate, fmtDateTime, isUnpaid, makeCode, maxCodeNumber, normalizePhone, ticketUrl, waLink } from '@/lib/utils'
import type { EventRow, Participant, ParticipantInput } from '@/types'

type Data = ReturnType<typeof useEventData>
type Filter = 'all' | 'unsent' | 'sent' | 'nophone'

export function ParticipantsTab({ event, data }: { event: EventRow; data: Data }) {
  const { people, patchPeople, removePeople } = data
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [panel, setPanel] = useState<'none' | 'add' | 'import'>(people.length ? 'none' : 'import')
  const [editing, setEditing] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const withPhone = useMemo(() => people.map((p) => ({ p, phone: normalizePhone(p.phone) })), [people])
  const queue = withPhone.filter((x) => x.phone && !x.p.sent_at)
  const counts = {
    all: people.length,
    unsent: withPhone.filter((x) => !x.p.sent_at).length,
    sent: withPhone.filter((x) => x.p.sent_at).length,
    nophone: withPhone.filter((x) => !x.phone).length,
  }
  const shown = withPhone.filter(({ p, phone }) => {
    if (filter === 'unsent' && p.sent_at) return false
    if (filter === 'sent' && !p.sent_at) return false
    if (filter === 'nophone' && phone) return false
    const s = q.trim().toLowerCase()
    return !s || `${p.code} ${p.name} ${p.phone ?? ''} ${p.email ?? ''}`.toLowerCase().includes(s)
  })

  async function markSent(p: Participant) {
    const sent_at = new Date().toISOString()
    patchPeople([{ ...p, sent_at }])
    const { error } = await createClient().from('checkin_participants').update({ sent_at }).eq('id', p.id)
    if (error) setMsg({ tone: 'bad', text: `Gagal menandai terkirim: ${error.message}` })
  }

  async function unmarkSent(p: Participant) {
    patchPeople([{ ...p, sent_at: null }])
    await createClient().from('checkin_participants').update({ sent_at: null }).eq('id', p.id)
  }

  async function copyLink(p: Participant) {
    try {
      await navigator.clipboard.writeText(ticketUrl(p.token))
      setMsg({ tone: 'ok', text: `Link tiket ${p.name} disalin.` })
    } catch {
      setMsg({ tone: 'bad', text: 'Tidak bisa menyalin. Buka tiketnya lalu salin dari address bar.' })
    }
  }

  async function addOne(v: ParticipantInput) {
    const code = v.code?.trim() || makeCode(event.code_prefix, maxCodeNumber(event.code_prefix, people.map((p) => p.code)) + 1)
    const { data: row, error } = await createClient()
      .from('checkin_participants')
      .insert({ ...v, code, event_id: event.id })
      .select()
      .single()
    if (error) return error.code === '23505' ? `Kode ${code} sudah dipakai.` : error.message
    patchPeople([row as Participant])
    setMsg({ tone: 'ok', text: `${row.name} ditambahkan sebagai ${row.code}.` })
    return null
  }

  async function saveEdit(p: Participant, v: ParticipantInput) {
    const { data: row, error } = await createClient()
      .from('checkin_participants')
      .update({ ...v, code: v.code?.trim() || p.code })
      .eq('id', p.id)
      .select()
      .single()
    if (error) return error.code === '23505' ? 'Kode itu sudah dipakai peserta lain.' : error.message
    patchPeople([row as Participant])
    setEditing(null)
    return null
  }

  async function remove(p: Participant) {
    const { error } = await createClient().from('checkin_participants').delete().eq('id', p.id)
    if (error) return setMsg({ tone: 'bad', text: error.message })
    removePeople([p.id])
    setEditing(null)
    setMsg({ tone: 'ok', text: `${p.name} dihapus. Tiketnya tidak berlaku lagi.` })
  }

  const next = queue[0]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Button variant={panel === 'import' ? 'primary' : 'ghost'} onClick={() => setPanel(panel === 'import' ? 'none' : 'import')}>
          Impor CSV / tempel daftar
        </Button>
        <Button variant={panel === 'add' ? 'primary' : 'ghost'} onClick={() => setPanel(panel === 'add' ? 'none' : 'add')}>
          + Tambah satu peserta
        </Button>
      </div>

      {panel === 'import' && (
        <ImportPanel
          event={event}
          people={people}
          onDone={(rows, text) => {
            patchPeople(rows)
            setMsg({ tone: 'ok', text })
            setPanel('none')
          }}
        />
      )}
      {panel === 'add' && (
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-extrabold">Tambah peserta</h2>
          <ParticipantForm
            prefixHint={makeCode(event.code_prefix, maxCodeNumber(event.code_prefix, people.map((p) => p.code)) + 1)}
            submitLabel="Tambahkan"
            onSubmit={addOne}
            onCancel={() => setPanel('none')}
          />
        </Card>
      )}

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      {people.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-4 bg-mist p-4 sm:p-5">
          <div>
            <p className="text-lg font-extrabold">Kirim tiket lewat WhatsApp</p>
            <p className="text-sm text-mute">
              {queue.length
                ? `${queue.length} peserta belum dikirimi. Tekan tombol, WhatsApp terbuka dengan pesan siap kirim, lalu tekan Kirim di WhatsApp.`
                : counts.nophone
                  ? `Semua peserta yang punya nomor WA sudah dikirimi. ${counts.nophone} peserta tanpa nomor: salin link tiketnya manual.`
                  : 'Semua tiket sudah dikirim.'}
            </p>
          </div>
          {next?.phone && (
            <a
              href={waLink(next.phone, fillTemplate(event.wa_template, event, next.p))}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => markSent(next.p)}
              className={btnClass('accent')}
            >
              Kirim ke {next.p.name.split(' ')[0]} ({next.p.code})
            </a>
          )}
        </Card>
      )}

      {people.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, kode, nomor" className="max-w-xs" />
          {(
            [
              ['all', 'Semua'],
              ['unsent', 'Belum dikirim'],
              ['sent', 'Sudah dikirim'],
              ['nophone', 'Tanpa nomor WA'],
            ] as [Filter, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={cn(
                'min-h-10 rounded-full border px-3.5 text-sm font-semibold',
                filter === k ? 'border-lagoon bg-lagoon text-white' : 'border-line bg-card text-ink hover:bg-mist'
              )}
            >
              {label} <span className="tabular-nums opacity-70">{counts[k]}</span>
            </button>
          ))}
        </div>
      )}

      {people.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {shown.map(({ p, phone }) => (
            <li key={p.id} className="p-4">
              {editing === p.id ? (
                <ParticipantForm
                  initial={p}
                  submitLabel="Simpan"
                  onSubmit={(v) => saveEdit(p, v)}
                  onCancel={() => setEditing(null)}
                  onDelete={() => remove(p)}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold tabular-nums text-coral">{p.code}</span>
                      <span className="font-bold">{p.name}</span>
                      {p.payment_status && <Badge tone={isUnpaid(p.payment_status) ? 'warn' : 'neutral'}>{p.payment_status}</Badge>}
                      {p.checked_in_at && <Badge tone="ok">Hadir</Badge>}
                    </div>
                    <div className="mt-0.5 text-sm text-mute">
                      {[p.phone, p.email, p.note].filter(Boolean).join(' · ') || 'Belum ada kontak'}
                    </div>
                    <div className="mt-1 text-sm">
                      {p.sent_at ? (
                        <span className="text-ok">
                          Terkirim {fmtDateTime(p.sent_at)}{' '}
                          <button onClick={() => unmarkSent(p)} className="ml-1 font-semibold text-mute underline">
                            batalkan
                          </button>
                        </span>
                      ) : (
                        <span className="text-mute">Belum dikirim</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {phone ? (
                      <a
                        href={waLink(phone, fillTemplate(event.wa_template, event, p))}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markSent(p)}
                        className={btnClass(p.sent_at ? 'ghost' : 'primary', 'sm')}
                      >
                        {p.sent_at ? 'Kirim ulang' : 'Kirim WA'}
                      </a>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => copyLink(p)}>
                        Salin link
                      </Button>
                    )}
                    <a href={`/t/${p.token}`} target="_blank" rel="noopener noreferrer" className={btnClass('ghost', 'sm')}>
                      Lihat tiket
                    </a>
                    <Button size="sm" variant="quiet" onClick={() => setEditing(p.id)}>
                      Ubah
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
          {shown.length === 0 && <li className="p-6 text-center text-mute">Tidak ada peserta yang cocok.</li>}
        </ul>
      )}
    </div>
  )
}
