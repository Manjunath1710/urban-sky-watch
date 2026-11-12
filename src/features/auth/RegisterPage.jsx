import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { formatAuthError } from './authUtils.js'
import { useAuth } from './useAuth.js'

export function RegisterPage() {
  const { registerWithEmail, loginWithGoogle, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname || '/dashboard'

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)

  if (user && !submitting) {
    return <Navigate to={from} replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!displayName.trim()) {
      setError('Please provide an observer display name.')
      return
    }
    if (!email.trim()) {
      setError('Please provide a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await registerWithEmail(email, password, displayName)
      navigate(from, { replace: true })
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGoogleLogin() {
    setError('')
    setGoogleSubmitting(true)
    try {
      await loginWithGoogle()
      navigate(from, { replace: true })
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      setGoogleSubmitting(false)
    }
  }

  return (
    <section className="mx-auto max-w-md px-4 py-16 sm:px-6 sm:py-24">
      <div className="rounded-sm border border-line bg-surface p-6 sm:p-8">
        <p className="font-mono text-xs tracking-wider text-accent uppercase">
          New Observer Registration
        </p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-3xl">
          Create Account
        </h1>
        <p className="mt-2 text-sm text-muted">
          Join India’s community sky observation registry.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-sm border border-red-500/40 bg-red-950/20 p-3 text-sm text-red-200"
          >
            <p className="font-mono text-xs font-semibold text-red-400">Registration Alert</p>
            <p className="mt-1">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="displayName"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Observer Display Name
            </label>
            <input
              id="displayName"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Manjunath S."
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              disabled={submitting || googleSubmitting}
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Email Address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="observer@domain.in"
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              disabled={submitting || googleSubmitting}
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Password (min. 6 characters)
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              disabled={submitting || googleSubmitting}
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              disabled={submitting || googleSubmitting}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || googleSubmitting}
            className="mt-2 inline-flex w-full items-center justify-center rounded-sm bg-accent px-4 py-3 text-sm font-medium text-bg transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {submitting ? 'Creating Profile...' : 'Complete Registration'}
          </button>
        </form>

        <div className="relative my-6 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-line" />
          </div>
          <span className="relative bg-surface px-3 font-mono text-xs text-muted uppercase">
            or
          </span>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={submitting || googleSubmitting}
          className="inline-flex w-full items-center justify-center gap-3 rounded-sm border border-line bg-surface-2 px-4 py-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2/80 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              fill="#EA4335"
              d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
            />
            <path
              fill="#FBBC05"
              d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.3 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
            />
            <path
              fill="#34A853"
              d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16C3.7 20.4 7.5 23 12 23z"
            />
          </svg>
          {googleSubmitting ? 'Registering with Google...' : 'Register with Google'}
        </button>

        <p className="mt-6 text-center text-xs text-muted">
          Already registered?{' '}
          <Link to="/login" state={{ from: location.state?.from }} className="text-accent underline hover:text-accent/80">
            Sign in
          </Link>
        </p>
      </div>
    </section>
  )
}
