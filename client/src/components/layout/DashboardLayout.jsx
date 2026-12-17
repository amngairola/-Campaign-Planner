import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import BrandLogo from '../common/BrandLogo';

const ROLE_META = {
  MARKETING_USER: {
    label: 'Marketing User',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  },
  ADMISSIONS_ADVISOR: {
    label: 'Admissions Advisor',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
};

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roleMeta = ROLE_META[user?.role] || {
    label: user?.role || 'User',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="shrink-0">
              <BrandLogo />
            </Link>
            {user?.role === 'MARKETING_USER' && (
              <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary navigation">
                <NavLink to="/dashboard" end className={navLinkClass}>
                  Campaigns
                </NavLink>
                <NavLink to="/campaigns/launched" className={navLinkClass}>
                  Launched
                </NavLink>
                <NavLink to="/campaigns/new" className={navLinkClass}>
                  New Brief
                </NavLink>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>

            <span
              className={`hidden items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset sm:inline-flex ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="hidden rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex"
            >
              {loggingOut ? 'Signing out...' : 'Log out'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 sm:hidden"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 sm:hidden">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900">{user?.name}</p>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${roleMeta.badgeClass}`}
              >
                {roleMeta.label}
              </span>
            </div>

            {user?.role === 'MARKETING_USER' && (
              <nav className="mb-3 flex flex-col gap-1" aria-label="Mobile navigation">
                <NavLink
                  to="/dashboard"
                  end
                  onClick={() => setMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  Campaigns
                </NavLink>
                <NavLink
                  to="/campaigns/launched"
                  onClick={() => setMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  Launched
                </NavLink>
                <NavLink
                  to="/campaigns/new"
                  onClick={() => setMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  New Brief
                </NavLink>
              </nav>
            )}

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {loggingOut ? 'Signing out...' : 'Log out'}
            </button>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
