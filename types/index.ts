export type EventRow = {
  id: string
  name: string
  event_date: string | null
  event_time: string | null
  venue: string | null
  description: string | null
  code_prefix: string
  wa_template: string | null
  /** Public URL of the uploaded card design, or null for the built-in design */
  template_url: string | null
  /** jsonb; read through normalizeLayout() */
  card_layout: unknown
  created_at: string
}

export type EventInput = Pick<
  EventRow,
  'name' | 'event_date' | 'event_time' | 'venue' | 'description' | 'code_prefix' | 'wa_template'
>

export type Participant = {
  id: string
  event_id: string
  code: string
  name: string
  phone: string | null
  email: string | null
  instagram: string | null
  payment_status: string | null
  note: string | null
  token: string
  sent_at: string | null
  checked_in_at: string | null
  created_at: string
}

export type ParticipantInput = Pick<
  Participant,
  'name' | 'phone' | 'email' | 'instagram' | 'payment_status' | 'note'
> & { code?: string }

export type TicketInfo = {
  name: string
  code: string
  checked_in_at: string | null
  event_name: string
  event_date: string | null
  event_time: string | null
  venue: string | null
  description: string | null
  template_url: string | null
  card_layout: unknown
}

export type CheckInResult = {
  status: 'ok' | 'already' | 'not_found' | 'wrong_event'
  name?: string
  code?: string
  checked_in_at?: string
  payment_status?: string | null
  event_name?: string
}
