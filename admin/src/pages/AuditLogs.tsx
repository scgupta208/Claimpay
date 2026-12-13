import { Fragment, useState } from 'react'
import { Card, Empty, ErrorBox, Loading, PageHeader, Table, Td } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDateTime, humanize } from '../lib/format'
import type { AuditLog } from '../lib/types'
import { useFetch } from '../lib/useFetch'

type Data = Record<string, unknown>

const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  provider_name: 'Company',
  category_id: 'Category',
  description: 'Full description',
  summary: 'Short summary',
  qualify_points: 'Who may qualify',
  deadline: 'Filing deadline',
  payout_amount: 'Estimated payout',
  external_url: 'Filing link',
  settlement_website: 'Settlement website',
  company_website: 'Company website',
  administrator_name: 'Administrator',
  listing_type: 'Listing type',
  case_filed_date: 'Case filed',
  case_number: 'Court case no.',
  eligibility_required: 'Eligibility check required',
  status: 'Status',
  name: 'Name',
  is_active: 'Active',
  role: 'Role',
  question_text: 'Question',
  question_type: 'Answer type',
  options: 'Options',
  qualifying_answers: 'Qualifying answers',
  display_order: 'Order',
  is_required: 'Required',
}
const SKIP = new Set(['id', 'claim_id', 'created_at', 'updated_at', 'content', 'last_checked_at'])

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return formatDate(v)
  if (typeof v === 'string' && /^[A-Z_]+$/.test(v)) return humanize(v)
  return String(v)
}

/** Fields that differ between before and after, as label / old / new. */
const changes = (before: Data | null, after: Data | null) => {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])]
  return keys
    .filter((k) => !SKIP.has(k) && FIELD_LABELS[k] && JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
    .filter((k) => before || (after?.[k] !== null && after?.[k] !== '' && !(Array.isArray(after?.[k]) && !(after?.[k] as unknown[]).length)))
    .map((k) => ({ label: FIELD_LABELS[k], from: before ? show(before[k]) : null, to: after ? show(after[k]) : null }))
}

const quote = (s: unknown) => (s ? `“${s}”` : '')

/** One readable line describing the change. */
function summarize(l: AuditLog) {
  const before = l.old_data as Data | null
  const after = l.new_data as Data | null
  const d = after ?? before ?? {}
  const name = quote(d.title ?? d.name ?? d.question_text ?? d.rule_name)
  const verb = l.action.startsWith('CREATE') ? 'Created' : l.action.startsWith('DELETE') ? 'Deleted' : 'Updated'

  switch (l.action) {
    case 'UPDATE_CLAIM_STATUS': {
      const s = after?.status
      return `${s === 'PUBLISHED' ? 'Published' : s === 'ARCHIVED' ? 'Archived' : 'Moved to draft'} the ${name} settlement`
    }
    case 'UPDATE_CLAIM': {
      const c = changes(before, after)
      return c.length === 1 ? `Updated the ${name} settlement ${c[0].label.toLowerCase()}` : `Updated the ${name} settlement`
    }
    case 'UPDATE_TRACKED_STATUS':
      return `Changed claim ${d.reference ?? ''} (${d.customer}) from ${show(before?.status)} to ${show(after?.status)}`
    case 'SEND_NOTIFICATION':
      return `Sent ${name} to ${d.recipients} customer${d.recipients === 1 ? '' : 's'}`
    case 'RECORD_NEWS_CHECK':
      return `Checked for news on ${name} (nothing sent)`
    case 'UPDATE_USER':
      if (before?.role !== after?.role) return `Changed a user’s role to ${show(after?.role)}`
      return after?.is_active ? 'Reactivated a user account' : 'Deactivated a user account'
  }
  if (l.entity_type === 'claims') return `${verb} the ${name} settlement`
  if (l.entity_type === 'claim_categories') return `${verb} the ${name} category`
  if (l.entity_type === 'eligibility_questions') return `${verb} eligibility question ${name}`
  if (l.entity_type === 'eligibility_rules') return `${verb} eligibility rule ${name}`
  return humanize(l.action)
}

const actor = (l: AuditLog) => [l.user_first_name, l.user_last_name].filter(Boolean).join(' ') || l.user_email || '—'

export default function AuditLogs() {
  const list = useFetch(() => api.get<AuditLog[]>('/admin/audit-logs'))
  const [open, setOpen] = useState<string | null>(null)

  return (
    <>
      <PageHeader title="Admin settings" description="Audit logs: a record of administrative changes. Click a row to see what changed." />
      <Card>
        {list.error ? (
          <div className="p-4">
            <ErrorBox message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : !list.data?.length ? (
          <Empty title="No activity yet" />
        ) : (
          <Table head={['When', 'Who', 'What changed']}>
            {list.data.map((l) => {
              const diff = changes(l.old_data as Data | null, l.new_data as Data | null)
              return (
                <Fragment key={l.id}>
                  <tr className={diff.length ? 'cursor-pointer hover:bg-slate-50' : ''} onClick={() => diff.length && setOpen(open === l.id ? null : l.id)}>
                    <Td className="whitespace-nowrap">{formatDateTime(l.created_at)}</Td>
                    <Td className="whitespace-nowrap">{actor(l)}</Td>
                    <Td>
                      {summarize(l)}
                      {diff.length > 0 && <span className="ml-2 text-xs text-slate-400">{open === l.id ? '▾' : '▸'}</span>}
                    </Td>
                  </tr>
                  {open === l.id && (
                    <tr className="bg-slate-50/70">
                      <td />
                      <td colSpan={2} className="px-4 py-3">
                        <dl className="space-y-1.5 text-sm">
                          {diff.map((c) => (
                            <div key={c.label} className="grid gap-x-3 sm:grid-cols-[10rem_1fr]">
                              <dt className="text-slate-500">{c.label}</dt>
                              <dd className="min-w-0 break-words">
                                {c.from !== null && c.to !== null ? (
                                  <>
                                    <span className="text-slate-500 line-through decoration-slate-300">{c.from}</span>
                                    <span className="mx-1.5 text-slate-400">→</span>
                                    <span className="font-medium">{c.to}</span>
                                  </>
                                ) : (
                                  <span className={c.to === null ? 'text-slate-500 line-through decoration-slate-300' : 'font-medium'}>{c.to ?? c.from}</span>
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </Table>
        )}
      </Card>
    </>
  )
}
