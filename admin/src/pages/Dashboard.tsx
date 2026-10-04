import { Link } from 'react-router-dom'
import { Card, Empty, ErrorBox, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { daysUntil, formatDate, humanize } from '../lib/format'
import { TRACKED_STATUSES, type Dashboard as DashboardData } from '../lib/types'
import { useFetch } from '../lib/useFetch'

const BAR_COLOR: Record<string, string> = {
  FILED: 'bg-sky-500',
  UNDER_REVIEW: 'bg-amber-400',
  APPROVED: 'bg-violet-500',
  PAID: 'bg-emerald-500',
  COMPLETED: 'bg-slate-400',
  REJECTED: 'bg-red-500',
}

function Stat({ label, value, to }: { label: string; value: number; to: string }) {
  return (
    <Link to={to}>
      <Card className="p-5 transition-shadow hover:shadow-md">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</p>
      </Card>
    </Link>
  )
}

export default function Dashboard() {
  const { data, error, loading, reload } = useFetch(() => api.get<DashboardData>('/admin/dashboard'))

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return null

  const maxStatus = Math.max(1, ...TRACKED_STATUSES.map((s) => data.trackedByStatus[s] ?? 0))

  return (
    <>
      <PageHeader title="Dashboard" description="Platform overview at a glance." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total users" value={data.totalUsers} to="/users" />
        <Stat label="Settlements" value={data.totalClaims} to="/settlements" />
        <Stat label="Tracked claims" value={data.trackedClaims} to="/tracked-claims" />
        <Stat label="Active subscriptions" value={data.activeSubscriptions} to="/users" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold">Tracked claims by status</h2>
          <p className="text-xs text-slate-500">Where users' claims currently sit in the pipeline.</p>
          <div className="mt-5 space-y-3">
            {TRACKED_STATUSES.map((s) => {
              const count = data.trackedByStatus[s] ?? 0
              return (
                <Link key={s} to={`/tracked-claims?status=${s}`} className="group grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
                  <span className="text-slate-600 group-hover:text-slate-900">{humanize(s)}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <span className={`block h-full rounded-full ${BAR_COLOR[s]}`} style={{ width: `${(count / maxStatus) * 100}%` }} />
                  </span>
                  <span className="text-right font-medium tabular-nums">{count}</span>
                </Link>
              )
            })}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="px-5 pt-5">
            <h2 className="text-sm font-semibold">Upcoming deadlines</h2>
            <p className="text-xs text-slate-500">Published settlements closing soonest.</p>
          </div>
          {data.upcomingDeadlines.length === 0 ? (
            <Empty title="No upcoming deadlines" />
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {data.upcomingDeadlines.map((c) => {
                const d = daysUntil(c.deadline)
                return (
                  <li key={c.id}>
                    <Link to={`/settlements/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{c.title}</p>
                        <p className="text-xs text-slate-500">
                          {c.provider_name} · {formatDate(c.deadline)}
                        </p>
                      </div>
                      <span className={`shrink-0 text-xs font-semibold ${d <= 7 ? 'text-red-600' : 'text-slate-500'}`}>
                        {d === 0 ? 'Today' : `${d}d`}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
