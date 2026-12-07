import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'

const figtree = localFont({
  src: [
    { path: './fonts/figtree-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/figtree-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/figtree-latin-800-normal.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-figtree',
  display: 'swap',
})

export const metadata: Metadata = {
  title: { default: 'Event Check-in', template: '%s · Event Check-in' },
  description: 'Buat event, kirim tiket QR lewat WhatsApp, dan scan kehadiran peserta.',
}

export const viewport: Viewport = {
  themeColor: '#0f4c5c',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${figtree.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  )
}
