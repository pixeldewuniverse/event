'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import QRCode from 'qrcode'
import { createClient, supabaseConfigured } from '@/lib/supabase/client'
import { normalizeLayout } from '@/lib/card-layout'
import { canvasToBlob, cardFileName, renderCard, type CardData } from '@/lib/ticket-card'
import { downloadBlob, eventWhen, fmtTime, formatDate } from '@/lib/utils'
import type { TicketInfo } from '@/types'

function cardOf(row: TicketInfo, token: string): CardData {
  return {
    name: row.name,
    code: row.code,
    qrText: `${window.location.origin}/t/${token}`,
    eventName: row.event_name,
    when: eventWhen(row),
    venue: row.venue,
    template: row.template_url ? { url: row.template_url, layout: normalizeLayout(row.card_layout) } : undefined,
  }
}


export function TicketPage() {
  const { token } = useParams<{ token: string }>()
  const [t, setT] = useState<TicketInfo | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'error'>('loading')
  const [svg, setSvg] = useState('')
  const [themed, setThemed] = useState<string | null>(null)

  useEffect(() => {
    if (!supabaseConfigured || !/^[0-9a-f-]{36}$/i.test(token)) {
      queueMicrotask(() => setState(supabaseConfigured ? 'missing' : 'error'))
      return
    }
    ;(async () => {
      const { data, error } = await createClient().rpc('checkin_get_ticket', { p_token: token })
      if (error) return setState('error')
      const row = (data as TicketInfo[] | null)?.[0]
      if (!row) return setState('missing')
      setT(row)
      setState('ok')
      document.title = `Tiket ${row.event_name}`
      if (row.template_url) {
        try {
          setThemed((await renderCard(cardOf(row, token))).toDataURL('image/png'))
        } catch {
          // Template image unavailable: fall back to the built-in ticket layout
        }
      }
    })()
    QRCode.toString(`${window.location.origin}/t/${token}`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0e2226', light: '#ffffff' } }).then(
      setSvg
    )
  }, [token])

  async function save() {
    if (!t) return
    const card = cardOf(t, token)
    let canvas: HTMLCanvasElement
    try {
      canvas = await renderCard(card)
    } catch {
      canvas = await renderCard({ ...card, template: undefined })
    }
    downloadBlob(await canvasToBlob(canvas), cardFileName(card))
  }

  if (state !== 'ok' || !t)
    return (
      <main className="grid flex-1 place-items-center bg-lagoon px-6 py-16 text-center text-white">
        <div className="max-w-sm">
          {state === 'loading' ? (
            <p className="text-lg">Memuat tiket…</p>
          ) : (
            <>
              <p className="text-2xl font-extrabold">{state === 'missing' ? 'Tiket tidak ditemukan' : 'Tiket belum bisa dibuka'}</p>
              <p className="mt-2 text-white/80">
                {state === 'missing'
                  ? 'Link ini tidak berlaku. Hubungi panitia untuk mendapatkan tiket yang benar.'
                  : 'Terjadi gangguan koneksi. Coba muat ulang halaman ini.'}
              </p>
            </>
          )}
        </div>
      </main>
    )

  if (themed)
    return (
      <main className="flex flex-1 justify-center bg-[#0b1618] px-4 py-6 sm:py-12">
        <div className="w-full max-w-md space-y-4">
          {t.checked_in_at && (
            <p className="rounded-xl bg-ok px-4 py-2 text-center text-sm font-semibold text-white">Sudah check-in pukul {fmtTime(t.checked_in_at)}</p>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={themed} alt={`Tiket ${t.event_name} untuk ${t.name}, kode ${t.code}`} className="w-full rounded-3xl shadow-2xl" />
          <p className="text-center text-sm text-white/70">Tunjukkan QR ini di meja registrasi. Naikkan kecerahan layar.</p>
          <div className="space-y-3 rounded-3xl bg-white p-5 text-[15px] text-[#0e2226]">
            {[
              ['Tanggal', formatDate(t.event_date)],
              ['Jam', t.event_time],
              ['Lokasi', t.venue],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex gap-4">
                  <span className="w-20 flex-none text-[#5b7175]">{k}</span>
                  <span className="font-semibold">{v}</span>
                </div>
              ))}
            {t.description && <p className="whitespace-pre-line rounded-2xl bg-[#e4f0f1] p-4 leading-relaxed">{t.description}</p>}
            <button
              onClick={save}
              className="min-h-12 w-full rounded-xl bg-lagoon px-5 font-bold text-white hover:bg-lagoon-deep focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              Simpan gambar tiket
            </button>
          </div>
        </div>
      </main>
    )

  return (
    <main className="flex flex-1 justify-center bg-lagoon px-4 py-6 sm:py-12">
      <article className="w-full max-w-md overflow-hidden rounded-3xl bg-white text-[#0e2226] shadow-2xl">
        <header className="relative overflow-hidden bg-lagoon px-6 pb-6 pt-7 text-white">
          <span className="absolute -right-8 -top-10 size-36 rounded-full bg-coral" aria-hidden />
          <span className="absolute -bottom-20 right-6 size-40 rounded-full bg-white/10" aria-hidden />
          <p className="relative text-sm font-semibold text-white/75">E-ticket peserta</p>
          <h1 className="relative mt-1 text-3xl font-extrabold leading-[1.05] text-balance">{t.event_name}</h1>
        </header>

        <div className="relative px-6 pb-2 pt-6 text-center">
          {t.checked_in_at && (
            <p className="mb-4 rounded-xl bg-ok/10 px-4 py-2 text-sm font-semibold text-ok">
              Sudah check-in pukul {fmtTime(t.checked_in_at)}
            </p>
          )}
          <div
            className="mx-auto aspect-square w-full max-w-[280px] [&>svg]:size-full"
            role="img"
            aria-label={`QR tiket ${t.code}`}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="mt-5 text-2xl font-extrabold leading-tight">{t.name}</p>
          <p className="text-lg font-semibold tabular-nums text-coral">{t.code}</p>
          <p className="mt-1 text-sm text-[#5b7175]">Tunjukkan QR ini di meja registrasi. Naikkan kecerahan layar.</p>
        </div>

        <div className="mx-6 my-5 border-t-2 border-dashed border-[#d7e4e6]" />

        <dl className="grid gap-3 px-6 text-[15px]">
          {t.event_date && (
            <div className="flex gap-4">
              <dt className="w-20 flex-none text-[#5b7175]">Tanggal</dt>
              <dd className="font-semibold">{formatDate(t.event_date)}</dd>
            </div>
          )}
          {t.event_time && (
            <div className="flex gap-4">
              <dt className="w-20 flex-none text-[#5b7175]">Jam</dt>
              <dd className="font-semibold">{t.event_time}</dd>
            </div>
          )}
          {t.venue && (
            <div className="flex gap-4">
              <dt className="w-20 flex-none text-[#5b7175]">Lokasi</dt>
              <dd className="font-semibold">{t.venue}</dd>
            </div>
          )}
        </dl>
        {t.description && <p className="mx-6 mt-4 whitespace-pre-line rounded-2xl bg-[#e4f0f1] p-4 text-[15px] leading-relaxed">{t.description}</p>}

        <div className="p-6">
          <button
            onClick={save}
            className="min-h-12 w-full rounded-xl bg-lagoon px-5 font-bold text-white hover:bg-lagoon-deep focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Simpan gambar tiket
          </button>
          <p className="mt-2 text-center text-xs text-[#5b7175]">Simpan supaya tetap bisa ditunjukkan tanpa internet.</p>
        </div>
      </article>
    </main>
  )
}
