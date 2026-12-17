import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  info: 'border-indigo-200 bg-indigo-50 text-indigo-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounterRef = useRef(0);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message, variant = 'info', durationMs = 4500) => {
      if (!message) return;
      idCounterRef.current += 1;
      const id = idCounterRef.current;

      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);

      if (durationMs > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, durationMs);
      }
    },
    [dismissToast]
  );

  const toast = useMemo(
    () => ({
      success: (message, durationMs) => showToast(message, 'success', durationMs),
      error: (message, durationMs) => showToast(message, 'error', durationMs ?? 6000),
      info: (message, durationMs) => showToast(message, 'info', durationMs),
      warning: (message, durationMs) => showToast(message, 'warning', durationMs),
      dismiss: dismissToast,
    }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-md ${
              TOAST_STYLES[item.variant] || TOAST_STYLES.info
            }`}
          >
            <p className="font-medium">{item.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="rounded px-1 text-xs font-semibold opacity-70 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider.');
  }
  return context;
}
