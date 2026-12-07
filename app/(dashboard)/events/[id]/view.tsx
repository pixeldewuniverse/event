'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { AttendanceTab } from '@/components/events/AttendanceTab'
import { CardsTab } from '@/components/events/CardsTab'
import { ParticipantsTab } from '@/components/events/ParticipantsTab'
import { SettingsTab } from '@/components/events/SettingsTab'
import { btnClass, Notice } from '@/components/ui'
import { useEventData } from '@/hooks/useEventData'
import { cn, eventWhen } from '@/lib/utils'

const TABS = [
  { key: 'peserta', label: 'Peserta & kirim' },
  { key: 'kartu', label: 'Kartu QR' },
  { key: 'hadir', label: 'Kehadiran' },
  { key: 'atur', label: 'Pengaturan' },
] as const
type Tab = (typeof TABS)[number]['key']

export function EventPage() {
  const { id } = useParams<{ id: string }>()
  const data = useEventData(id)
  const { event, people, loading, error } = data
  const [tab, setTab] = useState<Tab>('peserta')

  if (loading) return <p className="mx-auto w-full max-w-6xl px-4 py-8 text-mute sm:px-6">Memuat event…</p>
  if (error || !event)
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-8 sm:px-6">
        <Notice tone="bad">{error ?? 'Event tidak ditemukan.'}</Notice>
        <Link href="/" className={btnClass()}>
          ← Kembali ke daftar event
        </Link>
      </div>
    )

  const hadir = people.filter((p) => p.checked_in_at).length
  const sent = people.filter((p) => p.sent_at).length

  return (
    <main className="flex flex-1 flex-col">
      <section className="relative overflow-hidden bg-lagoon text-white">
        <span className="absolute -right-12 -top-16 size-32 rounded-full bg-coral sm:-right-10 sm:size-48" aria-hidden />
        <span className="absolute -bottom-28 right-24 hidden size-56 rounded-full bg-white/10 sm:block" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <Link href="/" className="text-sm font-semibold text-white/75 hover:text-white">
            ← Semua event
          </Link>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-extrabold leading-[1.05] text-balance sm:text-5xl">{event.name}</h1>
              <p className="mt-2 text-white/85">{[eventWhen(event), event.venue].filter(Boolean).join(' · ') || 'Atur tanggal & lokasi di Pengaturan'}</p>
            </div>
            <Link href={`/events/${id}/scan`} className={cn(btnClass('accent'), 'shadow-lg')}>
              Buka scanner
            </Link>
          </div>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
            {[
              ['Peserta', people.length],
              ['Tiket terkirim', sent],
              ['Hadir', hadir],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-white/70">{k}</dt>
                <dd className="text-2xl font-extrabold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <nav className="mt-5 flex gap-1 overflow-x-auto" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'min-h-12 flex-none rounded-t-xl px-4 font-semibold',
                  tab === t.key ? 'bg-bg text-ink' : 'text-white/80 hover:bg-white/10'
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {tab === 'peserta' && <ParticipantsTab event={event} data={data} />}
        {tab === 'kartu' && <CardsTab event={event} people={people} />}
        {tab === 'hadir' && <AttendanceTab event={event} data={data} />}
        {tab === 'atur' && <SettingsTab event={event} data={data} />}
      </div>
    </main>
  )
}
