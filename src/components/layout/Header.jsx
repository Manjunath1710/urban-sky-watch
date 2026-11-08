import { NavLink } from 'react-router-dom'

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
          <nav aria-label="Primary" className="flex flex-wrap gap-1">
            {primaryLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>
          <nav aria-label="Account" className="flex flex-wrap gap-1">
            {accountLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
    </header>
  )
}
