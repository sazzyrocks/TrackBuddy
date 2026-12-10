const VARIANT_CLASSES = {
  neutral: 'bg-surface-muted text-charcoal-muted border-border-subtle',
  brand: 'bg-brand-soft text-brand-hover border-brand-border',
  positive: 'bg-positive-soft text-positive border-positive/25',
  negative: 'bg-negative-soft text-negative border-negative/25',
};

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
