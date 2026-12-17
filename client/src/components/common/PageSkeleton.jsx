export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-hidden="true">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="h-4 w-32 rounded bg-slate-200" />
        <div className="mt-3 h-7 w-72 rounded bg-slate-200" />
        <div className="mt-2 h-4 w-96 max-w-full rounded bg-slate-100" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div key={item} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-3 h-6 w-16 rounded bg-slate-200" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="h-5 w-44 rounded bg-slate-200" />
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-14 rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-hidden="true">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="mt-3 h-8 w-80 max-w-full rounded bg-slate-200" />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-16 rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
      <div className="h-48 rounded-2xl border border-slate-200 bg-white p-6" />
      <div className="h-56 rounded-2xl border border-slate-200 bg-white p-6" />
    </div>
  );
}
