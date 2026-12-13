import { useState } from 'react'
import { useToast } from '../components/toast'
import { Badge, Card, Drawer, Empty, ErrorBox, Input, Loading, PageHeader, Select, StatusBadge, Table, Td, Toggle } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDate, fullName, humanize } from '../lib/format'
import { ROLES, type AdminUser, type Role, type UserDetail } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function Users() {
  const { user: me } = useAuth()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const list = useFetch(() => api.get<AdminUser[]>('/admin/users', { search, role }), [search, role])
  const isSuper = me?.role === 'SUPER_ADMIN'

  const update = async (u: AdminUser, patch: Partial<Pick<AdminUser, 'is_active' | 'role'>>) => {
    if (patch.role && !confirm(`Change ${u.email} to ${humanize(patch.role)}?`)) return
    try {
      const updated = await api.patch<AdminUser>(`/admin/users/${u.id}`, patch)
      list.setData((rows) => rows?.map((r) => (r.id === u.id ? { ...r, ...updated } : r)) ?? null)
      toast('User updated')
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  return (
    <>
      <PageHeader title="Users" description="Find customers, check their plan, and resolve account questions. Inactive users cannot sign in." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <Input className="max-w-xs" placeholder="Search name or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="w-40" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {humanize(r)}
              </option>
            ))}
          </Select>
        </div>
        {list.error ? (
          <div className="p-4">
            <ErrorBox message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : !list.data?.length ? (
          <Empty title="No users found" />
        ) : (
          <Table head={['User', 'Role', 'Plan', 'Tracked', 'Joined', 'Account']}>
            {list.data.map((u) => {
              const isMe = u.id === me?.id
              const locked = isMe || (u.role === 'SUPER_ADMIN' && !isSuper)
              return (
                <tr key={u.id} className={`cursor-pointer hover:bg-slate-50 ${u.is_active ? '' : 'bg-slate-50/60'}`} onClick={() => setOpenId(u.id)}>
                  <Td>
                    <p className="font-medium text-slate-900">
                      {fullName(u)} {isMe && <span className="text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </Td>
                  <Td>
                    {isSuper && !isMe ? (
                      <Select className="w-36 py-1 text-xs" value={u.role} onClick={(e) => e.stopPropagation()} onChange={(e) => update(u, { role: e.target.value as Role })}>
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {humanize(r)}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <StatusBadge status={u.role} />
                    )}
                  </Td>
                  <Td>{u.is_subscribed ? <Badge tone="green">Paid</Badge> : <Badge>Free</Badge>}</Td>
                  <Td className="tabular-nums">{u.tracked_count}</Td>
                  <Td className="whitespace-nowrap">{formatDate(u.created_at)}</Td>
                  <Td>
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <Toggle checked={u.is_active} disabled={locked} onChange={(v) => update(u, { is_active: v })} />
                      <span className="text-xs text-slate-500">{u.is_active ? 'Active' : 'Inactive'}</span>
                    </div>
                  </Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
      {openId && <UserDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children}</dd>
    </div>
  )
}

function UserDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: u, error, loading, reload } = useFetch(() => api.get<UserDetail>(`/admin/users/${id}`), [id])
  const a = u?.address

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <>
          <p className="truncate text-base font-semibold">{u ? fullName(u) : 'Customer'}</p>
          <p className="truncate text-sm text-slate-500">{u ? `Joined ${formatDate(u.created_at)}` : ''}</p>
        </>
      }
    >
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : loading || !u ? (
        <Loading />
      ) : (
        <dl className="space-y-4">
          <Row label="Email">{u.email}</Row>
          <Row label="Phone">{u.phone_number || '—'}</Row>
          <Row label="Saved mailing address">
            {a ? (
              <>
                {a.address_line1}
                {a.address_line2 && `, ${a.address_line2}`}
                <br />
                {a.city}, {a.state} {a.postal_code}
              </>
            ) : (
              '—'
            )}
          </Row>
          <Row label="Plan">
            <span className="flex flex-wrap items-center gap-2">
              {u.plan === 'PAID' ? <Badge tone="green">Paid</Badge> : <Badge>Free</Badge>}
              {u.subscription && (
                <span className="text-xs text-slate-500">
                  {u.subscription.provider === 'APPLE' ? 'App Store' : u.subscription.provider === 'GOOGLE' ? 'Google Play' : u.subscription.provider} ·{' '}
                  {humanize(u.subscription.status)}
                  {u.subscription.expires_at && ` · ${u.subscription.auto_renew ? 'renews' : 'ends'} ${formatDate(u.subscription.expires_at)}`}
                </span>
              )}
            </span>
          </Row>
          <Row label="Devices">{u.platforms.length ? u.platforms.map((p) => (p === 'IOS' ? 'iPhone' : p === 'ANDROID' ? 'Android' : 'Web')).join(', ') : '—'}</Row>
          <Row label="Account">{u.is_active ? 'Active' : 'Inactive'}</Row>
          <Row label={`Tracked claims (${u.tracked_claims.length})`}>
            {u.tracked_claims.length ? (
              <ul className="mt-1 space-y-2">
                {u.tracked_claims.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 ring-1 ring-slate-200">
                    <span className="min-w-0">
                      <span className="block truncate">{t.title}</span>
                      <span className="font-mono text-xs text-slate-500">{t.reference_number || 'No confirmation #'}</span>
                    </span>
                    <StatusBadge status={t.status} />
                  </li>
                ))}
              </ul>
            ) : (
              '—'
            )}
          </Row>
        </dl>
      )}
    </Drawer>
  )
}
