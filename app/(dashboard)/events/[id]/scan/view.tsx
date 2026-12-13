'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import jsQR from 'jsqr'
import { Input } from '@/components/ui'
import { useEventData } from '@/hooks/useEventData'
import { createClient } from '@/lib/supabase/client'
import { cn, fmtTime, isUnpaid } from '@/lib/utils'
import type { CheckInResult } from '@/types'

type Shown = { tone: 'ok' | 'warn' | 'bad' | 'idle'; label: string; big: string; note: string }
type Log = { at: number; tone: Shown['tone']; text: string }

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** QR content -> what to look up. New tickets hold the ticket URL; old static tickets hold "YG1|code|name|sig". */
function parseScan(text: string): { token?: string; code?: string } | null {
  const t = text.trim()
  const url = /\/t\/([0-9a-f-]{36})/i.exec(t)
  if (url) return { token: url[1] }
  if (UUID.test(t) && t.length === 36) return { token: t }
  const legacy = t.split('|')
  if (legacy[0] === 'YG1' && legacy[1]) return { code: legacy[1] }
  return null
}

export function ScanPage() {
  const { id } = useParams<{ id: string }>()
  const { event, people, error } = useEventData(id)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef(0)
  const busyRef = useRef(false)
  const lastRef = useRef<{ text: string; at: number }>({ text: '', at: 0 })
  const audioRef = useRef<AudioContext | null>(null)
  const [live, setLive] = useState(false)
  const [camErr, setCamErr] = useState<string | null>(null)
  const [shown, setShown] = useState<Shown>({ tone: 'idle', label: 'Siap scan', big: 'Arahkan kamera ke QR', note: 'Hasil muncul di sini.' })
  const [flash, setFlash] = useState(0)
  const [log, setLog] = useState<Log[]>([])
  const [manual, setManual] = useState('')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')

  // Remember the camera choice per device (e.g. a crew phone on a stand uses the front camera)
  useEffect(() => {
    try {
      if (localStorage.getItem('scanner-facing') === 'user') queueMicrotask(() => setFacing('user'))
    } catch {}
  }, [])

  const feedback = useCallback((s: Shown) => {
    setShown(s)
    setFlash((n) => n + 1)
    setLog((l) => [{ at: Date.now(), tone: s.tone, text: `${s.big} — ${s.label}` }, ...l].slice(0, 12))
    try {
      navigator.vibrate?.(s.tone === 'ok' ? 80 : [60, 60, 60])
    } catch {}
    try {
      const ctx = audioRef.current
      if (ctx) {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.frequency.value = s.tone === 'ok' ? 880 : s.tone === 'warn' ? 520 : 220
        g.gain.value = 0.15
        o.connect(g)
        g.connect(ctx.destination)
        o.start()
        o.stop(ctx.currentTime + (s.tone === 'ok' ? 0.12 : 0.3))
      }
    } catch {}
  }, [])

  const submit = useCallback(
    async (q: { token?: string; code?: string }) => {
      if (busyRef.current) return
      busyRef.current = true
      const { data, error } = await createClient().rpc('checkin_check_in', {
        p_event: id,
        p_token: q.token ?? null,
        p_code: q.code ?? null,
      })
      busyRef.current = false
      if (error) return feedback({ tone: 'bad', label: 'Gagal', big: 'Tidak terhubung', note: error.message })
      const r = data as CheckInResult
      if (r.status === 'ok') {
        if (isUnpaid(r.payment_status))
          feedback({ tone: 'warn', label: 'Check-in tercatat — BELUM BAYAR', big: r.name!, note: `${r.code} · tagih pembayaran di meja` })
        else feedback({ tone: 'ok', label: 'Berhasil check-in', big: r.name!, note: [r.code, r.payment_status].filter(Boolean).join(' · ') })
      } else if (r.status === 'already')
        feedback({ tone: 'warn', label: 'Sudah check-in', big: r.name!, note: `Masuk pukul ${fmtTime(r.checked_in_at)} · ${r.code}` })
      else if (r.status === 'wrong_event')
        feedback({ tone: 'bad', label: 'Event lain', big: r.name!, note: `Tiket ini untuk "${r.event_name}".` })
      else feedback({ tone: 'bad', label: 'Ditolak', big: 'Tiket tidak ditemukan', note: 'Tiket mungkin sudah dihapus atau salah ketik.' })
    },
    [id, feedback]
  )

  const handleText = useCallback(
    (text: string) => {
      const now = Date.now()
      if (text === lastRef.current.text && now - lastRef.current.at < 3000) return
      lastRef.current = { text, at: now }
      const q = parseScan(text)
      if (!q) return feedback({ tone: 'bad', label: 'Ditolak', big: 'Bukan QR tiket', note: 'QR ini bukan tiket dari aplikasi ini.' })
      submit(q)
    },
    [feedback, submit]
  )

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setLive(false)
  }, [])

  const handleRef = useRef(handleText)
  useEffect(() => {
    handleRef.current = handleText
  }, [handleText])

  async function start(face: 'environment' | 'user' = facing) {
    setCamErr(null)
    cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    try {
      // Unlock the beep sound; never wait on it, some browsers leave resume() pending
      audioRef.current ??= new AudioContext()
      audioRef.current.resume().catch(() => {})
    } catch {}
    try {
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: face } }, audio: false })
      } catch (err) {
        // Device without the requested camera: take whatever camera exists
        if (err instanceof DOMException && err.name === 'NotAllowedError') throw err
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }
      streamRef.current = stream
      const v = videoRef.current!
      v.srcObject = stream
      await v.play()
      setLive(true)
      const loop = () => {
        const c = canvasRef.current
        if (c && v.readyState >= 2 && v.videoWidth) {
          const w = 640
          const h = Math.round((v.videoHeight / v.videoWidth) * w)
          c.width = w
          c.height = h
          const ctx = c.getContext('2d', { willReadFrequently: true })!
          ctx.drawImage(v, 0, 0, w, h)
          const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })
          if (hit?.data) handleRef.current(hit.data)
        }
        rafRef.current = requestAnimationFrame(loop)
      }
      rafRef.current = requestAnimationFrame(loop)
    } catch (e) {
      setCamErr(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser.'
          : 'Kamera tidak bisa dibuka. Pastikan situs dibuka lewat HTTPS dan tidak ada aplikasi lain yang memakai kamera.'
      )
    }
  }

  useEffect(() => stop, [stop])

  function switchCamera() {
    const next = facing === 'environment' ? 'user' : 'environment'
    setFacing(next)
    try {
      localStorage.setItem('scanner-facing', next)
    } catch {}
    if (live) start(next)
  }

  function onManual(e: FormEvent) {
    e.preventDefault()
    const v = manual.trim()
    if (!v) return
    const q = parseScan(v) ?? { code: v.toUpperCase() }
    lastRef.current = { text: '', at: 0 }
    submit(q)
    setManual('')
  }

  const hadir = people.filter((p) => p.checked_in_at).length

  return (
    <main className="flex flex-1 flex-col bg-[#0b1618] text-white">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href={`/events/${id}`} className="text-sm font-semibold text-white/70 hover:text-white">
              ← {event?.name ?? 'Kembali'}
            </Link>
            <h1 className="text-2xl font-extrabold">Scanner check-in</h1>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold tabular-nums">
              {hadir}
              <span className="text-lg text-white/60"> / {people.length}</span>
            </div>
            <div className="text-sm text-white/60">hadir</div>
          </div>
        </div>
        {error && <p className="mt-3 rounded-xl bg-bad/20 px-4 py-3 text-sm">{error}</p>}

        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            <div className="relative grid aspect-square place-items-center overflow-hidden rounded-3xl bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className={cn('absolute inset-0 size-full object-cover', facing === 'user' && '-scale-x-100', !live && 'hidden')}
              />
              {live && (
                <div className="pointer-events-none absolute inset-[16%] rounded-3xl border-4 border-white/85 shadow-[0_0_0_999px_rgba(0,0,0,.35)]" />
              )}
              {!live && (
                <div className="max-w-xs p-6 text-center">
                  <p className="text-lg font-semibold">Kamera belum aktif</p>
                  <p className="mt-1 text-sm text-white/60">Tekan “Mulai kamera”, lalu arahkan ke QR di HP atau kartu peserta.</p>
                </div>
              )}
            </div>
            <canvas ref={canvasRef} hidden />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={live ? stop : () => start()}
                className={cn('min-h-12 flex-1 rounded-xl px-5 font-bold', live ? 'bg-white/10 text-white' : 'bg-coral text-white')}
              >
                {live ? 'Stop kamera' : 'Mulai kamera'}
              </button>
              <button onClick={switchCamera} className="min-h-12 rounded-xl bg-white/10 px-4 font-semibold">
                {facing === 'environment' ? 'Pakai kamera depan' : 'Pakai kamera belakang'}
              </button>
            </div>
            <p className="mt-2 text-sm text-white/50">Kamera aktif: {facing === 'environment' ? 'belakang' : 'depan'}</p>
            {camErr && <p className="mt-3 rounded-xl bg-bad/20 px-4 py-3 text-sm">{camErr}</p>}
            <form onSubmit={onManual} className="mt-3 flex gap-2">
              <Input
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                placeholder={`Ketik kode, mis. ${event?.code_prefix ?? 'TK'}-001`}
                className="border-white/15 bg-white/5 text-white placeholder:text-white/40"
              />
              <button className="min-h-11 whitespace-nowrap rounded-xl bg-white/10 px-4 font-semibold">Check-in</button>
            </form>
          </div>

          <div className="space-y-4">
            <div
              key={flash}
              role="status"
              aria-live="polite"
              className={cn(
                'animate-pop min-h-52 rounded-3xl p-6',
                shown.tone === 'idle' && 'bg-white/5',
                shown.tone === 'ok' && 'bg-ok',
                shown.tone === 'warn' && 'bg-warn text-[#1a1300]',
                shown.tone === 'bad' && 'bg-bad'
              )}
            >
              <div className="font-semibold opacity-90">{shown.label}</div>
              <div className="my-2 text-3xl font-extrabold leading-tight text-balance sm:text-4xl">{shown.big}</div>
              <div className="opacity-90">{shown.note}</div>
            </div>
            {log.length > 0 && (
              <div>
                <h2 className="mb-2 text-sm font-semibold text-white/60">Scan terakhir di HP ini</h2>
                <ul className="space-y-1.5 text-sm">
                  {log.map((l) => (
                    <li key={l.at} className="flex gap-3">
                      <span className="tabular-nums text-white/50">{fmtTime(new Date(l.at).toISOString())}</span>
                      <span
                        className={cn(
                          'mt-1.5 size-2 flex-none rounded-full',
                          l.tone === 'ok' ? 'bg-ok' : l.tone === 'warn' ? 'bg-warn' : 'bg-bad'
                        )}
                      />
                      <span className="text-white/85">{l.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
