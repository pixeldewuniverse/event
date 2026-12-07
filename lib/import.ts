import Papa from 'papaparse'

export type ImportRow = {
  no: string
  name: string
  phone: string
  email: string
  instagram: string
  payment_status: string
  note: string
}

const COLS: Record<Exclude<keyof ImportRow, never>, RegExp> = {
  no: /^(no\.?|nomor|id|#)$/,
  name: /^(nama|name|nama lengkap|full name|nama peserta)$/,
  phone: /whatsapp|^wa$|^no\.? ?(hp|wa|telp)|^hp$|phone|telp|telepon|handphone/,
  email: /e-?mail/,
  instagram: /instagram|^ig$/,
  payment_status: /status|payment|bayar|pembayaran/,
  note: /remark|catatan|keterangan|note|sumber|source/,
}

/**
 * Parses CSV / pasted spreadsheet text. Finds a header row containing Name/Nama
 * anywhere in the first 15 rows (exports often have a title row first).
 * Without a header: column 1 = name, column 2 = phone.
 */
export function parseParticipants(text: string): ImportRow[] {
  const { data } = Papa.parse<string[]>(text.replace(/^﻿/, '').trim(), { skipEmptyLines: false })
  const rows = data.map((r) => r.map((c) => (c ?? '').trim()))
  const h = rows.findIndex((r, i) => i < 15 && r.some((c) => COLS.name.test(c.toLowerCase())))
  const blank: ImportRow = { no: '', name: '', phone: '', email: '', instagram: '', payment_status: '', note: '' }

  if (h < 0) {
    return rows.filter((r) => r[0]).map((r) => ({ ...blank, name: r[0], phone: r[1] ?? '' }))
  }

  const header = rows[h].map((c) => c.toLowerCase())
  const idx = Object.fromEntries(
    (Object.keys(COLS) as (keyof ImportRow)[]).map((k) => [k, header.findIndex((c) => COLS[k].test(c))])
  ) as Record<keyof ImportRow, number>
  // "No. HP" must not be read as the row number
  if (idx.no >= 0 && idx.no === idx.phone) idx.no = -1

  return rows
    .slice(h + 1)
    .map((r) => {
      const out = { ...blank }
      for (const k of Object.keys(idx) as (keyof ImportRow)[]) if (idx[k] >= 0) out[k] = r[idx[k]] ?? ''
      return out
    })
    .filter((r) => r.name)
}
