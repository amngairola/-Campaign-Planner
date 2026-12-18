import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import BrandLogo from '../common/BrandLogo';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import CampaignWorkflowPanel from '../../features/workflow/components/CampaignWorkflowPanel';

const ROLE_META = {
  MARKETING_USER: {
    label: 'Marketing User',
    variant: 'default',
  },
  ADMISSIONS_ADVISOR: {
    label: 'Admissions Advisor',
    variant: 'warning',
  },
};

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isMarketingUser = user?.role === 'MARKETING_USER';
  const roleMeta = ROLE_META[user?.role] || {
    label: user?.role || 'User',
    variant: 'secondary',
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
    `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="shrink-0">
              <BrandLogo />
            </Link>
            {isMarketingUser && (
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

          <div className="flex items-center gap-2.5">
            <Badge variant={roleMeta.variant} className="hidden sm:inline-flex">
              {roleMeta.label}
            </Badge>

            <div className="hidden sm:block">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2">
                    <span className="max-w-36 truncate font-medium text-slate-800">
                      {user?.name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <p className="truncate text-sm font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-xs font-normal text-slate-500">{user?.email}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={handleLogout}
                    disabled={loggingOut}
                    className="text-rose-700 focus:bg-rose-50 focus:text-rose-800"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>{loggingOut ? 'Signing out...' : 'Log out'}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <Button
              variant="outline"
              size="icon"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="sm:hidden"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 sm:hidden">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900">{user?.name}</p>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
              <Badge variant={roleMeta.variant}>{roleMeta.label}</Badge>
            </div>

            {isMarketingUser && (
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

            <Button
              variant="outline"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {loggingOut ? 'Signing out...' : 'Log out'}
            </Button>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {isMarketingUser ? (
          <div className="flex flex-col lg:flex-row lg:items-start lg:gap-7">
            <div className="order-2 min-w-0 flex-1 lg:order-1">{children}</div>
            <div className="order-1 lg:order-2 lg:shrink-0">
              <CampaignWorkflowPanel />
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl">{children}</div>
        )}
      </main>
    </div>
  );
}
