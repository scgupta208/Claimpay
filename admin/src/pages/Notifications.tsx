import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/toast'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, PageHeader, Select, Table, Td, Textarea } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDateTime, humanize } from '../lib/format'
import { CHANNELS, PUSH_TOPICS, TRACKED_STATUSES, type Audience, type Broadcast, type Channel, type Claim, type ClaimDetail, type PushTopic, type TrackedStatus } from '../lib/types'
import { useFetch } from '../lib/useFetch'

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: 'ALL', label: 'All customers' },
  { value: 'SETTLEMENT', label: 'Customers tracking a settlement' },
  { value: 'CUSTOM', label: 'Custom audience' },
]

const audienceLabel = (b: Broadcast) =>
  b.audience === 'ALL'
    ? 'All customers'
    : [b.claim_title && `Tracking ${b.claim_title}`, b.stages.length > 0 && b.stages.map(humanize).join(', ')].filter(Boolean).join(' · ')

export default function Notifications() {
  const toast = useToast()
  const [params] = useSearchParams()
  const preselected = params.get('claim') ?? ''
  const [audience, setAudience] = useState<Audience>(preselected ? 'SETTLEMENT' : 'ALL')
  const [claimId, setClaimId] = useState(preselected)
  const [stages, setStages] = useState<TrackedStatus[]>([])
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [channels, setChannels] = useState<Channel[]>(['PUSH', 'IN_APP'])
  const [topic, setTopic] = useState<PushTopic>(preselected ? 'CLAIM_UPDATES' : 'OPPORTUNITIES')
  const [sending, setSending] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reach, setReach] = useState<number | null>(null)

  const claims = useFetch(() => api.get<Claim[]>('/admin/claims'))
  const history = useFetch(() => api.get<{ broadcasts: Broadcast[]; providers: { push: boolean; email: boolean } }>('/admin/notifications'))
  const settlement = useFetch(() => (claimId ? api.get<ClaimDetail>(`/admin/claims/${claimId}`) : Promise.resolve(null)), [claimId])

  const needsClaim = audience === 'SETTLEMENT'
  const showClaim = audience !== 'ALL'
  const ready = !needsClaim || claimId
  const stageKey = stages.join(',')

  useEffect(() => {
    if (audience === 'SETTLEMENT' || (audience === 'CUSTOM' && claimId)) setTopic('CLAIM_UPDATES')
    else if (audience === 'ALL') setTopic('OPPORTUNITIES')
  }, [audience, claimId])

  // How many customers the current audience reaches
  useEffect(() => {
    if (!ready || (audience === 'CUSTOM' && !claimId && !stages.length)) {
      setReach(null)
      return
    }
    let cancelled = false
    api
      .get<{ count: number }>('/admin/notifications/audience', { audience, claim_id: showClaim ? claimId : '', stages: audience === 'CUSTOM' ? stageKey : '' })
      .then((r) => !cancelled && setReach(r.count))
      .catch(() => !cancelled && setReach(null))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, claimId, stageKey])

  const toggle = <T,>(list: T[], value: T, on: boolean) => (on ? [...list, value] : list.filter((x) => x !== value))

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!confirm(`Send “${title}” to ${reach ?? 'the selected'} customer${reach === 1 ? '' : 's'}?`)) return
    setSending(true)
    try {
      await api.post('/admin/notifications', {
        title,
        message,
        audience,
        claim_id: showClaim && claimId ? claimId : null,
        stages: audience === 'CUSTOM' ? stages : [],
        channels,
        topic,
      })
      toast(`Sent to ${reach} customer${reach === 1 ? '' : 's'}`)
      setTitle('')
      setMessage('')
      history.reload()
      settlement.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  const recordCheck = async () => {
    setChecking(true)
    try {
      await api.post(`/admin/claims/${claimId}/checked`)
      settlement.reload()
      toast('Check recorded. Nothing was sent.')
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setChecking(false)
    }
  }

  const providers = history.data?.providers
  const offline = channels.filter((c) => (c === 'PUSH' && providers && !providers.push) || (c === 'EMAIL' && providers && !providers.email))

  return (
    <>
      <PageHeader title="Notifications" description="Choose recipients, write the message, and select delivery channels." />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-5">
          <h2 className="text-sm font-semibold">New notification</h2>
          <form onSubmit={send} className="mt-4 space-y-4">
            {error && <ErrorBox message={error} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Audience">
                <Select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                  {AUDIENCES.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {showClaim && (
                <Field label={audience === 'CUSTOM' ? 'Settlement (optional)' : 'Settlement'}>
                  <Select required={needsClaim} value={claimId} onChange={(e) => setClaimId(e.target.value)}>
                    <option value="">{audience === 'CUSTOM' ? 'Any settlement' : 'Choose a settlement'}</option>
                    {claims.data?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
            {audience === 'CUSTOM' && (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-slate-700">Tracking stage</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {TRACKED_STATUSES.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" className="size-4 accent-brand-600" checked={stages.includes(s)} onChange={(e) => setStages((x) => toggle(x, s, e.target.checked))} />
                      {humanize(s)}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-500">Leave all unticked to include every stage.</p>
              </fieldset>
            )}
            <Field label="Title">
              <Input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Northwind Telecom claim update" />
            </Field>
            <Field label="Message">
              <Textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
            </Field>
            <Field label="App push preference">
              <Select value={topic} onChange={(e) => setTopic(e.target.value as PushTopic)}>
                {PUSH_TOPICS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-slate-700">Delivery channels</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {CHANNELS.map((c) => (
                  <label key={c.value} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" className="size-4 accent-brand-600" checked={channels.includes(c.value)} onChange={(e) => setChannels((x) => toggle(x, c.value, e.target.checked))} />
                    {c.label}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-500">Push is sent only when the customer has the matching app push preference turned on. In-app inbox delivery is unchanged.</p>
              {offline.length > 0 && (
                <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
                  {offline.map((c) => (c === 'PUSH' ? 'Push' : 'Email')).join(' and ')} delivery starts once{' '}
                  {offline.map((c) => (c === 'PUSH' ? 'Firebase' : 'the email service')).join(' and ')} {offline.length > 1 ? 'are' : 'is'} connected. Until then
                  the message is saved to each customer’s in-app inbox{channels.includes('IN_APP') ? '' : ' only if In-app inbox is ticked'}.
                </p>
              )}
            </fieldset>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-sm text-slate-500">{reach === null ? 'Choose an audience' : `Reaches ${reach} customer${reach === 1 ? '' : 's'}`}</p>
              <Button type="submit" loading={sending} disabled={!ready || !channels.length || !reach}>
                Send notification
              </Button>
            </div>
          </form>
        </Card>

        <Card className="h-fit p-5">
          <h2 className="text-sm font-semibold">Settlement updates</h2>
          {!claimId ? (
            <p className="mt-2 text-sm text-slate-500">Choose a settlement to see its last update and record a news check.</p>
          ) : settlement.loading && !settlement.data ? (
            <Loading />
          ) : settlement.data ? (
            <dl className="mt-3 space-y-4 text-sm">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last update sent</dt>
                <dd className="mt-1">
                  {settlement.data.last_update ? (
                    <>
                      <span className="text-slate-500">{formatDateTime(settlement.data.last_update.created_at)}</span>
                      <span className="mt-0.5 block text-slate-800">{settlement.data.last_update.message}</span>
                    </>
                  ) : (
                    <span className="text-slate-400">No updates sent yet</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last checked for news</dt>
                <dd className="mt-1">{formatDate(settlement.data.last_checked_at)}</dd>
              </div>
              <Button variant="secondary" className="w-full" onClick={recordCheck} loading={checking}>
                Record check only
              </Button>
              <p className="text-xs text-slate-500">Records that you checked for news today. Sends nothing.</p>
            </dl>
          ) : null}
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold">Sent notifications</h2>
      <Card>
        {history.error ? (
          <div className="p-4">
            <ErrorBox message={history.error} onRetry={history.reload} />
          </div>
        ) : history.loading && !history.data ? (
          <Loading />
        ) : !history.data?.broadcasts.length ? (
          <Empty title="Nothing sent yet" />
        ) : (
          <Table head={['Sent', 'Message', 'Audience', 'Channels', 'Recipients']}>
            {history.data.broadcasts.map((b) => (
              <tr key={b.id}>
                <Td className="whitespace-nowrap">
                  {formatDateTime(b.created_at)}
                  <p className="text-xs text-slate-500">{[b.sent_by_first_name, b.sent_by_last_name].filter(Boolean).join(' ') || b.sent_by_email}</p>
                </Td>
                <Td className="max-w-sm">
                  <p className="font-medium text-slate-900">{b.title}</p>
                  <p className="truncate text-xs text-slate-500">{b.message}</p>
                </Td>
                <Td>{audienceLabel(b)}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {b.channels.map((c) => (
                      <Badge key={c}>{humanize(c)}</Badge>
                    ))}
                  </div>
                </Td>
                <Td className="tabular-nums">{b.recipient_count}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}
