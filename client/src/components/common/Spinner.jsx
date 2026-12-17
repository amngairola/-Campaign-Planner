export default function Spinner({ label = 'Loading...', size = 'md' }) {
  const sizeClass = size === 'sm' ? 'h-4 w-4 border-2' : 'h-7 w-7 border-[3px]';

  return (
    <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-slate-600">
      <span
        className={`${sizeClass} inline-block animate-spin rounded-full border-slate-200 border-t-indigo-600`}
        aria-hidden="true"
      />
      {label && <span>{label}</span>}
    </div>
  );
}
