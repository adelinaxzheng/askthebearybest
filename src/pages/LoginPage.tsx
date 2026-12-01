import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { MIN_PASSWORD } from '../lib/auth'
import { useAuth } from '../store/useAuth'

/** Sign in, or create an account with just a username, a display name and a password. */
export function LoginPage() {
  const { status, signIn, signUp } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (status === 'signedIn') return <Navigate to="/" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const message = mode === 'signin' ? await signIn(username, password) : await signUp(username, displayName, password)
    setBusy(false)
    if (message) setError(message)
    else navigate('/', { replace: true })
  }

  const field = 'mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2 text-base text-bark-dark outline-none focus:border-honey'

  return (
    <div className="mx-auto max-w-sm pt-6">
      <h1 className="text-2xl font-extrabold text-bark">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h1>
      <p className="mt-1 text-sm text-bark/70">
        {mode === 'signin' ? 'Sign in to see your classes and feed your bears.' : 'Pick a username and password. You can join a class right after.'}
      </p>

      <div className="mt-4 flex rounded-full bg-sand p-0.5 text-sm font-semibold" role="tablist" aria-label="Sign in or create account">
        {(['signin', 'signup'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => { setMode(m); setError(null) }}
            className={`flex-1 rounded-full px-3 py-1.5 ${mode === m ? 'bg-white text-bark shadow-sm' : 'text-bark/70'}`}
          >
            {m === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3 rounded-2xl border border-sand bg-white p-5 shadow-sm">
        <label className="block text-sm font-semibold text-bark">
          Username
          <input id="username" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} className={field} />
          {mode === 'signup' && <span className="mt-1 block text-xs font-normal text-bark/60">3 to 20 letters, numbers or underscores. You sign in with this.</span>}
        </label>
        {mode === 'signup' && (
          <label className="block text-sm font-semibold text-bark">
            Display name
            <input id="display-name" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={field} />
            <span className="mt-1 block text-xs font-normal text-bark/60">This is the name classmates see on posts and the leaderboard.</span>
          </label>
        )}
        <label className="block text-sm font-semibold text-bark">
          Password
          <input
            id="password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
          {mode === 'signup' && <span className="mt-1 block text-xs font-normal text-bark/60">At least {MIN_PASSWORD} characters. There is no password reset, so keep it somewhere safe.</span>}
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-full bg-honey px-4 py-2 font-bold text-bark-dark hover:brightness-95 disabled:opacity-60">
          {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>
    </div>
  )
}
