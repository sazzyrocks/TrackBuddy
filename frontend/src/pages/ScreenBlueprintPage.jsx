import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Code2, Layers } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';

/**
 * Architectural placeholder for screens you will build incrementally.
 * Shows the route params, expected C++ REST endpoint, and reusable components to compose.
 */
export function ScreenBlueprintPage({
  screenNumber,
  title,
  subtitle,
  endpoint,
  components = [],
  nextActions = [],
}) {
  const params = useParams();

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </Link>
        }
      />

      <div className="rounded-2xl border border-brand-border bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">Screen #{screenNumber}</Badge>
          <Badge variant="neutral">Ready to Implement</Badge>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-canvas p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              <Code2 className="h-4 w-4 text-brand" aria-hidden="true" />
              C++ Backend Contract
            </div>
            <p className="money-figure mt-2 text-sm font-semibold text-charcoal">{endpoint}</p>
            {Object.keys(params).length > 0 && (
              <p className="mt-1 text-xs text-charcoal-muted">
                Route params: <code>{JSON.stringify(params)}</code>
              </p>
            )}
          </div>

          <div className="rounded-xl bg-canvas p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              <Layers className="h-4 w-4 text-brand" aria-hidden="true" />
              Reusable Building Blocks
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {components.map((item) => (
                <Badge key={item} variant="neutral">
                  {item}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        {nextActions.length > 0 && (
          <div className="mt-5 border-t border-border-subtle pt-4">
            <h2 className="font-display text-sm font-bold text-charcoal">Implementation Checklist</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-charcoal-muted">
              {nextActions.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
