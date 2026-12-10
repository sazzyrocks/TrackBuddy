import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, PieChart, Trash2 } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function ExpenseDetailsPage() {
  const { expenseId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const currency = user?.defaultCurrency || 'USD';

  const confirmDialogRef = useRef(null);
  const confirmTitleId = useId();
  const pointerDownOutsideRef = useRef(false);

  const [expense, setExpense] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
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
        if (active) setError(err.message || 'Unable to load expense.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [expenseId, reloadKey]);

  const isOutsideDialog = (event, dialogEl) => {
    if (!dialogEl) return false;
    const rect = dialogEl.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await trackbuddyApi.deleteExpense(expenseId);
      confirmDialogRef.current?.close();
      navigate(expense?.groupId ? `/groups/${expense.groupId}` : '/');
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete expense.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (!expense) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Expense not found.'} onRetry={handleRetry} />
        <Link to="/" className="text-sm font-semibold text-brand">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={expense.title}
        subtitle={`${expense.groupName || 'Group'} · Recorded ${expense.date}`}
        actions={
          <>
            <Link
              to={`/groups/${expense.groupId}`}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Group
            </Link>
            <Link
              to={`/expenses/${expense.id}/split`}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <PieChart className="h-4 w-4" aria-hidden="true" />
              Split Breakdown
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      <div className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="brand">{expense.category}</Badge>
              <Badge variant="neutral">{expense.splitType} SPLIT</Badge>
            </div>
            <p className="mt-3 text-sm text-charcoal-muted">
              Paid in full by <strong className="text-charcoal">{expense.paidByName}</strong>
            </p>
            {expense.description && (
              <p className="mt-2 text-sm text-charcoal">{expense.description}</p>
            )}
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              Total Amount
            </p>
            <p className="money-figure mt-1 text-3xl font-bold text-charcoal">
              {formatCents(expense.amountCents, currency)}
            </p>
            <p
              className={`money-figure mt-1 text-sm font-semibold ${
                expense.yourDeltaCents >= 0 ? 'text-positive' : 'text-negative'
              }`}
            >
              {expense.yourDeltaCents >= 0
                ? `You lent ${formatCents(expense.yourDeltaCents, currency)}`
                : `You owe ${formatCents(Math.abs(expense.yourDeltaCents), currency)}`}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-charcoal">
              Participant Shares ({expense.splits?.length || 0} of {groupMembers.length || expense.splits?.length})
            </h2>
            <Link
              to={`/expenses/${expense.id}/split`}
              className="text-xs font-semibold text-brand hover:text-brand-hover"
            >
              Full math view →
            </Link>
          </div>

          <ul className="space-y-2">
            {(expense.splits || []).map((s) => (
              <li
                key={s.userId}
                className="flex items-center justify-between rounded-xl bg-canvas px-4 py-2.5 text-sm"
              >
                <span className="font-medium text-charcoal">
                  {s.userName} {s.userId === expense.paidById ? '(Paid)' : ''}
                </span>
                <span className="money-figure font-bold text-charcoal">
                  {formatCents(s.shareCents, currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-border-subtle pt-4">
          <Link
            to={`/expenses/${expense.id}/edit`}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Edit Expense
          </Link>
          <button
            type="button"
            onClick={() => {
              setDeleteError('');
              confirmDialogRef.current?.showModal();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-negative/25 bg-negative-soft px-4 py-2 text-sm font-semibold text-negative hover:bg-negative/15"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete Expense
          </button>
        </div>
      </div>

      {/* Native <dialog> delete confirmation */}
      <dialog
        ref={confirmDialogRef}
        closedby="any"
        aria-labelledby={confirmTitleId}
        onCancel={(e) => {
          if (deleting) e.preventDefault();
        }}
        onClose={() => setDeleteError('')}
        onPointerDown={(e) => {
          pointerDownOutsideRef.current = isOutsideDialog(e, confirmDialogRef.current);
        }}
        onPointerUp={(e) => {
          if (
            !deleting &&
            !('closedBy' in HTMLDialogElement.prototype) &&
            pointerDownOutsideRef.current &&
            isOutsideDialog(e, confirmDialogRef.current)
          ) {
            confirmDialogRef.current?.close();
          }
          pointerDownOutsideRef.current = false;
        }}
        className="m-auto w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-xl"
      >
        <h2 id={confirmTitleId} className="font-display text-lg font-bold text-charcoal">
          Delete this expense?
        </h2>
        <p className="mt-2 text-sm text-charcoal-muted">
          Removing <strong>{expense.title}</strong> will automatically recalculate all member
          balances in {expense.groupName}.
        </p>
        <div className="mt-3">
          <ErrorBanner message={deleteError} />
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            disabled={deleting}
            onClick={() => confirmDialogRef.current?.close()}
            className="rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="rounded-xl bg-negative px-4 py-2 text-sm font-semibold text-white hover:bg-negative/90 disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
