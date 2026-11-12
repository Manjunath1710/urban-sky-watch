import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/useAuth.js'

const primaryLinks = [
  { to: '/map', label: 'Map' },
  { to: '/community', label: 'Community' },
  { to: '/sky', label: "Tonight's Sky" },
]

const accountLinks = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/observe', label: 'Submit' },
  { to: '/admin', label: 'Admin' },
]

function linkClass({ isActive }) {
  return [
    'rounded-sm px-2 py-2 text-sm',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    isActive ? 'text-accent' : 'text-muted hover:text-ink',
  ].join(' ')
}

export function Header() {
  const { user, userProfile, isAdmin, logout, loading } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    try {
      await logout()
      navigate('/login')
    } catch (err) {
      console.error('Sign out failed:', err)
    }
  }

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <NavLink
          to="/"
          end
          className="text-base font-medium tracking-tight text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          Urban Sky Watch
        </NavLink>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8 lg:justify-end">
          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {primaryLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3 sm:border-t-0 sm:border-l sm:pl-4 sm:pt-0">
            <nav aria-label="Account" className="flex flex-wrap items-center gap-1">
              {accountLinks.map((link) => (
                <NavLink key={link.to} to={link.to} className={linkClass}>
                  {link.label}
                </NavLink>
              ))}
            </nav>

            {loading ? (
              <span className="font-mono text-xs text-muted">Checking session...</span>
            ) : user ? (
              <div className="flex items-center gap-2 pl-2">
                <span className="inline-flex items-center rounded-sm border border-line bg-surface-2 px-2 py-1 font-mono text-xs text-muted">
                  <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {userProfile?.displayName || user.displayName || user.email?.split('@')[0]}
                  {isAdmin && (
                    <span className="ml-1.5 rounded-xs border border-accent/50 bg-accent/20 px-1 py-0.2 text-[9px] font-mono font-semibold text-accent uppercase">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-sm border border-line bg-bg px-2.5 py-1 text-xs text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-2">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-sm bg-accent px-3 py-1.5 text-xs font-medium text-bg hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-sm border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
