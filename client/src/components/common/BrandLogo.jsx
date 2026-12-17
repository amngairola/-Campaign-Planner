export default function BrandLogo({ dark = false }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ${
          dark
            ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30'
            : 'bg-indigo-600 text-white'
        }`}
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
          <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
      </div>
      <div>
        <p
          className={`text-sm font-semibold tracking-tight ${
            dark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Connected University
        </p>
        <p className={`text-xs font-medium ${dark ? 'text-indigo-200' : 'text-indigo-600'}`}>
          EDMO 360 Campaign Planner
        </p>
      </div>
    </div>
  );
}
