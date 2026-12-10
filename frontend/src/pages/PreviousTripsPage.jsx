import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, History, Search } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const CATEGORIES = ['All', 'Trips', 'Home', 'Friends', 'Events'];

export function PreviousTripsPage() {
  const { user } = useAuth();
  const currency = user?.defaultCurrency || 'USD';

  const [groups, setGroups] = useState([]);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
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
    (async () => {
      try {
        const res = await trackbuddyApi.getGroups('SETTLED');
        if (active) setGroups(res.groups || []);
      } catch (err) {
        if (active) setError(err.message || 'Could not load previous trips.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filtered = useMemo(() => {
    return groups.filter((g) => {
      const matchesCat = category === 'All' || g.category === category;
      const matchesQuery = g.name.toLowerCase().includes(query.trim().toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [groups, category, query]);

  if (loading) return <LoadingSkeleton rows={3} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Previous Trips & Settled Splits"
        subtitle="Completed groups automatically archived once every balance is settled. View who paid how much at any time."
        actions={
          <Link
            to="/groups"
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            Active Queue
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                category === cat
                  ? 'bg-charcoal text-white'
                  : 'border border-border-subtle bg-surface text-charcoal-muted hover:bg-surface-muted'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-soft"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search settled trips..."
            aria-label="Search settled trips"
            className="w-full rounded-xl border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-charcoal outline-none focus:border-brand"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        groups.length > 0 ? (
          <EmptyState
            icon={History}
            title="No matching settled trips"
            description="No archived trips match your current category or search filter."
            actionLabel="Clear Filters"
            onAction={() => {
              setCategory('All');
              setQuery('');
            }}
          />
        ) : (
          <EmptyState
            icon={History}
            title="No settled trips archived yet"
            description="When all bills in an active group are paid off, the group automatically moves here with full member payment records."
            actionLabel="View Active Groups"
            actionTo="/groups"
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filtered.map((group) => (
            <article
              key={group.id}
              className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-charcoal">{group.name}</h2>
                      <Badge variant="brand">{group.category}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-charcoal-muted">
                      {group.expenseCount} bills · Total{' '}
                      <strong className="money-figure text-charcoal">
                        {formatCents(group.totalSpendCents, currency)}
                      </strong>
                      {group.settledAt ? ` · Settled ${group.settledAt}` : ''}
                    </p>
                  </div>
                  <Badge variant="positive" className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Settled
                  </Badge>
                </div>

                {/* Member Contributions: Who Paid How Much */}
                <div className="mt-4 rounded-xl border border-border-subtle bg-canvas p-3.5">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal-soft">
                    Member Contributions (Who Paid How Much)
                  </p>
                  <ul className="divide-y divide-border-subtle">
                    {(group.memberSummaries || []).map((member) => (
                      <li
                        key={member.userId}
                        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0 text-xs"
                      >
                        <span className="font-semibold text-charcoal">
                          {member.userName}
                          {member.userId === user?.id ? ' (You)' : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-right">
                          <span className="text-charcoal-muted">
                            Paid{' '}
                            <strong className="money-figure text-charcoal">
                              {formatCents(member.totalPaidCents, currency)}
                            </strong>
                          </span>
                          <span className="text-charcoal-soft">
                            Share{' '}
                            <span className="money-figure text-charcoal-muted">
                              {formatCents(member.totalOwedCents, currency)}
                            </span>
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3.5">
                <span className="text-xs text-charcoal-muted">
                  Your share:{' '}
                  <strong className="money-figure text-charcoal">
                    {formatCents(group.yourShareCents || 0, currency)}
                  </strong>
                </span>
                <Link
                  to={`/groups/${group.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:text-brand-hover"
                >
                  Inspect full split details
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
