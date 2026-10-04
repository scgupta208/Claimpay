import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Button, ErrorBox, Field, Input } from '../components/ui'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { user, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to="/" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await login(email, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen">
      <div className="hidden flex-1 flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <img src="/favicon.svg" className="size-9" alt="" />
          <span className="text-lg font-semibold">ClaimPay</span>
        </div>
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">Manage settlements, eligibility and claim payouts in one place.</h2>
          <p className="mt-4 text-slate-400">Publish new class-action settlements, configure eligibility questions, and move users' claims from filed to paid.</p>
        </div>
        <p className="text-xs text-slate-500">Restricted to ADMIN and SUPER_ADMIN accounts.</p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div>
            <img src="/favicon.svg" className="mb-6 size-10 lg:hidden" alt="" />
            <h1 className="text-2xl font-semibold tracking-tight">Sign in to Admin</h1>
            <p className="mt-1 text-sm text-slate-500">Use your ClaimPay admin credentials.</p>
          </div>
          {error && <ErrorBox message={error} />}
          <Field label="Email">
            <Input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" loading={submitting}>
            Sign in
          </Button>
        </form>
      </div>
    </div>
  )
}
