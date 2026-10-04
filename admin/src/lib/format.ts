export const humanize = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

export const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'

export const formatDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'

export const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)

/** ISO string → value for <input type="date"> */
export const toDateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '')

export const fullName = (u: { first_name: string | null; last_name: string | null }) =>
  [u.first_name, u.last_name].filter(Boolean).join(' ') || '—'

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'slate' | 'violet'

export const STATUS_TONE: Record<string, Tone> = {
  PUBLISHED: 'green',
  DRAFT: 'amber',
  ARCHIVED: 'slate',
  FILED: 'blue',
  UNDER_REVIEW: 'amber',
  APPROVED: 'violet',
  PAID: 'green',
  COMPLETED: 'slate',
  REJECTED: 'red',
  ELIGIBLE: 'green',
  INELIGIBLE: 'red',
  REVIEW_NEEDED: 'amber',
  USER: 'slate',
  ADMIN: 'blue',
  SUPER_ADMIN: 'violet',
}
