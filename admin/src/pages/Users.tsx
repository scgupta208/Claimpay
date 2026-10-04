import { useState } from 'react'
import { useToast } from '../components/toast'
import { Badge, Card, Empty, ErrorBox, Input, Loading, PageHeader, Select, StatusBadge, Table, Td, Toggle } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDate, fullName, humanize } from '../lib/format'
import { ROLES, type AdminUser, type Role } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function Users() {
  const { user: me } = useAuth()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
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
      <PageHeader title="Users" description="App users and admins. Deactivated users cannot sign in." />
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
          <Table head={['User', 'Role', 'Plan', 'Tracked', 'Joined', 'Active']}>
            {list.data.map((u) => {
              const isMe = u.id === me?.id
              const locked = isMe || (u.role === 'SUPER_ADMIN' && !isSuper)
              return (
                <tr key={u.id} className={u.is_active ? '' : 'bg-slate-50/60'}>
                  <Td>
                    <p className="font-medium text-slate-900">
                      {fullName(u)} {isMe && <span className="text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </Td>
                  <Td>
                    {isSuper && !isMe ? (
                      <Select className="w-36 py-1 text-xs" value={u.role} onChange={(e) => update(u, { role: e.target.value as Role })}>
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
                  <Td>{u.is_subscribed ? <Badge tone="green">Pro</Badge> : <span className="text-xs text-slate-400">Free</span>}</Td>
                  <Td className="tabular-nums">{u.tracked_count}</Td>
                  <Td className="whitespace-nowrap">{formatDate(u.created_at)}</Td>
                  <Td>
                    <Toggle checked={u.is_active} disabled={locked} onChange={(v) => update(u, { is_active: v })} />
                  </Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
    </>
  )
}
