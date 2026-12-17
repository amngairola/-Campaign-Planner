import BrandLogo from '../common/BrandLogo';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      <aside className="hidden bg-slate-900 px-10 py-12 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <div>
          <BrandLogo dark />
          <div className="mt-16 max-w-md">
            <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-indigo-400/30">
              EDMO 360 · AI Campaign Suite
            </span>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight text-white">
              Plan university enrollment campaigns with clarity and control.
            </h1>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              Connected University&apos;s workspace for campaign planning, AI-assisted channel
              allocations, Human-in-the-Loop approvals, Asset Studio governance, and simulated launches.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Role-Protected Workspace
          </p>
          <p className="mt-2 text-sm text-slate-300">
            Marketing Users manage campaigns in EDMO 360. Admissions Advisors remain isolated from
            planner endpoints via server-side RBAC enforcement.
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col justify-center px-4 py-12 sm:px-6 lg:col-span-7 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
              {subtitle && <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
