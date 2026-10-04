import { useState, type FormEvent } from 'react'
import { useToast } from '../components/toast'
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Table, Td, Textarea, Toggle } from '../components/ui'
import { api } from '../lib/api'
import type { Category } from '../lib/types'
import { useFetch } from '../lib/useFetch'

export default function Categories() {
  const toast = useToast()
  const list = useFetch(() => api.get<Category[]>('/admin/categories'))
  const [editing, setEditing] = useState<Category | 'new' | null>(null)

  const toggle = async (c: Category) => {
    try {
      await api.patch(`/admin/categories/${c.id}`, { is_active: !c.is_active })
      list.reload()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Categories"
        description="Group settlements so users can filter them in the app. Inactive categories are hidden from users."
        actions={<Button onClick={() => setEditing('new')}>+ New category</Button>}
      />
      <Card>
        {list.error ? (
          <div className="p-4">
            <ErrorBox message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : !list.data?.length ? (
          <Empty title="No categories yet" description="You need at least one category before creating a settlement." />
        ) : (
          <Table head={['Name', 'Description', 'Settlements', 'Active', '']}>
            {list.data.map((c) => (
              <tr key={c.id}>
                <Td className="font-medium text-slate-900">{c.name}</Td>
                <Td className="max-w-md text-slate-500">{c.description || '—'}</Td>
                <Td className="tabular-nums">{c.claim_count}</Td>
                <Td>
                  <Toggle checked={c.is_active} onChange={() => toggle(c)} />
                </Td>
                <Td className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>
                    Edit
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <CategoryModal category={editing === 'new' ? null : editing} open={editing !== null} onClose={() => setEditing(null)} onSaved={list.reload} />
    </>
  )
}

function CategoryModal({ category, open, onClose, onSaved }: { category: Category | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastOpen, setLastOpen] = useState(false)

  if (open && !lastOpen) {
    setLastOpen(true)
    setName(category?.name ?? '')
    setDescription(category?.description ?? '')
    setError(null)
  } else if (!open && lastOpen) {
    setLastOpen(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (category) await api.patch(`/admin/categories/${category.id}`, { name, description })
      else await api.post('/admin/categories', { name, description })
      toast(category ? 'Category updated' : 'Category created')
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
      title={category ? 'Edit category' : 'New category'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Name">
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Data Breach" />
        </Field>
        <Field label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}
