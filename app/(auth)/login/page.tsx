'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Field, Input, Notice } from '@/components/ui'
import { createClient, supabaseConfigured } from '@/lib/supabase/client'

/** Usernames without @ sign in as <username>@<domain>, e.g. admin -> admin@pixeldew.xyz */
const LOGIN_DOMAIN = process.env.NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN || 'pixeldew.xyz'
const toEmail = (u: string) => {
  const v = u.trim().toLowerCase()
  return v.includes('@') ? v : `${v}@${LOGIN_DOMAIN}`
}

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await createClient().auth.signInWithPassword({ email: toEmail(email), password })
    if (error) {
      setError(error.message === 'Invalid login credentials' ? 'Username atau password salah.' : error.message)
      setBusy(false)
      return
    }
    const next = new URLSearchParams(window.location.search).get('next')
    router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/')
    router.refresh()
  }

  return (
    <main className="grid flex-1 place-items-center bg-lagoon px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-white">
          <div className="mb-4 flex gap-1.5" aria-hidden>
            <span className="size-5 rounded-full bg-coral" />
            <span className="size-5 rounded-full bg-white/30" />
          </div>
          <h1 className="text-4xl font-extrabold leading-tight">Event Check-in</h1>
          <p className="mt-1 text-white/80">Masuk untuk mengelola event, tiket QR, dan kehadiran.</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-card p-6 shadow-xl">
          {!supabaseConfigured && (
            <Notice tone="bad">
              Supabase belum dikonfigurasi. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di environment.
            </Notice>
          )}
          <Field label="Username">
            <Input
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin"
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" variant="primary" className="w-full" disabled={busy || !supabaseConfigured}>
            {busy ? 'Masuk…' : 'Masuk'}
          </Button>
          <p className="text-sm text-mute">Minta username dan password ke panitia.</p>
        </form>
      </div>
    </main>
  )
}
