'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient, supabaseConfigured } from '@/lib/supabase/client'
import type { EventRow, Participant } from '@/types'

/** Loads one event with its participants and keeps them live via Supabase Realtime. */
export function useEventData(eventId: string) {
  const [event, setEvent] = useState<EventRow | null>(null)
  const [people, setPeople] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!supabaseConfigured) {
      setError('Supabase belum dikonfigurasi.')
      setLoading(false)
      return
    }
    const sb = createClient()
    const [ev, ps] = await Promise.all([
      sb.from('checkin_events').select('*').eq('id', eventId).maybeSingle(),
      sb.from('checkin_participants').select('*').eq('event_id', eventId).order('code'),
    ])
    if (ev.error || ps.error) setError((ev.error ?? ps.error)!.message)
    else if (!ev.data) setError('Event tidak ditemukan atau akun kamu belum terdaftar sebagai admin.')
    else {
      setError(null)
      setEvent(ev.data as EventRow)
      setPeople((ps.data ?? []) as Participant[])
    }
    setLoading(false)
  }, [eventId])

  useEffect(() => {
    if (!supabaseConfigured) {
      queueMicrotask(reload)
      return
    }
    const sb = createClient()
    queueMicrotask(reload)
    const channel = sb
      .channel(`participants-${eventId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'checkin_participants', filter: `event_id=eq.${eventId}` },
        (payload) => {
          setPeople((prev) => {
            if (payload.eventType === 'DELETE') {
              const id = (payload.old as { id?: string }).id
              return prev.filter((p) => p.id !== id)
            }
            const row = payload.new as Participant
            const i = prev.findIndex((p) => p.id === row.id)
            const next = i >= 0 ? prev.map((p) => (p.id === row.id ? row : p)) : [...prev, row]
            return next.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
          })
        }
      )
      .subscribe()
    return () => {
      sb.removeChannel(channel)
    }
  }, [eventId, reload])

  /** Apply a local change immediately (realtime will confirm it). */
  const patchPeople = useCallback((rows: Participant[]) => {
    setPeople((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]))
      rows.forEach((r) => byId.set(r.id, r))
      return [...byId.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
    })
  }, [])

  const removePeople = useCallback((ids: string[]) => {
    const s = new Set(ids)
    setPeople((prev) => prev.filter((p) => !s.has(p.id)))
  }, [])

  return { event, setEvent, people, patchPeople, removePeople, loading, error, reload }
}
