import { Fragment, useState } from 'react'
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Table, Td } from '../components/ui'
import { api } from '../lib/api'
import { formatDateTime, humanize } from '../lib/format'
import type { AuditLog } from '../lib/types'
import { useFetch } from '../lib/useFetch'

const actionTone = (a: string) => (a.startsWith('CREATE') ? 'green' : a.startsWith('DELETE') ? 'red' : 'blue')

export default function AuditLogs() {
  const list = useFetch(() => api.get<AuditLog[]>('/admin/audit-logs'))
  const [open, setOpen] = useState<string | null>(null)

  return (
    <>
      <PageHeader title="Audit logs" description="Last 100 admin actions. Click a row to see what changed." />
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
          <Table head={['When', 'Admin', 'Action', 'Entity', 'Entity ID']}>
            {list.data.map((l) => (
              <Fragment key={l.id}>
                <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(open === l.id ? null : l.id)}>
                  <Td className="whitespace-nowrap">{formatDateTime(l.created_at)}</Td>
                  <Td>{l.user_email || '—'}</Td>
                  <Td>
                    <Badge tone={actionTone(l.action)}>{humanize(l.action)}</Badge>
                  </Td>
                  <Td className="font-mono text-xs">{l.entity_type}</Td>
                  <Td className="font-mono text-xs text-slate-500">{l.entity_id?.slice(0, 8) ?? '—'}</Td>
                </tr>
                {open === l.id && (
                  <tr className="bg-slate-50/70">
                    <td colSpan={5} className="px-4 py-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        {(['old_data', 'new_data'] as const).map((k) => (
                          <div key={k}>
                            <p className="mb-1 text-xs font-semibold text-slate-500">{k === 'old_data' ? 'Before' : 'After'}</p>
                            <pre className="max-h-64 overflow-auto rounded-md bg-white p-3 text-xs ring-1 ring-slate-200">
                              {l[k] ? JSON.stringify(l[k], null, 2) : '—'}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}
