import { Suspense } from 'react'
import { TicketPage } from './view'

export default function Page() {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-6xl px-4 py-8 text-mute sm:px-6">Memuat…</p>}>
      <TicketPage />
    </Suspense>
  )
}
