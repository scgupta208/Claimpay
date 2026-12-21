import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ClaimFormModal from '../components/ClaimFormModal'
import CompanyLogo from '../components/CompanyLogo'
import EligibilityQuestions from '../components/EligibilityQuestions'
import { useToast } from '../components/toast'
import { Button, Card, ErrorBox, Loading, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { daysLeftLabel, formatDate, formatDateTime } from '../lib/format'
import type { Category, ClaimDetail, ClaimStatus } from '../lib/types'
import { useFetch } from '../lib/useFetch'

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  )
}

const ExternalLink = ({ href }: { href: string | null }) =>
  href ? (
    <a href={href} target="_blank" rel="noreferrer" className="break-all text-brand-700 hover:underline">
      {href}
    </a>
  ) : (
    <span className="text-slate-400">—</span>
  )

/** Roughly how the settlement page looks in the customer app. */
function CustomerPreview({ c }: { c: ClaimDetail }) {
  return (
    <div className="mx-auto w-full max-w-xs rounded-[1.75rem] bg-slate-900 p-2 shadow-lg">
      <div className="max-h-[34rem] space-y-4 overflow-y-auto rounded-[1.4rem] bg-white p-4 text-sm">
        <div className="flex items-start gap-3">
          <CompanyLogo website={c.company_website} name={c.provider_name} size={44} />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-700">{c.listing_type || 'Settlement'}</p>
            <p className="font-semibold leading-snug">{c.title}</p>
          </div>
        </div>
        <p className="text-xs text-slate-600">
          {[c.payout_amount, c.deadline && formatDate(c.deadline), c.deadline && daysLeftLabel(c.deadline)].filter(Boolean).join(' / ')}
        </p>
        {(c.case_filed_date || c.case_number) && (
          <p className="text-xs text-slate-500">
            {[c.case_filed_date && `Case filed ${formatDate(c.case_filed_date)}`, c.case_number && `Case No. ${c.case_number}`].filter(Boolean).join(' / ')}
          </p>
        )}
        {c.summary && (
          <div>
            <p className="text-xs font-semibold">About this settlement</p>
            <p className="mt-1 text-slate-600">{c.summary}</p>
          </div>
        )}
        <div>
          <p className="text-xs font-semibold">Description</p>
          <p className="mt-1 whitespace-pre-line text-slate-600">{c.description}</p>
        </div>
        {c.qualify_points.length > 0 && (
          <div>
            <p className="text-xs font-semibold">Who may qualify</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
              {c.qualify_points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        )}
        {c.settlement_website && (
          <p className="rounded-lg bg-slate-100 px-3 py-2 text-center text-xs font-medium text-slate-700">Official Settlement Website</p>
        )}
      </div>
    </div>
  )
}

export default function SettlementDetail() {
  const { id } = useParams<{ id: string }>()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState<ClaimStatus | null>(null)

  const claim = useFetch(() => api.get<ClaimDetail>(`/admin/claims/${id}`), [id])
  const categories = useFetch(() => api.get<Category[]>('/admin/categories'))

  if (claim.loading && !claim.data) return <Loading />
  if (claim.error) return <ErrorBox message={claim.error} onRetry={claim.reload} />
  const c = claim.data
  if (!c) return null
  const blocked = c.setup_missing.length > 0

  const setStatus = async (status: ClaimStatus) => {
    setBusy(status)
    try {
      await api.patch(`/admin/claims/${c.id}/status`, { status })
      claim.reload()
      toast(`Settlement ${status.toLowerCase()}`)
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Link to="/settlements" className="text-sm text-slate-500 hover:text-slate-900">
        ← Settlements
      </Link>

      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <CompanyLogo website={c.company_website} name={c.provider_name} size={48} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
              <StatusBadge status={c.status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {c.provider_name} · {c.category_name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/notifications?claim=${c.id}`}>
            <Button variant="secondary">Send update</Button>
          </Link>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          {c.status === 'PUBLISHED' && (
            <Button variant="secondary" onClick={() => setStatus('DRAFT')} loading={busy === 'DRAFT'}>
              Unpublish
            </Button>
          )}
          {c.status !== 'ARCHIVED' && (
            <Button variant="secondary" onClick={() => setStatus('ARCHIVED')} loading={busy === 'ARCHIVED'}>
              Archive
            </Button>
          )}
          {c.status !== 'PUBLISHED' && (
            <Button onClick={() => setStatus('PUBLISHED')} loading={busy === 'PUBLISHED'} disabled={blocked} title={blocked ? 'Complete the missing items first' : undefined}>
              Publish
            </Button>
          )}
        </div>
      </div>

      {blocked && c.status !== 'ARCHIVED' && (
        <div className="mb-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <span className="font-semibold">{c.status === 'PUBLISHED' ? 'Incomplete: ' : 'Before publishing, add: '}</span>
          {c.setup_missing.join(', ')}.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_auto]">
        <Card className="p-5">
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Detail label="Listing type">{c.listing_type || '—'}</Detail>
            <Detail label="Estimated payout">{c.payout_amount || '—'}</Detail>
            <Detail label="Official filing deadline">
              {formatDate(c.deadline)}
              {c.deadline && <span className="ml-2 text-xs text-slate-500">{daysLeftLabel(c.deadline)}</span>}
            </Detail>
            <Detail label="Case filed">{formatDate(c.case_filed_date)}</Detail>
            <Detail label="Court case no.">{c.case_number || '—'}</Detail>
            <Detail label="Administrator">{c.administrator_name || '—'}</Detail>
            <Detail label="Eligibility check">{c.eligibility_required ? 'Required' : 'Not required'}</Detail>
            <Detail label="Customers tracking">{c.tracked_count}</Detail>
            <Detail label="Last edited">{formatDateTime(c.updated_at)}</Detail>
            <div className="sm:col-span-2 lg:col-span-3">
              <Detail label="Official settlement website">
                <ExternalLink href={c.settlement_website} />
              </Detail>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Detail label="Official claim form / filing link">
                <ExternalLink href={c.external_url} />
              </Detail>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Detail label="Last update sent">
                {c.last_update ? (
                  <>
                    <span className="text-slate-500">{formatDateTime(c.last_update.created_at)} · </span>
                    {c.last_update.message}
                  </>
                ) : (
                  <span className="text-slate-400">No updates sent yet</span>
                )}
                <span className="mt-1 block text-xs text-slate-500">Last checked for news: {formatDate(c.last_checked_at)}</span>
              </Detail>
            </div>
          </dl>
        </Card>

        <div>
          <p className="mb-2 text-center text-xs font-medium uppercase tracking-wide text-slate-500">Customer preview</p>
          <CustomerPreview c={c} />
        </div>
      </div>

      <div className="mt-6">
        <EligibilityQuestions claimId={c.id} onChange={claim.reload} />
      </div>

      <ClaimFormModal
        open={editing}
        onClose={() => setEditing(false)}
        claim={c}
        categories={categories.data ?? []}
        onSaved={claim.reload}
      />
    </>
  )
}
