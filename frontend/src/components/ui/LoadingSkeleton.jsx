export function LoadingSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading content">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((card) => (
          <div
            key={card}
            className="h-28 animate-pulse rounded-2xl border border-border-subtle bg-surface p-5"
          >
            <div className="h-3 w-24 rounded bg-surface-muted" />
            <div className="mt-4 h-7 w-32 rounded bg-surface-muted" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}
