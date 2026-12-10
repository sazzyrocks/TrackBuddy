import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Plus, Search, Users } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const CATEGORIES = ['All', 'Trips', 'Home', 'Friends', 'Events'];

export function GroupsPage() {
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
        const res = await trackbuddyApi.getGroups();
        if (active) setGroups(res.groups || []);
      } catch (err) {
        if (active) setError(err.message || 'Could not fetch groups.');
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
        title="Active Groups Queue"
        subtitle="Open groups awaiting expense tracking or settlement. Settled groups archive to Previous Trips automatically."
        actions={
          <>
            <Link
              to="/previous-trips"
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              Previous Trips
            </Link>
            <Link
              to="/groups/new"
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Group
            </Link>
          </>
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
            placeholder="Search groups..."
            aria-label="Search groups"
            className="w-full rounded-xl border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-charcoal outline-none focus:border-brand"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        groups.length > 0 ? (
          <EmptyState
            icon={Users}
            title="No matching groups"
            description="No active groups match your current category or search filter."
            actionLabel="Clear Filters"
            onAction={() => {
              setCategory('All');
              setQuery('');
            }}
          />
        ) : (
          <EmptyState
            icon={Users}
            title="No active groups yet"
            description="Create a new TrackBuddy group to start splitting shared expenses."
            actionLabel="Create Group"
            actionTo="/groups/new"
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((group) => {
            const netVariant =
              group.yourNetCents > 0 ? 'positive' : group.yourNetCents < 0 ? 'negative' : 'neutral';
            return (
              <Link
                key={group.id}
                to={`/groups/${group.id}`}
                className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs transition-all hover:border-brand-border hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-charcoal">{group.name}</h2>
                    <Badge variant="brand">{group.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-charcoal-muted">
                    {group.memberIds.length} members · {group.expenseCount} expenses · Updated{' '}
                    {group.updatedAt}
                  </p>
                </div>

                <div className="mt-5 flex items-end justify-between border-t border-border-subtle pt-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-soft">
                      Total Spend
                    </p>
                    <p className="money-figure mt-0.5 text-base font-bold text-charcoal">
                      {formatCents(group.totalSpendCents, currency)}
                    </p>
                  </div>
                  <Badge variant={netVariant} className="money-figure">
                    {group.yourNetCents === 0
                      ? 'Settled'
                      : group.yourNetCents > 0
                        ? `Owed ${formatCents(group.yourNetCents, currency)}`
                        : `You owe ${formatCents(Math.abs(group.yourNetCents), currency)}`}
                  </Badge>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
