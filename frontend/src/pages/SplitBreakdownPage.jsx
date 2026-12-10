import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, UserX } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function SplitBreakdownPage() {
  const { expenseId } = useParams();
  const { user } = useAuth();
  const currency = user?.defaultCurrency || 'USD';

  const [expense, setExpense] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;
    trackbuddyApi
      .getExpense(expenseId)
      .then((res) => {
        if (!active) return;
        setExpense(res.expense);
        setGroupMembers(res.groupMembers || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load split breakdown.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [expenseId, reloadKey]);

  if (loading) return <LoadingSkeleton rows={3} />;
  if (!expense) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Expense not found.'} onRetry={handleRetry} />
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const includedIds = new Set((expense.splits || []).map((s) => s.userId));
  const excludedMembers = groupMembers.filter((m) => !includedIds.has(m.id));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Split Breakdown"
        subtitle={`Transparent per-member math for "${expense.title}"`}
        actions={
          <Link
            to={`/expenses/${expense.id}`}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Expense Details
          </Link>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      <div className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              Payer Credit
            </p>
            <p className="mt-1 text-base font-bold text-charcoal">
              {expense.paidByName} paid {formatCents(expense.amountCents, currency)}
            </p>
          </div>
          <Badge variant="brand">{expense.splitType} METHOD</Badge>
        </div>

        <div className="mt-5 space-y-3">
          {(expense.splits || []).map((split) => {
            const pct =
              expense.amountCents > 0
                ? ((split.shareCents / expense.amountCents) * 100).toFixed(1)
                : '0.0';
            const isPayer = split.userId === expense.paidById;
            const netEffect = (isPayer ? expense.amountCents : 0) - split.shareCents;

            return (
              <div key={split.userId} className="rounded-xl border border-border-subtle bg-canvas p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-positive" aria-hidden="true" />
                    <span className="text-sm font-semibold text-charcoal">{split.userName}</span>
                    {isPayer && <Badge variant="positive">Paid Bill</Badge>}
                  </div>
                  <div className="text-right">
                    <span className="money-figure text-sm font-bold text-charcoal">
                      {formatCents(split.shareCents, currency)}
                    </span>
                    <span className="ml-2 text-xs text-charcoal-soft">({pct}%)</span>
                  </div>
                </div>

                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${Math.min(100, Number(pct))}%` }}
                  />
                </div>

                <p className="mt-2 text-xs text-charcoal-muted">
                  {netEffect >= 0
                    ? `Net receivable from this expense: +${formatCents(netEffect, currency)}`
                    : `Owes ${expense.paidByName}: ${formatCents(Math.abs(netEffect), currency)}`}
                </p>
              </div>
            );
          })}
        </div>

        {excludedMembers.length > 0 && (
          <div className="mt-6 rounded-xl border border-dashed border-border-subtle bg-surface-muted/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              <UserX className="h-4 w-4" aria-hidden="true" />
              Excluded From This Expense ({excludedMembers.length})
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {excludedMembers.map((m) => (
                <Badge key={m.id} variant="neutral">
                  {m.name} ({formatCents(0, currency)})
                </Badge>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
