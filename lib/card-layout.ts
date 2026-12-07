/**
 * Positions on an uploaded card template, as fractions of the template size,
 * so the same layout works at any image resolution.
 *  - qr: x/y = top-left corner, size = fraction of template width
 *  - text: x/y = centre of the text baseline, size = font size as fraction of width
 */
export type TextSpot = { show: boolean; x: number; y: number; size: number; color: string }
export type CardLayout = {
  qr: { x: number; y: number; size: number }
  name: TextSpot
  code: TextSpot
}

export const DEFAULT_LAYOUT: CardLayout = {
  qr: { x: 0.25, y: 0.3, size: 0.5 },
  name: { show: true, x: 0.5, y: 0.8, size: 0.06, color: '#111111' },
  code: { show: true, x: 0.5, y: 0.86, size: 0.042, color: '#ff7a59' },
}

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback

const color = (c: unknown, fallback: string) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback)

function spot(s: Partial<TextSpot> | undefined, d: TextSpot): TextSpot {
  return {
    show: typeof s?.show === 'boolean' ? s.show : d.show,
    x: clamp(s?.x, 0, 1, d.x),
    y: clamp(s?.y, 0, 1, d.y),
    size: clamp(s?.size, 0.015, 0.2, d.size),
    color: color(s?.color, d.color),
  }
}

/** Accepts whatever came from the database and returns a safe, complete layout. */
export function normalizeLayout(raw: unknown): CardLayout {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CardLayout>
  const size = clamp(r.qr?.size, 0.15, 0.9, DEFAULT_LAYOUT.qr.size)
  return {
    qr: {
      size,
      x: clamp(r.qr?.x, 0, 1 - size, DEFAULT_LAYOUT.qr.x),
      y: clamp(r.qr?.y, 0, 0.98, DEFAULT_LAYOUT.qr.y),
    },
    name: spot(r.name, DEFAULT_LAYOUT.name),
    code: spot(r.code, DEFAULT_LAYOUT.code),
  }
}
