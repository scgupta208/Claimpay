import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { humanize } from '../lib/format'
import { QUESTION_TYPES, SCORED_TYPES, YES_NO_ANSWERS, type Question, type QuestionType } from '../lib/types'
import { useFetch } from '../lib/useFetch'
import { useToast } from './toast'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Select, Textarea, Toggle } from './ui'

const HAS_OPTIONS: QuestionType[] = ['SINGLE_CHOICE', 'MULTI_CHOICE']
const parseOptions = (text: string) => text.split('\n').map((o) => o.trim()).filter(Boolean)

export default function EligibilityQuestions({ claimId, onChange }: { claimId: string; onChange: () => void }) {
  const toast = useToast()
  const questions = useFetch(() => api.get<Question[]>(`/admin/claims/${claimId}/questions`), [claimId])
  const { data, error, loading } = questions
  const reload = () => {
    questions.reload()
    onChange()
  }
  const [editing, setEditing] = useState<Question | 'new' | null>(null)

  const toggleActive = async (q: Question) => {
    try {
      await api.patch(`/admin/questions/${q.id}`, { is_active: !q.is_active })
      reload()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  const remove = async (q: Question) => {
    if (!confirm(`Delete question “${q.question_text}”? Users' saved answers to it will also be removed.`)) return
    try {
      await api.delete(`/admin/questions/${q.id}`)
      toast('Question deleted')
      reload()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">Eligibility setup</h2>
          <p className="text-xs text-slate-500">
            Ask three questions and set the qualifying answer for each. A customer is eligible when every answer qualifies.
          </p>
        </div>
        <Button size="sm" onClick={() => setEditing('new')}>
          + Add question
        </Button>
      </div>

      {error ? (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      ) : loading && !data ? (
        <Loading />
      ) : !data?.length ? (
        <Empty title="No questions yet" description="Until questions are set up, customers see “Eligibility check unavailable”." />
      ) : (
        <ol className="divide-y divide-slate-100">
          {data.map((q, i) => (
            <li key={q.id} className={`flex gap-4 px-5 py-4 ${q.is_active ? '' : 'opacity-50'}`}>
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">{q.question_text}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {q.question_type === 'YES_NO'
                    ? 'Answers: Yes / No / Unsure'
                    : `${humanize(q.question_type)}${q.options?.length ? `: ${q.options.join(' / ')}` : ''}`}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {!SCORED_TYPES.includes(q.question_type) ? (
                    <Badge>Not scored</Badge>
                  ) : q.qualifying_answers.length ? (
                    <Badge tone="green">Qualifying answer: {q.qualifying_answers.join(' or ')}</Badge>
                  ) : (
                    <Badge tone="amber">Qualifying answer not set</Badge>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-start gap-1">
                <Toggle checked={q.is_active} onChange={() => toggleActive(q)} />
                <Button size="sm" variant="ghost" onClick={() => setEditing(q)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" className="text-red-600" onClick={() => remove(q)}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <QuestionModal
        claimId={claimId}
        question={editing === 'new' ? null : editing}
        open={editing !== null}
        nextOrder={(data?.length ?? 0) + 1}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />
    </Card>
  )
}

function QuestionModal({
  claimId,
  question,
  open,
  nextOrder,
  onClose,
  onSaved,
}: {
  claimId: string
  question: Question | null
  open: boolean
  nextOrder: number
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [type, setType] = useState<QuestionType>('YES_NO')
  const [options, setOptions] = useState('')
  const [order, setOrder] = useState(1)
  const [required, setRequired] = useState(true)
  const [qualifying, setQualifying] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastOpen, setLastOpen] = useState(false)

  // Reset form each time the modal opens
  if (open && !lastOpen) {
    setLastOpen(true)
    setText(question?.question_text ?? '')
    setType(question?.question_type ?? 'YES_NO')
    setOptions(question?.options?.join('\n') ?? '')
    setOrder(question?.display_order ?? nextOrder)
    setRequired(question?.is_required ?? true)
    setQualifying(question?.qualifying_answers ?? [])
    setError(null)
  } else if (!open && lastOpen) {
    setLastOpen(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const opts = parseOptions(options)
    if (HAS_OPTIONS.includes(type) && opts.length < 2) {
      setError('Add at least two options, one per line.')
      return
    }
    const answers = HAS_OPTIONS.includes(type) ? qualifying.filter((a) => opts.includes(a)) : type === 'YES_NO' ? qualifying : []
    if (SCORED_TYPES.includes(type) && !answers.length) {
      setError('Choose the qualifying answer.')
      return
    }
    setSaving(true)
    const body = {
      question_text: text,
      question_type: type,
      options: HAS_OPTIONS.includes(type) ? opts : [],
      display_order: order,
      is_required: required,
      qualifying_answers: answers,
    }
    try {
      if (question) await api.patch(`/admin/questions/${question.id}`, body)
      else await api.post(`/admin/claims/${claimId}/questions`, body)
      toast(question ? 'Question updated' : 'Question added')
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
      title={question ? 'Edit question' : 'Add question'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="question-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="question-form" onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Question">
          <Textarea required value={text} onChange={(e) => setText(e.target.value)} placeholder="Did you hold an account between 2019 and 2023?" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Answer type">
            <Select value={type} onChange={(e) => setType(e.target.value as QuestionType)}>
              {QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {humanize(t)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Display order">
            <Input type="number" min={0} value={order} onChange={(e) => setOrder(Number(e.target.value))} />
          </Field>
        </div>
        {HAS_OPTIONS.includes(type) && (
          <Field label="Options" hint="One option per line.">
            <Textarea rows={4} value={options} onChange={(e) => setOptions(e.target.value)} />
          </Field>
        )}
        {type === 'YES_NO' && (
          <Field label="Qualifying answer">
            <Select value={qualifying[0] ?? ''} onChange={(e) => setQualifying(e.target.value ? [e.target.value] : [])}>
              <option value="">Choose…</option>
              {YES_NO_ANSWERS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </Select>
          </Field>
        )}
        {HAS_OPTIONS.includes(type) && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-slate-700">Qualifying answers</legend>
            {parseOptions(options).length < 2 ? (
              <p className="text-xs text-slate-500">Add the options above first.</p>
            ) : (
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {parseOptions(options).map((o) => (
                  <label key={o} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-slate-300 accent-brand-600"
                      checked={qualifying.includes(o)}
                      onChange={(e) => setQualifying((q) => (e.target.checked ? [...q, o] : q.filter((x) => x !== o)))}
                    />
                    {o}
                  </label>
                ))}
              </div>
            )}
            <p className="mt-1 text-xs text-slate-500">An answer qualifies if it is any of the ticked options.</p>
          </fieldset>
        )}
        {!SCORED_TYPES.includes(type) && (
          <p className="text-xs text-slate-500">Text and date answers are saved with the claim but don’t affect the eligibility result.</p>
        )}
        <label className="flex items-center gap-3 text-sm text-slate-700">
          <Toggle checked={required} onChange={setRequired} />
          Answer is required
        </label>
      </form>
    </Modal>
  )
}
