import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);
let nextToastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismissToast = useCallback((id) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((message, { type = 'success', duration = 4500 } = {}) => {
    if (!message) return;
    const id = ++nextToastId;
    setToasts((current) => [...current, { id, message, type }]);
    if (duration > 0) {
      timers.current.set(id, window.setTimeout(() => dismissToast(id), duration));
    }
    return id;
  }, [dismissToast]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3" aria-label="Notifications" aria-live="polite" aria-relevant="additions text">
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white p-4 text-sm shadow-xl ${
                isError ? 'border-red-200 text-red-900' : 'border-line text-forest'
              }`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold ${
                isError ? 'bg-red-50 text-red-700' : 'bg-lime text-forest'
              }`} aria-hidden="true">
                {isError ? '!' : '✓'}
              </span>
              <p className="flex-1 pt-1 leading-5">{toast.message}</p>
              <button
                type="button"
                className="rounded-full px-2 py-1 text-muted transition hover:bg-mint hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}
