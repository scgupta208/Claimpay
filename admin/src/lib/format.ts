const LABELS: Record<string, string> = { READY_TO_FILE: 'Ready to File', UNDER_REVIEW: 'Under Review', YES_NO: 'Yes / No', IN_APP: 'In-app', SUPER_ADMIN: 'Owner', SMS: 'SMS' }

export const humanize = (s: string) =>
  LABELS[s] ?? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

export const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'

export const formatDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'

export const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)

export const daysLeftLabel = (iso: string) => {
  const d = daysUntil(iso)
  return d < 0 ? 'Closed' : d === 0 ? 'Closes today' : `${d} day${d === 1 ? '' : 's'} left`
}

export const formatMoney = (amount: string | number | null | undefined) =>
  amount == null ? '—' : Number(amount).toLocaleString(undefined, { style: 'currency', currency: 'USD' })

/** ISO string → value for <input type="date"> */
export const toDateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '')

export const fullName = (u: { first_name: string | null; last_name: string | null }) =>
  [u.first_name, u.last_name].filter(Boolean).join(' ') || '—'

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'slate' | 'violet'

export const STATUS_TONE: Record<string, Tone> = {
  PUBLISHED: 'green',
  DRAFT: 'amber',
  ARCHIVED: 'slate',
  READY_TO_FILE: 'slate',
  FILED: 'blue',
  UNDER_REVIEW: 'amber',
  PROCESSING: 'violet',
  PAID: 'green',
  USER: 'slate',
  ADMIN: 'blue',
  SUPER_ADMIN: 'violet',
}
