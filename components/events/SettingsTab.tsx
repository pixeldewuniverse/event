'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CardDesignTab } from '@/components/events/CardDesignTab'
import { EventForm } from '@/components/events/EventForm'
import { Button, Card, Notice } from '@/components/ui'
import type { useEventData } from '@/hooks/useEventData'
import { createClient } from '@/lib/supabase/client'
import { cn, fillTemplate } from '@/lib/utils'
import type { EventInput, EventRow } from '@/types'

type Data = ReturnType<typeof useEventData>

export function SettingsTab({ event, data }: { event: EventRow; data: Data }) {
  const router = useRouter()
  const [sub, setSub] = useState<'detail' | 'desain'>('detail')
  const [confirm, setConfirm] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const sample = data.people[0] ?? { name: 'Rina Saputri', code: `${event.code_prefix}-001`, token: '00000000-0000-0000-0000-000000000000' }

  async function save(v: EventInput) {
    const { data: row, error } = await createClient().from('checkin_events').update(v).eq('id', event.id).select().single()
    if (error) return error.message
    data.setEvent(row as EventRow)
    return null
  }

  async function remove() {
    const { error } = await createClient().from('checkin_events').delete().eq('id', event.id)
    if (error) return setErr(error.message)
    router.replace('/')
  }

  const nav = (
    <div className="mb-5 inline-flex rounded-xl bg-mist p-1" role="tablist" aria-label="Pengaturan">
      {(
        [
          ['detail', 'Detail event & pesan'],
          ['desain', 'Desain kartu QR'],
        ] as const
      ).map(([k, label]) => (
        <button
          key={k}
          role="tab"
          aria-selected={sub === k}
          onClick={() => setSub(k)}
          className={cn('min-h-10 rounded-lg px-4 text-sm font-semibold', sub === k ? 'bg-card text-ink shadow-sm' : 'text-mute hover:text-ink')}
        >
          {label}
        </button>
      ))}
    </div>
  )

  if (sub === 'desain')
    return (
      <>
        {nav}
        <CardDesignTab event={event} data={data} />
      </>
    )

  return (
    <>
    {nav}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 text-xl font-extrabold">Detail event</h2>
        <EventForm key={event.id} initial={event} submitLabel="Simpan perubahan" showTemplate onSubmit={save} />
        <p className="mt-3 text-sm text-mute">
          Mengubah prefix hanya berlaku untuk peserta baru. Kode dan QR peserta yang sudah ada tidak berubah.
        </p>
      </Card>
      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="mb-2 text-lg font-extrabold">Pratinjau pesan WhatsApp</h2>
          <p className="mb-3 text-sm text-mute">Contoh untuk {sample.name}. Simpan dulu untuk melihat perubahan template.</p>
          <div className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-[#dcf8c6] p-4 text-sm text-[#111b21]">
            {fillTemplate(event.wa_template, event, sample)}
          </div>
        </Card>
        <Card className="border-bad/30 p-5">
          <h2 className="mb-1 text-lg font-extrabold text-bad">Hapus event</h2>
          <p className="mb-3 text-sm text-mute">
            Menghapus event beserta {data.people.length} peserta dan data kehadirannya. Semua link tiket berhenti berfungsi. Tidak bisa
            dibatalkan. Ketik nama event untuk konfirmasi.
          </p>
          <input
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={event.name}
            className="mb-3 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-base"
          />
          {err && <Notice tone="bad">{err}</Notice>}
          <Button variant="danger" disabled={confirm.trim() !== event.name.trim()} onClick={remove}>
            Hapus event permanen
          </Button>
        </Card>
      </div>
    </div>
    </>
  )
}
