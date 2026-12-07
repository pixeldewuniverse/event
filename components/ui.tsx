'use client'

import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'accent' | 'ghost' | 'danger' | 'quiet'

export const btnClass = (variant: Variant = 'ghost', size: 'md' | 'sm' = 'md') =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition-colors',
    'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:opacity-50 disabled:pointer-events-none',
    size === 'md' ? 'min-h-11 px-4 text-base' : 'min-h-9 px-3 text-sm',
    variant === 'primary' && 'bg-lagoon text-white hover:bg-lagoon-deep',
    variant === 'accent' && 'bg-coral text-white hover:brightness-95',
    variant === 'ghost' && 'border border-line bg-card text-ink hover:bg-mist',
    variant === 'danger' && 'border border-bad/40 bg-card text-bad hover:bg-bad hover:text-white',
    variant === 'quiet' && 'text-lagoon hover:bg-mist dark:text-[#7cc6d6]'
  )

export function Button({
  variant,
  size,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'sm' }) {
  return <button type="button" className={cn(btnClass(variant, size), className)} {...props} />
}

const fieldClass =
  'w-full rounded-xl border border-line bg-card px-3 py-2.5 text-base text-ink placeholder:text-mute/70 focus-visible:outline-3 focus-visible:outline-coral'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref
) {
  return <input ref={ref} className={cn(fieldClass, className)} {...props} />
})

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldClass, 'leading-relaxed', className)} {...props} />
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-mute">{hint}</span>}
    </label>
  )
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'info'; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        tone === 'neutral' && 'bg-mist text-mute',
        tone === 'ok' && 'bg-ok/15 text-ok',
        tone === 'warn' && 'bg-warn/20 text-[#8a6300] dark:text-warn',
        tone === 'bad' && 'bg-bad/15 text-bad',
        tone === 'info' && 'bg-lagoon/10 text-lagoon dark:text-[#7cc6d6]'
      )}
    >
      {children}
    </span>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-2xl border border-line bg-card', className)}>{children}</div>
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'bad' | 'ok'; children: ReactNode }) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl px-4 py-3 text-sm',
        tone === 'info' && 'bg-mist text-ink',
        tone === 'bad' && 'bg-bad/10 text-bad',
        tone === 'ok' && 'bg-ok/10 text-ok'
      )}
    >
      {children}
    </div>
  )
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'ok' | 'warn' }) {
  return (
    <div className="rounded-2xl bg-mist px-4 py-3">
      <div className="text-sm text-mute">{label}</div>
      <div className={cn('text-3xl font-extrabold leading-tight tabular-nums', tone === 'ok' && 'text-ok', tone === 'warn' && 'text-[#8a6300] dark:text-warn')}>
        {value}
      </div>
    </div>
  )
}
