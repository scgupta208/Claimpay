import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { RULE_RESULTS, type Rule, type RuleResult } from '../lib/types'
import { useFetch } from '../lib/useFetch'
import { useToast } from './toast'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Select, StatusBadge, Textarea, Toggle } from './ui'

export default function EligibilityRules({ claimId }: { claimId: string }) {
  const toast = useToast()
  const { data, error, loading, reload } = useFetch(() => api.get<Rule[]>(`/admin/claims/${claimId}/rules`), [claimId])
  const [editing, setEditing] = useState<Rule | 'new' | null>(null)

  const toggleActive = async (r: Rule) => {
    try {
      await api.patch(`/admin/rules/${r.id}`, { is_active: !r.is_active })
      reload()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  const remove = async (r: Rule) => {
    if (!confirm(`Delete rule “${r.rule_name}”?`)) return
    try {
      await api.delete(`/admin/rules/${r.id}`)
      toast('Rule deleted')
      reload()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">Eligibility rules</h2>
          <p className="text-xs text-slate-500">Lower priority number is evaluated first.</p>
        </div>
        <Button size="sm" onClick={() => setEditing('new')}>
          + Add rule
        </Button>
      </div>

      <div className="mx-5 mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
        Heads-up: the backend evaluator currently returns the result of the highest-priority active rule without checking the
        user's answers against <code>definition</code>.
      </div>

      {error ? (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      ) : loading && !data ? (
        <Loading />
      ) : !data?.length ? (
        <Empty title="No rules yet" description="Without rules, every user is marked eligible." />
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {data.map((r) => (
            <li key={r.id} className={`flex gap-4 px-5 py-4 ${r.is_active ? '' : 'opacity-50'}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-slate-900">{r.rule_name}</p>
                  <StatusBadge status={r.result} />
                  <Badge>P{r.priority}</Badge>
                </div>
                <pre className="mt-2 max-h-28 overflow-auto rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                  {JSON.stringify(r.definition, null, 2)}
                </pre>
              </div>
              <div className="flex shrink-0 items-start gap-1">
                <Toggle checked={r.is_active} onChange={() => toggleActive(r)} />
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" className="text-red-600" onClick={() => remove(r)}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <RuleModal
        claimId={claimId}
        rule={editing === 'new' ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />
    </Card>
  )
}

function RuleModal({
  claimId,
  rule,
  open,
  onClose,
  onSaved,
}: {
  claimId: string
  rule: Rule | null
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [result, setResult] = useState<RuleResult>('ELIGIBLE')
  const [priority, setPriority] = useState(1)
  const [definition, setDefinition] = useState('{}')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastOpen, setLastOpen] = useState(false)

  if (open && !lastOpen) {
    setLastOpen(true)
    setName(rule?.rule_name ?? '')
    setResult(rule?.result ?? 'ELIGIBLE')
    setPriority(rule?.priority ?? 1)
    setDefinition(JSON.stringify(rule?.definition ?? {}, null, 2))
    setError(null)
  } else if (!open && lastOpen) {
    setLastOpen(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    let parsed: unknown
    try {
      parsed = JSON.parse(definition || '{}')
    } catch {
      setError('Definition must be valid JSON.')
      return
    }
    setSaving(true)
    const body = { rule_name: name, result, priority, definition: parsed }
    try {
      if (rule) await api.patch(`/admin/rules/${rule.id}`, body)
      else await api.post(`/admin/claims/${claimId}/rules`, body)
      toast(rule ? 'Rule updated' : 'Rule added')
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={rule ? 'Edit rule' : 'Add rule'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rule-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="rule-form" onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Rule name" hint="Shown to the user as the reason for the result.">
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Account held during class period" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Result">
            <Select value={result} onChange={(e) => setResult(e.target.value as RuleResult)}>
              {RULE_RESULTS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Input type="number" min={1} value={priority} onChange={(e) => setPriority(Number(e.target.value))} />
          </Field>
        </div>
        <Field label="Definition (JSON)">
          <Textarea rows={6} className="font-mono text-xs" value={definition} onChange={(e) => setDefinition(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}
