import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { Toast, ToastVariant } from '@/types';
import { useUIStore } from '@/store/uiStore';
import { cn } from '@/utils/cn';

const ICONS: Record<ToastVariant, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
};

const ACCENTS: Record<ToastVariant, string> = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-danger',
};

function ToastCard({ toast }: { toast: Toast }) {
  const dismiss = useUIStore((state) => state.dismissToast);
  const Icon = ICONS[toast.variant];

  useEffect(() => {
    if (toast.duration <= 0) return;
    const timer = window.setTimeout(() => dismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.duration, dismiss]);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'pointer-events-auto flex w-80 items-start gap-2.5 rounded-md border border-line',
        'bg-surface-2/95 p-3 shadow-xl shadow-black/40 backdrop-blur',
      )}
    >
      <Icon className={cn('mt-px size-4 shrink-0', ACCENTS[toast.variant])} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-fg">{toast.title}</p>
        {toast.description && (
          <p className="mt-0.5 text-[11px] leading-snug break-words text-faint">
            {toast.description}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss notification"
        className="-mt-0.5 -mr-0.5 rounded-xs p-1 text-faint transition-colors hover:text-fg"
      >
        <X className="size-3.5" />
      </button>
    </motion.li>
  );
}

/** Global notification host — mounted once by the app shell. */
export function Toaster() {
  const toasts = useUIStore((state) => state.toasts);

  return (
    <ul
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-4 z-200 flex flex-col items-end gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} />
        ))}
      </AnimatePresence>
    </ul>
  );
}
