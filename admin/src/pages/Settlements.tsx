import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ClaimFormModal from '../components/ClaimFormModal'
import { Button, Card, Empty, ErrorBox, Input, Loading, PageHeader, Select, StatusBadge, Table, Td } from '../components/ui'
import { api } from '../lib/api'
import { daysUntil, formatDate } from '../lib/format'
import { CLAIM_STATUSES, type Category, type Claim } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function Settlements() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)

  const categories = useFetch(() => api.get<Category[]>('/admin/categories'))
  const claims = useFetch(() => api.get<Claim[]>('/admin/claims', { status, category, search }), [status, category, search])

  return (
    <>
      <PageHeader
        title="Settlements"
        description="Class-action settlements users can browse, check eligibility for, and track."
        actions={<Button onClick={() => setFormOpen(true)}>+ New settlement</Button>}
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <Input className="max-w-xs" placeholder="Search title or company…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {CLAIM_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          <Select className="w-48" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>

        {claims.error ? (
          <div className="p-4">
            <ErrorBox message={claims.error} onRetry={claims.reload} />
          </div>
        ) : claims.loading && !claims.data ? (
          <Loading />
        ) : !claims.data?.length ? (
          <Empty
            title="No settlements found"
            description={search || status || category ? 'Try clearing the filters.' : 'Create your first settlement to get started.'}
          />
        ) : (
          <Table head={['Settlement', 'Category', 'Payout', 'Deadline', 'Questions', 'Tracked', 'Status']}>
            {claims.data.map((c) => {
              const d = c.deadline ? daysUntil(c.deadline) : null
              return (
                <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/settlements/${c.id}`)}>
                  <Td>
                    <Link to={`/settlements/${c.id}`} className="font-medium text-slate-900 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                      {c.title}
                    </Link>
                    <p className="text-xs text-slate-500">{c.provider_name}</p>
                  </Td>
                  <Td>{c.category_name}</Td>
                  <Td className="whitespace-nowrap">{c.payout_amount || '—'}</Td>
                  <Td className="whitespace-nowrap">
                    {formatDate(c.deadline)}
                    {d !== null && (
                      <p className={`text-xs ${d < 0 ? 'text-slate-400' : d <= 7 ? 'text-red-600' : 'text-slate-500'}`}>
                        {d < 0 ? 'Closed' : `${d} days left`}
                      </p>
                    )}
                  </Td>
                  <Td className="tabular-nums">
                    {c.eligibility_required && c.question_count === 0 ? (
                      <span className="text-amber-600" title="Eligibility is required but no questions are set up">
                        0 ⚠
                      </span>
                    ) : (
                      c.question_count
                    )}
                  </Td>
                  <Td className="tabular-nums">{c.tracked_count}</Td>
                  <Td>
                    <StatusBadge status={c.status} />
                  </Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>

      <ClaimFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        categories={categories.data ?? []}
        onSaved={(c) => navigate(`/settlements/${c.id}`)}
      />
    </>
  )
}
