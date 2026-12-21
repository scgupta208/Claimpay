import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { api } from '../lib/api'
import { toDateInput } from '../lib/format'
import { LISTING_TYPES, type Category, type Claim } from '../lib/types'
import CompanyLogo from './CompanyLogo'
import { useToast } from './toast'
import { Button, ErrorBox, Field, Input, Modal, Select, Textarea, Toggle } from './ui'

const empty = {
  title: '',
  provider_name: '',
  company_website: '',
  listing_type: LISTING_TYPES[0],
  category_id: '',
  payout_amount: '',
  deadline: '',
  case_filed_date: '',
  case_number: '',
  settlement_website: '',
  external_url: '',
  administrator_name: '',
  summary: '',
  description: '',
  qualify_points: '',
  eligibility_required: true,
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</legend>
      {children}
    </fieldset>
  )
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
            title: claim.title,
            provider_name: claim.provider_name,
            company_website: claim.company_website ?? '',
            listing_type: claim.listing_type ?? LISTING_TYPES[0],
            category_id: claim.category_id,
            payout_amount: claim.payout_amount ?? '',
            deadline: toDateInput(claim.deadline),
            case_filed_date: toDateInput(claim.case_filed_date),
            case_number: claim.case_number ?? '',
            settlement_website: claim.settlement_website ?? '',
            external_url: claim.external_url ?? '',
            administrator_name: claim.administrator_name ?? '',
            summary: claim.summary ?? '',
            description: claim.description,
            qualify_points: (claim.qualify_points ?? []).join('\n'),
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
      case_filed_date: form.case_filed_date || null,
      qualify_points: form.qualify_points.split('\n').map((p) => p.trim()).filter(Boolean),
    }
    try {
      const saved = claim
        ? await api.patch<Claim>(`/admin/claims/${claim.id}`, body)
        : await api.post<Claim>('/admin/claims', body)
      toast(claim ? 'Settlement updated' : 'Draft saved')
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
            {claim ? 'Save changes' : 'Save draft'}
          </Button>
        </>
      }
    >
      <form id="claim-form" onSubmit={submit} className="grid gap-6 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <ErrorBox message={error} />
          </div>
        )}

        <Section title="Listing details">
          <div className="sm:col-span-2">
            <Field label="Settlement title">
              <Input required value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Acme Bank Data Breach Settlement" />
            </Field>
          </div>
          <Field label="Company / provider">
            <Input required value={form.provider_name} onChange={(e) => set('provider_name', e.target.value)} placeholder="Acme Bank" />
          </Field>
          <Field label="Company website" hint="Used to find the company logo.">
            <div className="flex items-center gap-2">
              <Input value={form.company_website} onChange={(e) => set('company_website', e.target.value)} placeholder="https://acmebank.com" />
              <CompanyLogo website={form.company_website} name={form.provider_name || '?'} size={38} />
            </div>
          </Field>
          <Field label="Listing type">
            <Select value={form.listing_type} onChange={(e) => set('listing_type', e.target.value)}>
              {LISTING_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Category">
            <Select required value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
              <option value="" disabled>
                {categories.length ? 'Select a category' : 'Create a category first'}
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {!c.is_active && ' (hidden)'}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estimated payout" hint="Free text, e.g. “Up to $250 per claim”">
            <Input value={form.payout_amount} onChange={(e) => set('payout_amount', e.target.value)} />
          </Field>
          <Field label="Official filing deadline">
            <Input type="date" value={form.deadline} onChange={(e) => set('deadline', e.target.value)} />
          </Field>
          <Field label="Case filed (optional)">
            <Input type="date" value={form.case_filed_date} onChange={(e) => set('case_filed_date', e.target.value)} />
          </Field>
          <Field label="Court case no. (optional)">
            <Input value={form.case_number} onChange={(e) => set('case_number', e.target.value)} placeholder="26-CV-12345" />
          </Field>
          <Field label="Official settlement website">
            <Input type="url" value={form.settlement_website} onChange={(e) => set('settlement_website', e.target.value)} placeholder="https://" />
          </Field>
          <Field label="Official claim form / filing link" hint="Required before publishing.">
            <Input type="url" value={form.external_url} onChange={(e) => set('external_url', e.target.value)} placeholder="https://" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Official administrator name (optional)">
              <Input value={form.administrator_name} onChange={(e) => set('administrator_name', e.target.value)} placeholder="Example Settlement Administration" />
            </Field>
          </div>
        </Section>

        <Section title="Customer-facing content">
          <div className="sm:col-span-2">
            <Field label="About this settlement / short summary">
              <Textarea rows={2} value={form.summary} onChange={(e) => set('summary', e.target.value)} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Full description" hint="The issue, covered dates, available benefits and filing details, from the official materials.">
              <Textarea required rows={4} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Who may qualify" hint="One point per line.">
              <Textarea rows={3} value={form.qualify_points} onChange={(e) => set('qualify_points', e.target.value)} />
            </Field>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200 sm:col-span-2">
            <span className="text-sm text-slate-700">Requires eligibility check</span>
            <Toggle checked={form.eligibility_required} onChange={(v) => set('eligibility_required', v)} />
          </div>
        </Section>
      </form>
    </Modal>
  )
}
