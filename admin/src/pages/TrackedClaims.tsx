import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/toast'
import { Button, Card, Drawer, Empty, ErrorBox, Field, Input, Loading, PageHeader, Select, StatusBadge, Table, Td, Textarea } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDateTime, formatMoney, fullName, humanize } from '../lib/format'
import { TRACKED_STATUSES, TRACKING_STAGES, type ClaimNote, type StatusHistory, type TrackedClaim, type TrackedStatus } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function TrackedClaims() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [selected, setSelected] = useState<TrackedClaim | null>(null)

  const list = useFetch(() => api.get<TrackedClaim[]>('/admin/my-claims', { status, search, sort }), [status, search, sort])

  return (
    <>
      <PageHeader title="Tracked claims" description="Search by customer, settlement, or official confirmation number." />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <Input className="max-w-sm" placeholder="Search tracked claims…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="w-44" value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
            <option value="">All statuses</option>
            {TRACKED_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
          <Select className="w-72" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="newest">Last tracking update: newest first</option>
            <option value="oldest">Last tracking update: oldest first</option>
          </Select>
        </div>
        {list.error ? (
          <div className="p-4">
            <ErrorBox message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : !list.data?.length ? (
          <Empty title="No tracked claims" description={status || search ? 'Nothing matches these filters.' : 'Claims appear here once customers start tracking settlements.'} />
        ) : (
          <Table head={['Customer', 'Settlement', 'Confirmation #', 'Filed', 'Last tracking update', 'Status']}>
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
                <Td className="whitespace-nowrap">{t.submitted_at ? formatDate(t.submitted_at) : <span className="text-slate-400">Not filed yet</span>}</Td>
                <Td className="whitespace-nowrap">{t.status_updated_at ? formatDateTime(t.status_updated_at) : <span className="text-slate-400">No staff change</span>}</Td>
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

const staffName = (h: StatusHistory) =>
  [h.changed_by_first_name, h.changed_by_last_name].filter(Boolean).join(' ') || h.changed_by_email || 'Unknown'

/** The customer's tracker shows the four stages, the filing date and the confirmation number only. */
function CustomerTracker({ claim }: { claim: TrackedClaim }) {
  const current = TRACKING_STAGES.indexOf(claim.status)
  return (
    <div className="rounded-xl p-4 ring-1 ring-slate-200">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer tracker</p>
      <ol className="mt-3 grid grid-cols-4 gap-1">
        {TRACKING_STAGES.map((s, i) => (
          <li key={s} className="text-center">
            <span className={`mx-auto block h-1.5 rounded-full ${i <= current ? 'bg-brand-600' : 'bg-slate-200'}`} />
            <span className={`mt-1.5 block text-[11px] ${i === current ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{humanize(s)}</span>
          </li>
        ))}
      </ol>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-500">Filed</dt>
          <dd>{claim.submitted_at ? formatDate(claim.submitted_at) : 'Ready to File'}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Confirmation</dt>
          <dd className="font-mono text-xs">{claim.reference_number || '—'}</dd>
        </div>
        {claim.paid_amount && (
          <div className="flex justify-between">
            <dt className="text-slate-500">Amount received</dt>
            <dd className="font-medium">{formatMoney(claim.paid_amount)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}

function TrackedClaimDrawer({ claim, onClose, onUpdated }: { claim: TrackedClaim; onClose: () => void; onUpdated: (c: TrackedClaim) => void }) {
  const toast = useToast()
  const [status, setStatus] = useState<TrackedStatus>(claim.status)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const history = useFetch(() => api.get<StatusHistory[]>(`/admin/my-claims/${claim.id}/status-history`), [claim.id])
  const notes = useFetch(() => api.get<ClaimNote[]>(`/admin/my-claims/${claim.id}/notes`), [claim.id])

  const saveStatus = async () => {
    setSaving(true)
    try {
      const updated = await api.patch<TrackedClaim>(`/admin/my-claims/${claim.id}/status`, { status })
      onUpdated({ ...claim, ...updated })
      history.reload()
      toast(`Status changed to ${humanize(status)}`)
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const saveNote = async () => {
    setSavingNote(true)
    try {
      await api.post(`/admin/my-claims/${claim.id}/notes`, { body: note })
      setNote('')
      notes.reload()
      toast('Note saved')
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setSavingNote(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <>
          <p className="truncate text-base font-semibold">{claim.claim_title}</p>
          <p className="truncate text-sm text-slate-500">
            {fullName(claim)} · {claim.reference_number || 'No confirmation #'}
          </p>
        </>
      }
    >
      <div className="space-y-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Current tracking status</p>
          <StatusBadge status={claim.status} />
        </div>
        <Field label="Change tracking stage">
          <Select value={status} onChange={(e) => setStatus(e.target.value as TrackedStatus)}>
            {claim.status === 'READY_TO_FILE' && (
              <option value="READY_TO_FILE" disabled>
                Ready to File (waiting for the customer)
              </option>
            )}
            {TRACKING_STAGES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Button className="w-full" onClick={saveStatus} loading={saving} disabled={status === claim.status}>
          Save status
        </Button>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Original filing date</dt>
          <dd className="mt-1">{claim.submitted_at ? formatDate(claim.submitted_at) : 'Not filed yet'}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Started tracking in app</dt>
          <dd className="mt-1">{formatDate(claim.created_at)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Last tracking update</dt>
          <dd className="mt-1">{claim.status_updated_at ? formatDateTime(claim.status_updated_at) : 'No staff change'}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Estimated payout</dt>
          <dd className="mt-1">{claim.payout_amount || '—'}</dd>
        </div>
      </dl>
      <Link to={`/settlements/${claim.claim_id}`} className="mt-3 inline-block text-xs font-medium text-brand-700 hover:underline">
        View settlement →
      </Link>

      <div className="mt-6">
        <CustomerTracker claim={claim} />
      </div>

      <h3 className="mt-8 text-sm font-semibold">Admin-only history</h3>
      {history.loading && !history.data ? (
        <Loading />
      ) : history.error ? (
        <ErrorBox message={history.error} onRetry={history.reload} />
      ) : (
        <ol className="mt-3">
          {[...(history.data ?? [])].reverse().map((h, i, all) => (
            <li key={h.id} className="relative flex gap-3 pb-5">
              {i < all.length - 1 && <span className="absolute top-5 left-[5px] h-full w-px bg-slate-200" />}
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
                  {formatDateTime(h.created_at)} · {staffName(h)}
                  {h.changed_by_role === 'USER' && ' (customer)'}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <h3 className="mt-4 text-sm font-semibold">Internal notes</h3>
      <p className="text-xs text-slate-500">Private to staff. Saving a note doesn’t change the status.</p>
      <div className="mt-3 space-y-2">
        <Textarea rows={2} placeholder="Write a private note about this claim…" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex justify-end">
          <Button size="sm" variant="secondary" onClick={saveNote} loading={savingNote} disabled={!note.trim()}>
            Save note
          </Button>
        </div>
      </div>
      {notes.error ? (
        <ErrorBox message={notes.error} onRetry={notes.reload} />
      ) : (
        <ul className="mt-3 space-y-3">
          {notes.data?.map((n) => (
            <li key={n.id} className="rounded-lg bg-amber-50/60 px-3 py-2 text-sm ring-1 ring-amber-100">
              <p className="whitespace-pre-line text-slate-700">{n.body}</p>
              <p className="mt-1 text-xs text-slate-400">
                {formatDateTime(n.created_at)} · {fullName(n) === '—' ? n.email : fullName(n)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  )
}
