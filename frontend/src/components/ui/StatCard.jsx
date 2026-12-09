export function StatCard({ label, value, subtitle, tone = 'neutral', icon: Icon }) {
  const toneStyles = {
    neutral: {
      card: 'bg-surface border-border-subtle',
      iconWrap: 'bg-surface-muted text-charcoal',
      value: 'text-charcoal',
    },
    accent: {
      card: 'bg-brand-soft/60 border-brand-border',
      iconWrap: 'bg-brand text-white',
      value: 'text-charcoal',
    },
    positive: {
      card: 'bg-surface border-border-subtle',
      iconWrap: 'bg-positive-soft text-positive',
      value: 'text-positive',
    },
    negative: {
      card: 'bg-surface border-border-subtle',
      iconWrap: 'bg-negative-soft text-negative',
      value: 'text-negative',
    },
  };

  const style = toneStyles[tone] || toneStyles.neutral;

  return (
    <article className={`rounded-2xl border p-5 shadow-xs transition-shadow hover:shadow-sm ${style.card}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-soft">{label}</p>
          <p className={`money-figure mt-2 text-2xl font-bold tracking-tight ${style.value}`}>
            {value}
          </p>
          {subtitle && <p className="mt-1.5 text-xs text-charcoal-muted">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.iconWrap}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </article>
  );
}
