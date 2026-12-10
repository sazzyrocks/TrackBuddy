import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function BalancesPage() {
  const { user } = useAuth();
  const currency = user?.defaultCurrency || 'USD';

  const [data, setData] = useState(null);
  const [viewMode, setViewMode] = useState('simplified'); // 'simplified' | 'members'
  const [settlingKey, setSettlingKey] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const refreshBalances = useCallback(async () => {
    const res = await trackbuddyApi.getBalances();
    setData(res);
  }, []);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;
    trackbuddyApi
      .getBalances()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load balances.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleQuickSettle = async (transfer, index) => {
    const key = `${transfer.groupId}-${index}`;
    setSettlingKey(key);
    setError('');
    setNotice('');
    try {
      const res = await trackbuddyApi.recordSettlement(transfer.groupId, {
        fromUserId: transfer.fromUserId,
        toUserId: transfer.toUserId,
        amountCents: transfer.amountCents,
        status: 'SETTLED',
        note: 'Settled via simplified balance plan',
      });
      if (res?.groupArchived) {
        setNotice(
          `${transfer.groupName} is completely settled and has been moved to Previous Trips.`,
        );
      }
      await refreshBalances();
    } catch (err) {
      setError(err.message || 'Could not record settlement.');
    } finally {
      setSettlingKey('');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const summary = data?.summary || { owedToYouCents: 0, youOweCents: 0, netBalanceCents: 0 };
  const transfers = data?.simplifiedTransfers || [];
  const groupBalances = data?.groupBalances || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Balances & Who Owes Whom"
        subtitle="Automatic net calculation and minimum-transaction settlement recommendations."
        actions={
          <div className="inline-flex rounded-xl bg-surface-muted p-1">
            <button
              type="button"
              aria-pressed={viewMode === 'simplified'}
              onClick={() => setViewMode('simplified')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'simplified'
                  ? 'bg-surface text-charcoal shadow-xs'
                  : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              Simplified Transfers
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'members'}
              onClick={() => setViewMode('members')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'members'
                  ? 'bg-surface text-charcoal shadow-xs'
                  : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              Member Breakdown
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-positive/25 bg-positive-soft px-4 py-3 text-sm text-positive"
        >
          <span className="font-medium">{notice}</span>
          <Link to="/previous-trips" className="text-xs font-semibold underline">
            View Previous Trips →
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Owed To You"
          value={formatCents(summary.owedToYouCents, currency)}
          subtitle="Receivable across groups"
          tone="positive"
          icon={ArrowDownLeft}
        />
        <StatCard
          label="You Owe"
          value={formatCents(summary.youOweCents, currency)}
          subtitle="Payable across groups"
          tone="negative"
          icon={ArrowUpRight}
        />
        <StatCard
          label="Net Position"
          value={formatCents(summary.netBalanceCents, currency, { showSign: true })}
          subtitle="Overall balance"
          tone={summary.netBalanceCents >= 0 ? 'positive' : 'negative'}
          icon={ArrowLeftRight}
        />
      </div>

      {viewMode === 'simplified' ? (
        <section className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-charcoal">
                Minimum Transfers to Settle All Groups
              </h2>
              <p className="text-xs text-charcoal-muted">
                {summary.rawPairwiseCount > transfers.length
                  ? `Simplified ${summary.rawPairwiseCount} direct pairwise debts into ${transfers.length} transfer${transfers.length === 1 ? '' : 's'}.`
                  : 'Automatically simplified to eliminate redundant back-and-forth payments.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {summary.rawPairwiseCount > 0 && (
                <Badge variant="positive">
                  {summary.rawPairwiseCount} → {transfers.length} transfers
                </Badge>
              )}
              <Link to="/settlements" className="text-xs font-semibold text-brand hover:text-brand-hover">
                Settlement history →
              </Link>
            </div>
          </div>

          {transfers.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="All balances are settled"
              description="Zero transfers needed right now across any of your groups."
            />
          ) : (
            <ul className="space-y-3">
              {transfers.map((t, idx) => {
                const key = `${t.groupId}-${idx}`;
                const youPay = t.fromUserId === user?.id;
                const youReceive = t.toUserId === user?.id;
                return (
                  <li
                    key={key}
                    className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-charcoal">
                          {t.fromName} → {t.toName}
                        </span>
                        <Badge variant="brand">{t.groupName}</Badge>
                        {youPay && <Badge variant="negative">You pay</Badge>}
                        {youReceive && <Badge variant="positive">You receive</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-charcoal-muted">
                        Direct simplified settlement transfer
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`money-figure text-base font-bold ${
                          youReceive ? 'text-positive' : youPay ? 'text-negative' : 'text-charcoal'
                        }`}
                      >
                        {formatCents(t.amountCents, currency)}
                      </span>
                      <button
                        type="button"
                        disabled={settlingKey === key}
                        onClick={() => handleQuickSettle(t, idx)}
                        className="rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                      >
                        {settlingKey === key ? 'Settling...' : 'Mark Settled'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <div className="space-y-4">
          {groupBalances.length === 0 ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="No group balances yet"
              description="Create a group and add expenses to view member-by-member totals."
              actionLabel="Create Group"
              actionTo="/groups/new"
            />
          ) : (
            groupBalances.map((gb) => (
              <section
                key={gb.groupId}
                className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs"
              >
                <div className="mb-3 flex items-center justify-between">
                  <Link
                    to={`/groups/${gb.groupId}`}
                    className="font-display text-base font-bold text-charcoal hover:text-brand"
                  >
                    {gb.groupName}
                  </Link>
                  <Badge variant="brand">{gb.category}</Badge>
                </div>

                <ul className="divide-y divide-border-subtle">
                  {gb.memberBalances.map((mb) => (
                    <li
                      key={mb.userId}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-charcoal">
                          {mb.userName} {mb.userId === user?.id ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-charcoal-muted">
                          Paid {formatCents(mb.totalPaidCents, currency)} · Fair share{' '}
                          {formatCents(mb.totalOwedCents, currency)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          mb.netCents > 0 ? 'positive' : mb.netCents < 0 ? 'negative' : 'neutral'
                        }
                        className="money-figure"
                      >
                        {formatCents(mb.netCents, currency, { showSign: true })}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
