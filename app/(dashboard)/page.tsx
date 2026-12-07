'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { EventForm } from '@/components/events/EventForm'
import { Button, Card, Notice } from '@/components/ui'
import { createClient, supabaseConfigured } from '@/lib/supabase/client'
import { eventWhen } from '@/lib/utils'
import type { EventInput, EventRow } from '@/types'

type EventWithCounts = EventRow & { participants: { checked_in_at: string | null; sent_at: string | null }[] }

export default function EventsPage() {
  const router = useRouter()
  const [events, setEvents] = useState<EventWithCounts[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notAdmin, setNotAdmin] = useState(false)
  const [creating, setCreating] = useState(false)
  const [todayStr, setTodayStr] = useState('')

  useEffect(() => {
    if (!supabaseConfigured) {
      queueMicrotask(() => setError('Supabase belum dikonfigurasi. Lihat README untuk langkah setup.'))
      return
    }
    const today = new Date()
    queueMicrotask(() =>
      setTodayStr(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`)
    )
    const sb = createClient()
    ;(async () => {
      const [admin, res] = await Promise.all([
        sb.rpc('checkin_is_admin'),
        sb.from('checkin_events').select('*, participants:checkin_participants(checked_in_at, sent_at)').order('event_date', { ascending: false, nullsFirst: true }),
      ])
      if (admin.data === false) setNotAdmin(true)
      if (res.error) setError(res.error.message)
      else setEvents(res.data as EventWithCounts[])
    })()
  }, [])

  async function create(v: EventInput) {
    const { data, error } = await createClient().from('checkin_events').insert(v).select('id').single()
    if (error) return error.message
    router.push(`/events/${data.id}`)
    return null
  }

  const upcoming = (events ?? []).filter((e) => !e.event_date || e.event_date >= todayStr)
  const past = (events ?? []).filter((e) => e.event_date && e.event_date < todayStr)

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">Event</h1>
          <p className="text-mute">Buat event, impor peserta, kirim tiket QR, lalu scan di hari H.</p>
        </div>
        {!creating && (
          <Button variant="accent" onClick={() => setCreating(true)}>
            + Event baru
          </Button>
        )}
      </div>

      <div className="mt-6 space-y-4">
        {notAdmin && (
          <Notice tone="bad">
            Akun ini belum terdaftar sebagai admin, jadi data event tidak bisa dibuka. Tambahkan akun ke tabel{' '}
            <code>checkin_admins</code> di Supabase (lihat README).
          </Notice>
        )}
        {error && <Notice tone="bad">{error}</Notice>}

        {creating && (
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-xl font-extrabold">Event baru</h2>
            <EventForm submitLabel="Buat event" onSubmit={create} onCancel={() => setCreating(false)} />
          </Card>
        )}

        {events === null && !error && <p className="text-mute">Memuat event…</p>}

        {events && events.length === 0 && !creating && (
          <Card className="p-8 text-center">
            <p className="text-lg font-semibold">Belum ada event.</p>
            <p className="text-mute">Mulai dengan membuat event pertama.</p>
            <Button variant="primary" className="mt-4" onClick={() => setCreating(true)}>
              Buat event
            </Button>
          </Card>
        )}

        {upcoming.length > 0 && <EventGrid title="Mendatang" events={upcoming} />}
        {past.length > 0 && <EventGrid title="Sudah lewat" events={past} muted />}
      </div>
    </main>
  )
}

function EventGrid({ title, events, muted }: { title: string; events: EventWithCounts[]; muted?: boolean }) {
  return (
    <section className="pt-2">
      <h2 className="mb-3 text-sm font-semibold text-mute">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((e) => {
          const ps = e.participants ?? []
          const total = ps.length
          const hadir = ps.filter((p) => p.checked_in_at).length
          const sent = ps.filter((p) => p.sent_at).length
          return (
            <Link
              key={e.id}
              href={`/events/${e.id}`}
              className={`group overflow-hidden rounded-2xl border border-line bg-card transition-colors hover:border-coral focus-visible:outline-3 focus-visible:outline-coral ${muted ? 'opacity-75' : ''}`}
            >
              <div className="relative h-20 overflow-hidden bg-lagoon">
                <span className="absolute -right-6 -top-10 size-28 rounded-full bg-coral" aria-hidden />
                <span className="absolute -bottom-16 right-10 size-32 rounded-full bg-white/10" aria-hidden />
                <span className="absolute bottom-3 left-4 font-semibold text-white/85">{eventWhen(e) || 'Tanggal belum diatur'}</span>
              </div>
              <div className="p-4">
                <h3 className="text-xl font-extrabold leading-snug">{e.name}</h3>
                {e.venue && <p className="text-mute">{e.venue}</p>}
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-mute">Peserta</dt>
                    <dd className="text-lg font-bold tabular-nums">{total}</dd>
                  </div>
                  <div>
                    <dt className="text-mute">Terkirim</dt>
                    <dd className="text-lg font-bold tabular-nums">{sent}</dd>
                  </div>
                  <div>
                    <dt className="text-mute">Hadir</dt>
                    <dd className="text-lg font-bold tabular-nums text-ok">{hadir}</dd>
                  </div>
                </dl>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
