import QRCode from 'qrcode'
import { normalizeLayout, type CardLayout } from '@/lib/card-layout'
import { eventWhen, safeFileName, ticketUrl } from '@/lib/utils'
import type { EventRow, Participant } from '@/types'

export const toCard = (
  e: Pick<EventRow, 'name' | 'event_date' | 'event_time' | 'venue' | 'template_url' | 'card_layout'>,
  p: Pick<Participant, 'name' | 'code' | 'token'>
): CardData => ({
  name: p.name,
  code: p.code,
  qrText: ticketUrl(p.token),
  eventName: e.name,
  when: eventWhen(e),
  venue: e.venue,
  template: e.template_url ? { url: e.template_url, layout: normalizeLayout(e.card_layout) } : undefined,
})

export type CardData = {
  name: string
  code: string
  qrText: string
  eventName: string
  when: string
  venue: string | null
  /** Uploaded design; when present it replaces the built-in card design. */
  template?: { url: string; layout: CardLayout }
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

const images = new Map<string, Promise<HTMLImageElement>>()

/** Loads (and caches) a template image with CORS so the canvas can be exported. */
export function loadImage(url: string) {
  let p = images.get(url)
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = () => {
        images.delete(url)
        reject(new Error('Gambar template tidak bisa dimuat.'))
      }
      img.src = url
    })
    images.set(url, p)
  }
  return p
}

const MAX_TEMPLATE_WIDTH = 1200

/** Draws QR + text onto an uploaded design. Exported for the live preview in settings. */
export function drawOnTemplate(
  img: HTMLImageElement,
  layout: CardLayout,
  d: Pick<CardData, 'name' | 'code' | 'qrText'>,
  font: string,
  canvas = document.createElement('canvas')
) {
  const k = Math.min(1, MAX_TEMPLATE_WIDTH / img.naturalWidth)
  const W = Math.round(img.naturalWidth * k)
  const H = Math.round(img.naturalHeight * k)
  canvas.width = W
  canvas.height = H
  const x = canvas.getContext('2d')!
  x.drawImage(img, 0, 0, W, H)

  // QR with its own white quiet zone so it scans on any background
  const size = Math.round(layout.qr.size * W)
  const qx = Math.round(layout.qr.x * W)
  const qy = Math.round(layout.qr.y * H)
  const q = QRCode.create(d.qrText, { errorCorrectionLevel: 'M' })
  const n = q.modules.size
  const cell = Math.max(1, Math.floor(size / (n + 6)))
  const s = cell * n
  const ox = qx + Math.round((size - s) / 2)
  const oy = qy + Math.round((size - s) / 2)
  x.fillStyle = '#ffffff'
  x.fillRect(qx, qy, size, size)
  x.fillStyle = '#0e2226'
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.modules.get(r, c)) x.fillRect(ox + c * cell, oy + r * cell, cell, cell)

  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  for (const [spot, text, weight] of [
    [layout.name, d.name, 800],
    [layout.code, d.code, 600],
  ] as const) {
    if (!spot.show) continue
    x.fillStyle = spot.color
    x.font = `${weight} ${Math.round(spot.size * W)}px ${font}`
    const max = Math.min(spot.x, 1 - spot.x) * 2 * W * 0.96
    x.fillText(fit(x, text, max), spot.x * W, spot.y * H)
  }
  return canvas
}

export async function renderCard(d: CardData): Promise<HTMLCanvasElement> {
  await document.fonts.ready
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
  if (d.template) return drawOnTemplate(await loadImage(d.template.url), d.template.layout, d, font)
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

/** A4 sheet of cards with cut lines; 9 per page for the built-in design. */
export async function cardsPdf(cards: CardData[], title: string, onProgress?: (done: number) => void) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF('p', 'mm', 'a4')
  if (!cards.length) return doc.output('blob')
  // Card shape follows the design (built-in 3:4, or the uploaded template's ratio)
  const first = await renderCard(cards[0])
  const ratio = first.height / first.width
  const cols = ratio < 0.8 ? 2 : 3
  const gx = 5, gy = 6, x0 = 10, y0 = 20
  let cw = (190 - gx * (cols - 1)) / cols
  let ch = cw * ratio
  if (ch > 257) {
    ch = 257
    cw = ch / ratio
  }
  const rows = Math.max(1, Math.floor((257 + gy) / (ch + gy)))
  const perPage = cols * rows
  for (let i = 0; i < cards.length; i++) {
    const k = i % perPage
    if (i && !k) doc.addPage()
    if (!k) {
      doc.setFontSize(10)
      doc.setTextColor(90)
      doc.text(`${title} · gunting di garis`, 10, 13)
    }
    const cx = x0 + (k % cols) * (cw + gx)
    const cy = y0 + Math.floor(k / cols) * (ch + gy)
    const canvas = i === 0 ? first : await renderCard(cards[i])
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
