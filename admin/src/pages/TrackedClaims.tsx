import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/toast'
import { Button, Card, Drawer, Empty, ErrorBox, Field, Input, Loading, PageHeader, Select, StatusBadge, Table, Td, Textarea } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDateTime, fullName, humanize } from '../lib/format'
import { TRACKED_STATUSES, type StatusHistory, type TrackedClaim, type TrackedStatus } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function TrackedClaims() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<TrackedClaim | null>(null)

  const list = useFetch(() => api.get<TrackedClaim[]>('/admin/my-claims', { status, search }), [status, search])

  return (
    <>
      <PageHeader title="Tracked claims" description="Claims users have filed. Move them through review, approval and payout." />

      <div className="mb-4 flex flex-wrap gap-2">
        {['', ...TRACKED_STATUSES].map((s) => (
          <button
            key={s || 'all'}
            onClick={() => setParams(s ? { status: s } : {})}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition-colors ${
              status === s ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'
            }`}
          >
            {s ? humanize(s) : 'All'}
          </button>
        ))}
      </div>

      <Card>
        <div className="border-b border-slate-200 p-4">
          <Input className="max-w-sm" placeholder="Search user email, settlement or reference #…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {list.error ? (
          <div className="p-4">
            <ErrorBox message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : !list.data?.length ? (
          <Empty title="No tracked claims" description={status || search ? 'Nothing matches these filters.' : 'Claims appear here once users start tracking settlements.'} />
        ) : (
          <Table head={['User', 'Settlement', 'Reference #', 'Filed', 'Last update', 'Status']}>
            {list.data.map((t) => (
              <tr key={t.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSelected(t)}>
                <Td>
                  <p className="font-medium text-slate-900">{fullName(t)}</p>
                  <p className="text-xs text-slate-500">{t.user_email}</p>
                </Td>
                <Td>
                  <p className="text-slate-900">{t.claim_title}</p>
                  <p className="text-xs text-slate-500">{t.provider_name}</p>
                </Td>
                <Td className="font-mono text-xs">{t.reference_number || '—'}</Td>
                <Td className="whitespace-nowrap">{formatDate(t.submitted_at)}</Td>
                <Td className="whitespace-nowrap">{formatDateTime(t.updated_at)}</Td>
                <Td>
                  <StatusBadge status={t.status} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {selected && (
        <TrackedClaimDrawer
          claim={selected}
          onClose={() => setSelected(null)}
          onUpdated={(c) => {
            setSelected(c)
            list.setData((rows) => rows?.map((r) => (r.id === c.id ? c : r)) ?? null)
          }}
        />
      )}
    </>
  )
}

function TrackedClaimDrawer({ claim, onClose, onUpdated }: { claim: TrackedClaim; onClose: () => void; onUpdated: (c: TrackedClaim) => void }) {
  const toast = useToast()
  const [status, setStatus] = useState<TrackedStatus>(claim.status)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const history = useFetch(() => api.get<StatusHistory[]>(`/admin/my-claims/${claim.id}/status-history`), [claim.id])

  const save = async () => {
    setSaving(true)
    try {
      const updated = await api.patch<TrackedClaim>(`/admin/my-claims/${claim.id}/status`, { status, notes: notes || undefined })
      onUpdated({ ...claim, ...updated })
      setNotes('')
      history.reload()
      toast(`Status changed to ${humanize(status)}`)
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <>
          <p className="truncate text-base font-semibold">{claim.claim_title}</p>
          <p className="truncate text-sm text-slate-500">{claim.user_email}</p>
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Current status</dt>
          <dd className="mt-1">
            <StatusBadge status={claim.status} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Payout</dt>
          <dd className="mt-1">{claim.payout_amount || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Reference #</dt>
          <dd className="mt-1 font-mono text-xs">{claim.reference_number || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Filed</dt>
          <dd className="mt-1">{formatDate(claim.submitted_at)}</dd>
        </div>
        {claim.notes && (
          <div className="col-span-2">
            <dt className="text-xs text-slate-500">Notes</dt>
            <dd className="mt-1 whitespace-pre-line text-slate-700">{claim.notes}</dd>
          </div>
        )}
      </dl>
      <Link to={`/settlements/${claim.claim_id}`} className="mt-3 inline-block text-xs font-medium text-brand-700 hover:underline">
        View settlement →
      </Link>

      <div className="mt-6 space-y-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <p className="text-sm font-semibold">Update status</p>
        <Field label="New status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as TrackedStatus)}>
            {TRACKED_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note (optional)" hint="Saved to the claim and its history.">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Button className="w-full" onClick={save} loading={saving} disabled={status === claim.status && !notes}>
          Save
        </Button>
      </div>

      <h3 className="mt-8 text-sm font-semibold">History</h3>
      {history.loading && !history.data ? (
        <Loading />
      ) : history.error ? (
        <ErrorBox message={history.error} onRetry={history.reload} />
      ) : (
        <ol className="mt-3 space-y-0">
          {history.data?.map((h, i) => (
            <li key={h.id} className="relative flex gap-3 pb-5">
              {i < (history.data?.length ?? 0) - 1 && <span className="absolute top-5 left-[5px] h-full w-px bg-slate-200" />}
              <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-brand-500 ring-4 ring-white" />
              <div className="min-w-0 text-sm">
                <p>
                  {h.old_status ? (
                    <>
                      <span className="text-slate-500">{humanize(h.old_status)}</span> → <span className="font-medium">{humanize(h.new_status)}</span>
                    </>
                  ) : (
                    <span className="font-medium">{humanize(h.new_status)}</span>
                  )}
                </p>
                {h.notes && <p className="mt-0.5 text-slate-600">{h.notes}</p>}
                <p className="mt-0.5 text-xs text-slate-400">
                  {formatDateTime(h.created_at)}
                  {h.changed_by_email && ` · ${h.changed_by_email}`}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  )
}
