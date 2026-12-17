const VARIANT_CLASSES = {
  error: 'border-rose-200 bg-rose-50 text-rose-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-indigo-200 bg-indigo-50 text-indigo-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
};

export default function Alert({ variant = 'error', title, message, className = '' }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={`rounded-xl border px-4 py-3 text-sm ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.error} ${className}`}
    >
      {title && <p className="font-semibold">{title}</p>}
      <p className={title ? 'mt-0.5' : ''}>{message}</p>
    </div>
  );
}
