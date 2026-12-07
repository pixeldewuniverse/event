import type { EventRow, Participant } from '@/types'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** 0812-3456 / +62 812 / 812... -> 62812... (WhatsApp format). Null if unusable. */
export function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null
  let d = raw.replace(/\D/g, '')
  if (!d) return null
  if (d.startsWith('0')) d = '62' + d.slice(1)
  else if (d.startsWith('8')) d = '62' + d
  return d.length >= 10 && d.length <= 15 ? d : null
}

/** 'YYYY-MM-DD' -> '13 Desember 2026' (parsed as a local date, not UTC). */
export function formatDate(d?: string | null) {
  if (!d) return ''
  const [y, m, day] = d.split('-').map(Number)
  if (!y || !m || !day) return d
  return new Date(y, m - 1, day).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export const eventWhen = (e: Pick<EventRow, 'event_date' | 'event_time'>) =>
  [formatDate(e.event_date), e.event_time].filter(Boolean).join(' · ')

export const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''

export const fmtDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : ''

export const ticketUrl = (token: string) =>
  `${typeof window === 'undefined' ? '' : window.location.origin}/t/${token}`

export const isUnpaid = (s?: string | null) => /unpaid|belum/i.test(s ?? '')

export const DEFAULT_WA_TEMPLATE = `Halo {nama}! 👋

Terima kasih sudah mendaftar *{event}*.
📅 {waktu}
📍 {lokasi}

Ini tiket kamu (kode *{kode}*):
{link}

Tunjukkan QR di link tersebut saat registrasi ya. Sampai jumpa!`

export const TEMPLATE_KEYS = ['{nama}', '{event}', '{waktu}', '{lokasi}', '{kode}', '{link}'] as const

export function fillTemplate(tpl: string | null, e: EventRow, p: Pick<Participant, 'name' | 'code' | 'token'>) {
  const map: Record<string, string> = {
    '{nama}': p.name,
    '{event}': e.name,
    '{waktu}': eventWhen(e) || '-',
    '{lokasi}': e.venue || '-',
    '{kode}': p.code,
    '{link}': ticketUrl(p.token),
  }
  return (tpl || DEFAULT_WA_TEMPLATE).replace(/\{(nama|event|waktu|lokasi|kode|link)\}/g, (k) => map[k] ?? k)
}

export const waLink = (phone: string, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`

export const makeCode = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`

/** Highest numeric suffix among codes with this prefix. */
export function maxCodeNumber(prefix: string, codes: string[]) {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i')
  return codes.reduce((m, c) => {
    const hit = re.exec(c)
    return hit ? Math.max(m, Number(hit[1])) : m
  }, 0)
}

export function toCsv(rows: (string | number | null | undefined)[][]) {
  const q = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`
  return '﻿' + rows.map((r) => r.map(q).join(',')).join('\n')
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export const safeFileName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .trim()
    .replace(/\s+/g, '-') || 'file'
