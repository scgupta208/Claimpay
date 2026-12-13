import { Link } from 'react-router-dom'
import { Button, Card, Empty, ErrorBox, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { daysLeftLabel, daysUntil, formatDate } from '../lib/format'
import type { Dashboard as DashboardData } from '../lib/types'
import { useFetch } from '../lib/useFetch'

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

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="View upcoming deadlines and open the pages you use most."
        actions={
          <Link to="/settlements?new=1">
            <Button>+ New settlement</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total users" value={data.totalUsers} to="/users" />
        <Stat label="Settlements" value={data.totalClaims} to="/settlements" />
        <Stat label="Tracked claims" value={data.trackedClaims} to="/tracked-claims" />
        <Stat label="Active subscriptions" value={data.activeSubscriptions} to="/users" />
      </div>

      <Card className="mt-6">
        <div className="px-5 pt-5">
          <h2 className="text-sm font-semibold">Upcoming deadlines</h2>
          <p className="text-xs text-slate-500">Published settlements closing soonest.</p>
        </div>
        {data.upcomingDeadlines.length === 0 ? (
          <Empty title="No upcoming deadlines" />
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {data.upcomingDeadlines.map((c) => (
              <li key={c.id}>
                <Link to={`/settlements/${c.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.provider_name}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm tabular-nums">{formatDate(c.deadline)}</p>
                    <p className={`text-xs font-semibold ${daysUntil(c.deadline) <= 7 ? 'text-red-600' : 'text-slate-500'}`}>
                      {daysLeftLabel(c.deadline)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
