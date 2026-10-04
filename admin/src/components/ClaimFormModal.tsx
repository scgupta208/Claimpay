import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { toDateInput } from '../lib/format'
import { CLAIM_STATUSES, type Category, type Claim, type ClaimStatus } from '../lib/types'
import { useToast } from './toast'
import { Button, ErrorBox, Field, Input, Modal, Select, Textarea, Toggle } from './ui'

const empty = {
  category_id: '',
  title: '',
  provider_name: '',
  description: '',
  payout_amount: '',
  deadline: '',
  external_url: '',
  status: 'DRAFT' as ClaimStatus,
  eligibility_required: true,
}

export default function ClaimFormModal({
  open,
  onClose,
  onSaved,
  claim,
  categories,
}: {
  open: boolean
  onClose: () => void
  onSaved: (claim: Claim) => void
  claim?: Claim | null
  categories: Category[]
}) {
  const toast = useToast()
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setForm(
      claim
        ? {
            category_id: claim.category_id,
            title: claim.title,
            provider_name: claim.provider_name,
            description: claim.description,
            payout_amount: claim.payout_amount ?? '',
            deadline: toDateInput(claim.deadline),
            external_url: claim.external_url ?? '',
            status: claim.status,
            eligibility_required: claim.eligibility_required,
          }
        : { ...empty, category_id: categories.find((c) => c.is_active)?.id ?? '' },
    )
  }, [open, claim, categories])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const body = {
      ...form,
      deadline: form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : null,
      payout_amount: form.payout_amount || null,
      external_url: form.external_url || null,
    }
    try {
      const saved = claim
        ? await api.patch<Claim>(`/admin/claims/${claim.id}`, body)
        : await api.post<Claim>('/admin/claims', body)
      toast(claim ? 'Settlement updated' : 'Settlement created')
      onSaved(saved)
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
      wide
      title={claim ? 'Edit settlement' : 'New settlement'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="claim-form" loading={saving}>
            {claim ? 'Save changes' : 'Create settlement'}
          </Button>
        </>
      }
    >
      <form id="claim-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <ErrorBox message={error} />
          </div>
        )}
        <div className="sm:col-span-2">
          <Field label="Title">
            <Input required value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Acme Bank Data Breach Settlement" />
          </Field>
        </div>
        <Field label="Company / provider">
          <Input required value={form.provider_name} onChange={(e) => set('provider_name', e.target.value)} placeholder="Acme Bank" />
        </Field>
        <Field label="Category">
          <Select required value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
            <option value="" disabled>
              {categories.length ? 'Select a category' : 'Create a category first'}
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {!c.is_active && ' (inactive)'}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description">
            <Textarea required rows={4} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Who is affected and what the settlement covers." />
          </Field>
        </div>
        <Field label="Payout amount" hint="Free text, e.g. “Up to $500”">
          <Input value={form.payout_amount} onChange={(e) => set('payout_amount', e.target.value)} />
        </Field>
        <Field label="Claim deadline">
          <Input type="date" value={form.deadline} onChange={(e) => set('deadline', e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Official claim URL">
            <Input type="url" value={form.external_url} onChange={(e) => set('external_url', e.target.value)} placeholder="https://" />
          </Field>
        </div>
        <Field label="Status">
          <Select value={form.status} onChange={(e) => set('status', e.target.value as ClaimStatus)}>
            {CLAIM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-center justify-between gap-3 self-end rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
          <span className="text-sm text-slate-700">Requires eligibility check</span>
          <Toggle checked={form.eligibility_required} onChange={(v) => set('eligibility_required', v)} />
        </div>
      </form>
    </Modal>
  )
}
