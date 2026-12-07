'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function AppHeader() {
  const router = useRouter()
  async function logout() {
    await createClient().auth.signOut()
    router.replace('/login')
    router.refresh()
  }
  return (
    <header className="bg-lagoon text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 font-extrabold">
          <span className="flex gap-1" aria-hidden>
            <span className="size-3.5 rounded-full bg-coral" />
            <span className="size-3.5 rounded-full bg-white/35" />
          </span>
          Event Check-in
        </Link>
        <button onClick={logout} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-white/85 hover:bg-white/10">
          Keluar
        </button>
      </div>
    </header>
  )
}
