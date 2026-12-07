import QRCode from 'qrcode'
import { eventWhen, safeFileName, ticketUrl } from '@/lib/utils'
import type { EventRow, Participant } from '@/types'

export const toCard = (e: EventRow, p: Pick<Participant, 'name' | 'code' | 'token'>): CardData => ({
  name: p.name,
  code: p.code,
  qrText: ticketUrl(p.token),
  eventName: e.name,
  when: eventWhen(e),
  venue: e.venue,
})

export type CardData = {
  name: string
  code: string
  qrText: string
  eventName: string
  when: string
  venue: string | null
}

const W = 600
const H = 800

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1)
  return t + '…'
}

/** Draws modules on whole pixels: sub-pixel seams make QR codes unreadable. */
export function drawQr(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  const q = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const n = q.modules.size
  const cell = Math.floor(size / n)
  const s = cell * n
  const ox = Math.round(x + (size - s) / 2)
  const oy = Math.round(y + (size - s) / 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(x - 10, y - 10, size + 20, size + 20)
  ctx.fillStyle = '#0e2226'
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.modules.get(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell)
}

export async function renderCard(d: CardData): Promise<HTMLCanvasElement> {
  await document.fonts.ready
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!

  x.fillStyle = '#ffffff'
  x.fillRect(0, 0, W, H)
  x.fillStyle = '#0f4c5c'
  x.fillRect(0, 0, W, 200)
  x.fillStyle = '#ff7a59'
  x.beginPath()
  x.arc(540, 40, 90, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = 'rgba(255,255,255,.12)'
  x.beginPath()
  x.arc(500, 200, 120, Math.PI, 0)
  x.fill()

  x.fillStyle = '#ffffff'
  x.font = `800 40px ${font}`
  x.fillText(fit(x, d.eventName, 470), 36, 92)
  x.font = `400 23px ${font}`
  x.fillText(fit(x, [d.when, d.venue].filter(Boolean).join(' · '), 520), 36, 136)
  x.font = `600 17px ${font}`
  x.globalAlpha = 0.8
  x.fillText('E-TICKET PESERTA', 36, 176)
  x.globalAlpha = 1

  drawQr(x, d.qrText, 130, 240, 340)

  x.textAlign = 'center'
  x.fillStyle = '#0e2226'
  x.font = `800 34px ${font}`
  x.fillText(fit(x, d.name, 540), 300, 650)
  x.fillStyle = '#ff7a59'
  x.font = `600 24px ${font}`
  x.fillText(d.code, 300, 690)
  x.fillStyle = '#5b7175'
  x.font = `400 18px ${font}`
  x.fillText('Tunjukkan QR ini di meja registrasi', 300, 756)
  return c
}

export const canvasToBlob = (c: HTMLCanvasElement, type = 'image/png', q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Gagal membuat gambar'))), type, q))

export const cardFileName = (d: Pick<CardData, 'code' | 'name'>) => `${d.code}-${safeFileName(d.name)}.png`

/** A4, 3×3 cards per page with cut lines. */
export async function cardsPdf(cards: CardData[], title: string, onProgress?: (done: number) => void) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF('p', 'mm', 'a4')
  const cw = 60, ch = 80, gx = 5, gy = 6, x0 = 10, y0 = 20
  for (let i = 0; i < cards.length; i++) {
    const k = i % 9
    if (i && !k) doc.addPage()
    if (!k) {
      doc.setFontSize(10)
      doc.setTextColor(90)
      doc.text(`${title} · gunting di garis`, 10, 13)
    }
    const cx = x0 + (k % 3) * (cw + gx)
    const cy = y0 + Math.floor(k / 3) * (ch + gy)
    const canvas = await renderCard(cards[i])
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', cx, cy, cw, ch)
    doc.setDrawColor(200)
    doc.rect(cx, cy, cw, ch)
    onProgress?.(i + 1)
  }
  return doc.output('blob')
}

export async function cardsZip(cards: CardData[], onProgress?: (done: number) => void) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  for (let i = 0; i < cards.length; i++) {
    zip.file(cardFileName(cards[i]), await canvasToBlob(await renderCard(cards[i])))
    onProgress?.(i + 1)
  }
  return zip.generateAsync({ type: 'blob' })
}
