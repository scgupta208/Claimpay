import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ClaimFormModal from '../components/ClaimFormModal'
import EligibilityQuestions from '../components/EligibilityQuestions'
import EligibilityRules from '../components/EligibilityRules'
import { useToast } from '../components/toast'
import { Button, Card, ErrorBox, Loading, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDateTime } from '../lib/format'
import type { Category, Claim, ClaimStatus } from '../lib/types'
import { useFetch } from '../lib/useFetch'

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  )
}

export default function SettlementDetail() {
  const { id } = useParams<{ id: string }>()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState<ClaimStatus | null>(null)

  const claim = useFetch(() => api.get<Claim>(`/claims/${id}`), [id])
  const categories = useFetch(() => api.get<Category[]>('/admin/categories'))

  if (claim.loading && !claim.data) return <Loading />
  if (claim.error) return <ErrorBox message={claim.error} onRetry={claim.reload} />
  const c = claim.data
  if (!c) return null
  const categoryName = categories.data?.find((x) => x.id === c.category_id)?.name ?? '—'

  const setStatus = async (status: ClaimStatus) => {
    setBusy(status)
    try {
      const updated = await api.patch<Claim>(`/admin/claims/${c.id}/status`, { status })
      claim.setData(updated)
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
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
            <StatusBadge status={c.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {c.provider_name} · {categoryName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.status !== 'PUBLISHED' && (
            <Button onClick={() => setStatus('PUBLISHED')} loading={busy === 'PUBLISHED'}>
              Publish
            </Button>
          )}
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
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        </div>
      </div>

      <Card className="p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Payout">{c.payout_amount || '—'}</Detail>
          <Detail label="Deadline">{formatDate(c.deadline)}</Detail>
          <Detail label="Eligibility check">{c.eligibility_required ? 'Required' : 'Not required'}</Detail>
          <Detail label="Last updated">{formatDateTime(c.updated_at)}</Detail>
          <div className="sm:col-span-2 lg:col-span-4">
            <Detail label="Description">
              <p className="whitespace-pre-line text-slate-700">{c.description}</p>
            </Detail>
          </div>
          {c.external_url && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Detail label="Official claim URL">
                <a href={c.external_url} target="_blank" rel="noreferrer" className="break-all text-brand-700 hover:underline">
                  {c.external_url}
                </a>
              </Detail>
            </div>
          )}
        </dl>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <EligibilityQuestions claimId={c.id} />
        <EligibilityRules claimId={c.id} />
      </div>

      <ClaimFormModal
        open={editing}
        onClose={() => setEditing(false)}
        claim={c}
        categories={categories.data ?? []}
        onSaved={(updated) => claim.setData(updated)}
      />
    </>
  )
}
