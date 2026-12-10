import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Plus, ReceiptText, Search } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function GroupExpensesPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const currency = user?.defaultCurrency || 'USD';

  const [groupName, setGroupName] = useState('Group');
  const [expenses, setExpenses] = useState([]);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [payerFilter, setPayerFilter] = useState('All');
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
      .getGroupExpenses(groupId)
      .then((res) => {
        if (!active) return;
        setGroupName(res.groupName || 'Group');
        setExpenses(res.expenses || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load expense history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId, reloadKey]);

  const categories = useMemo(
    () => ['All', ...new Set(expenses.map((e) => e.category).filter(Boolean))],
    [expenses]
  );

  const payers = useMemo(
    () => ['All', ...new Set(expenses.map((e) => e.paidByName).filter(Boolean))],
    [expenses]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenses.filter((e) => {
      const matchQuery =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q);
      const matchCat = categoryFilter === 'All' || e.category === categoryFilter;
      const matchPayer = payerFilter === 'All' || e.paidByName === payerFilter;
      return matchQuery && matchCat && matchPayer;
    });
  }, [expenses, query, categoryFilter, payerFilter]);

  if (loading) return <LoadingSkeleton rows={5} />;

  const handleExportCsv = () => {
    const csvCell = (val) => `"${String(val ?? '').replaceAll('"', '""')}"`;
    const rows = [
      ['Date', 'Title', 'Category', 'Paid By', 'Split Type', 'Total Amount', 'Your Impact'],
      ...filtered.map((exp) => [
        exp.date,
        exp.title,
        exp.category,
        exp.paidByName,
        exp.splitType,
        (exp.amountCents / 100).toFixed(2),
        (exp.yourDeltaCents / 100).toFixed(2),
      ]),
    ];
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-expenses.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${groupName} — Expense History`}
        subtitle={`${expenses.length} recorded shared expenses`}
        actions={
          <>
            <Link
              to={`/groups/${groupId}`}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Group
            </Link>
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </button>
            )}
            <Link
              to={`/expenses/new?groupId=${groupId}`}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Expense
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      <search className="grid grid-cols-1 gap-3 rounded-2xl border border-border-subtle bg-surface p-4 sm:grid-cols-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-soft"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title or description..."
            aria-label="Search expenses"
            className="w-full rounded-xl border border-border-subtle bg-canvas py-2 pl-9 pr-3 text-sm text-charcoal outline-none focus:border-brand"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              Category: {cat}
            </option>
          ))}
        </select>

        <select
          value={payerFilter}
          onChange={(e) => setPayerFilter(e.target.value)}
          aria-label="Filter by payer"
          className="rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
        >
          {payers.map((payer) => (
            <option key={payer} value={payer}>
              Paid by: {payer}
            </option>
          ))}
        </select>
      </search>

      {filtered.length === 0 ? (
        expenses.length > 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="No matching expenses"
            description="No expenses match your search query or filters."
            actionLabel="Clear Filters"
            onAction={() => {
              setQuery('');
              setCategoryFilter('All');
              setPayerFilter('All');
            }}
          />
        ) : (
          <EmptyState
            icon={ReceiptText}
            title="No expenses found"
            description="Record your first shared expense for this group."
            actionLabel="Add Expense"
            actionTo={`/expenses/new?groupId=${groupId}`}
          />
        )
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs">
          <ul className="divide-y divide-border-subtle">
            {filtered.map((exp) => (
              <li key={exp.id}>
                <Link
                  to={`/expenses/${exp.id}`}
                  className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-canvas sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-charcoal">{exp.title}</span>
                      <Badge variant="brand">{exp.category}</Badge>
                      <Badge variant="neutral">{exp.splitType}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-charcoal-muted">
                      Paid by <strong className="text-charcoal">{exp.paidByName}</strong> ·{' '}
                      {exp.splits?.length || 0} participants · {exp.date}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="money-figure text-base font-bold text-charcoal">
                      {formatCents(exp.amountCents, currency)}
                    </p>
                    <p
                      className={`money-figure text-xs font-semibold ${
                        exp.yourDeltaCents >= 0 ? 'text-positive' : 'text-negative'
                      }`}
                    >
                      {exp.yourDeltaCents >= 0
                        ? `You lent ${formatCents(exp.yourDeltaCents, currency)}`
                        : `You owe ${formatCents(Math.abs(exp.yourDeltaCents), currency)}`}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
