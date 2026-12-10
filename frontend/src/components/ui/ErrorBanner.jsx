import { AlertCircle } from 'lucide-react';

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm text-negative"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 cursor-pointer rounded-lg border border-negative/25 bg-surface px-3 py-1 text-xs font-semibold text-negative hover:bg-negative-soft"
        >
          Retry
        </button>
      )}
    </div>
  );
}
