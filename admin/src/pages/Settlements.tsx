import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import ClaimFormModal from '../components/ClaimFormModal'
import CompanyLogo from '../components/CompanyLogo'
import { Button, Card, Empty, ErrorBox, Input, Loading, PageHeader, Select, StatusBadge, Table, Td } from '../components/ui'
import { api } from '../lib/api'
import { daysLeftLabel, daysUntil, formatDate } from '../lib/format'
import { CLAIM_STATUSES, type Category, type Claim } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function Settlements() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  // The dashboard's "New settlement" button links here with ?new=1
  const [formOpen, setFormOpen] = useState(params.get('new') === '1')

  const categories = useFetch(() => api.get<Category[]>('/admin/categories'))
  const claims = useFetch(() => api.get<Claim[]>('/admin/claims', { status, category, search }), [status, category, search])

  return (
    <>
      <PageHeader
        title="Settlements"
        description="Create, publish, and update settlements."
        actions={
          <>
            <Link to="/settlements/categories">
              <Button variant="secondary">Manage categories</Button>
            </Link>
            <Button onClick={() => setFormOpen(true)}>+ New settlement</Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <Input className="max-w-xs" placeholder="Search settlement or company…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {CLAIM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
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
          <Table head={['Settlement', 'Category', 'Deadline', 'Tracked', 'Status']}>
            {claims.data.map((c) => {
              const d = c.deadline ? daysUntil(c.deadline) : null
              return (
                <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/settlements/${c.id}`)}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <CompanyLogo website={c.company_website} name={c.provider_name} size={32} />
                      <div className="min-w-0">
                        <Link to={`/settlements/${c.id}`} className="font-medium text-slate-900 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                          {c.title}
                        </Link>
                        <p className="text-xs text-slate-500">{c.provider_name}</p>
                      </div>
                    </div>
                  </Td>
                  <Td>{c.category_name}</Td>
                  <Td className="whitespace-nowrap">
                    {formatDate(c.deadline)}
                    {c.deadline && (
                      <p className={`text-xs ${d! < 0 ? 'text-slate-400' : d! <= 7 ? 'text-red-600' : 'text-slate-500'}`}>{daysLeftLabel(c.deadline)}</p>
                    )}
                  </Td>
                  <Td className="tabular-nums">{c.tracked_count}</Td>
                  <Td>
                    <StatusBadge status={c.status} />
                    {c.status !== 'ARCHIVED' && c.setup_missing.length > 0 && (
                      <p className="mt-1 text-xs text-amber-700">{c.setup_missing.join(', ')} missing</p>
                    )}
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
