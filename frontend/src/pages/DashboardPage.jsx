import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Plus,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentMonthLabel] = useState(() =>
    new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await trackbuddyApi.getDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    trackbuddyApi
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSkeleton rows={4} />;

  const headerActions = (
    <>
      <Link
        to="/groups/new"
        className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal transition-colors hover:bg-surface-muted"
      >
        <Users className="h-4 w-4" aria-hidden="true" />
        New Group
      </Link>
      <Link
        to="/expenses/new"
        className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add Expense
      </Link>
    </>
  );

  if (error && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Welcome back, ${user?.name?.split(' ')[0] || 'Friend'}`}
          subtitle="Here is your live group balance and monthly spending overview."
          actions={headerActions}
        />
        <ErrorBanner message={error} onRetry={loadDashboard} />
      </div>
    );
  }

  const currency = user?.defaultCurrency || 'USD';
  const summary = data?.summary || {
    totalExpensesCents: 0,
    youOweCents: 0,
    owedToYouCents: 0,
    netBalanceCents: 0,
    monthlyBudgetCents: user?.monthlyBudgetCents || 0,
    currentMonthShareCents: 0,
  };
  const groups = data?.groups || [];
  const recentExpenses = data?.recentExpenses || [];
  const monthlySpending = data?.monthlySpending || [];
  const simplifiedBalances = data?.simplifiedBalances || [];

  const monthlyBudgetCents = summary.monthlyBudgetCents ?? user?.monthlyBudgetCents ?? 0;
  const currentMonthShareCents = summary.currentMonthShareCents ?? 0;
  const budgetUsedPct =
    monthlyBudgetCents > 0 ? Math.round((currentMonthShareCents / monthlyBudgetCents) * 100) : 0;
  const budgetBarPct = Math.min(100, Math.max(0, budgetUsedPct));
  const remainingBudgetCents = monthlyBudgetCents - currentMonthShareCents;
  const overBudget = monthlyBudgetCents > 0 && currentMonthShareCents > monthlyBudgetCents;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name?.split(' ')[0] || 'Friend'}`}
        subtitle="Here is your live group balance and monthly spending overview."
        actions={headerActions}
      />

      <ErrorBanner message={error} onRetry={loadDashboard} />

      {/* Financial summary cards */}
      <section aria-label="Financial summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Group Spend"
          value={formatCents(summary.totalExpensesCents, currency)}
          subtitle={`Across ${groups.length} active groups`}
          tone="accent"
          icon={Wallet}
        />
        <StatCard
          label="Owed To You"
          value={formatCents(summary.owedToYouCents, currency)}
          subtitle="Receivable from group members"
          tone="positive"
          icon={ArrowDownLeft}
        />
        <StatCard
          label="You Owe"
          value={formatCents(summary.youOweCents, currency)}
          subtitle="Pending outgoing settlements"
          tone="negative"
          icon={ArrowUpRight}
        />
        <StatCard
          label="Net Position"
          value={formatCents(summary.netBalanceCents, currency, { showSign: true })}
          subtitle={summary.netBalanceCents >= 0 ? 'Overall net positive' : 'Overall net payable'}
          tone={summary.netBalanceCents >= 0 ? 'positive' : 'negative'}
        />
      </section>

      {/* Personal Monthly Budget Pacing */}
      <section
        aria-label="Monthly budget pacing"
        className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-charcoal">
              Monthly Budget Pacing · {currentMonthLabel}
            </h2>
            <p className="text-xs text-charcoal-muted">
              Tracks your personal share of expenses recorded this month across all groups
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
          >
            {monthlyBudgetCents > 0 ? 'Edit budget' : 'Set monthly budget'}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {monthlyBudgetCents > 0 ? (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm text-charcoal">
                <span className="money-figure font-bold">
                  {formatCents(currentMonthShareCents, currency)}
                </span>{' '}
                <span className="text-charcoal-muted">
                  spent of{' '}
                  <span className="money-figure font-semibold text-charcoal">
                    {formatCents(monthlyBudgetCents, currency)}
                  </span>
                </span>
              </p>
              <span
                className={`money-figure text-xs font-semibold ${
                  overBudget ? 'text-negative' : 'text-positive'
                }`}
              >
                {overBudget
                  ? `Over by ${formatCents(Math.abs(remainingBudgetCents), currency)} (${budgetUsedPct}%)`
                  : `${formatCents(remainingBudgetCents, currency)} remaining (${budgetUsedPct}% used)`}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Monthly budget usage"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={budgetBarPct}
              className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  overBudget ? 'bg-negative' : 'bg-brand'
                }`}
                style={{ width: `${budgetBarPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-xs text-charcoal-muted">
            <span>
              Your personal share this month is{' '}
              <strong className="money-figure text-charcoal">
                {formatCents(currentMonthShareCents, currency)}
              </strong>
              . Add a monthly target in Profile &amp; Settings to track pacing.
            </span>
          </div>
        )}
      </section>

      {/* Main grid: Monthly Chart + Outstanding Balances */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-charcoal">Monthly Spending</h2>
              <p className="text-xs text-charcoal-muted">
                Group total vs. your personal share ({currency})
              </p>
            </div>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
            >
              Full analytics
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {monthlySpending.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No monthly spending yet"
              description="Record an expense to chart group spending and your monthly share."
              actionLabel="Add Expense"
              actionTo="/expenses/new"
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySpending} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D2C5" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#475750', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#475750', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#E7E3D8' }}
                    formatter={(value) => formatCents(Math.round(Number(value) * 100), currency)}
                    contentStyle={{
                      backgroundColor: '#FCFBF8',
                      color: '#13211C',
                      borderRadius: '12px',
                      border: '1px solid #D8D2C5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="total" name={`Group Total (${currency})`} fill="#9DCAB8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="yourShare" name={`Your Share (${currency})`} fill="#0E6E52" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-charcoal">Outstanding Balances</h2>
              <p className="text-xs text-charcoal-muted">
                Minimum transfers needed to settle all debts
              </p>
            </div>
            <Link
              to="/balances"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {simplifiedBalances.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="All settled up"
              description="Nobody owes anything right now. Add an expense to start splitting."
            />
          ) : (
            <ul className="space-y-3">
              {simplifiedBalances.map((item) => {
                const youReceive = item.toId === user?.id;
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-border-subtle bg-canvas p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-charcoal">
                          {item.fromName} <span className="text-charcoal-soft">→</span> {item.toName}
                        </p>
                        <p className="mt-0.5 text-xs text-charcoal-muted">{item.reason}</p>
                      </div>
                      <span
                        className={`money-figure shrink-0 text-sm font-bold ${youReceive ? 'text-positive' : 'text-negative'
                          }`}
                      >
                        {formatCents(item.amountCents, currency)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <Badge variant="neutral">{item.groupName}</Badge>
                      <Link
                        to="/settlements"
                        className="text-xs font-semibold text-brand hover:text-brand-hover"
                      >
                        Record settlement
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom grid: Your Groups + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-charcoal">Your Groups</h2>
            <Link
              to="/groups"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
            >
              Manage groups
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {groups.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No groups yet"
              description="Create a group for your trip, apartment, or dinner crew."
              actionLabel="Create Group"
              actionTo="/groups/new"
            />
          ) : (
            <ul className="space-y-2.5">
              {groups.map((group) => {
                const netVariant =
                  group.yourNetCents > 0
                    ? 'positive'
                    : group.yourNetCents < 0
                      ? 'negative'
                      : 'neutral';
                const netLabel =
                  group.yourNetCents === 0
                    ? 'Settled'
                    : group.yourNetCents > 0
                      ? `Owed ${formatCents(group.yourNetCents, currency)}`
                      : `You owe ${formatCents(Math.abs(group.yourNetCents), currency)}`;

                return (
                  <li key={group.id}>
                    <Link
                      to={`/groups/${group.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-canvas px-4 py-3 transition-colors hover:border-brand-border hover:bg-brand-soft/30"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-charcoal">
                            {group.name}
                          </span>
                          <Badge variant="brand">{group.category}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-charcoal-muted">
                          {group.memberIds.length} members · Total {formatCents(group.totalSpendCents, currency)}
                        </p>
                      </div>
                      <Badge variant={netVariant} className="money-figure shrink-0">
                        {netLabel}
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-charcoal">Recent Activity</h2>
              <p className="text-xs text-charcoal-muted">
                Latest shared bills with transparent split impact
              </p>
            </div>
            {groups.length > 0 && (
              <Link
                to={groups.length === 1 ? `/groups/${groups[0].id}/expenses` : '/groups'}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
              >
                {groups.length === 1 ? 'Expense history' : 'Browse groups'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentExpenses.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="No expenses yet"
              description="Record your first shared bill to see who lent or owes."
              actionLabel="Add Expense"
              actionTo="/expenses/new"
            />
          ) : (
            <ul className="divide-y divide-border-subtle">
              {recentExpenses.map((exp) => (
                <li key={exp.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/expenses/${exp.id}`}
                    className="flex items-center justify-between gap-4 rounded-xl px-2 py-1.5 transition-colors hover:bg-canvas"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-charcoal">
                          {exp.title}
                        </span>
                        <Badge variant="neutral">{exp.splitType}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-charcoal-muted">
                        Paid by <strong className="text-charcoal">{exp.paidByName}</strong> ·{' '}
                        {exp.groupName} · {exp.date}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="money-figure text-sm font-bold text-charcoal">
                        {formatCents(exp.amountCents, currency)}
                      </p>
                      <p
                        className={`money-figure text-xs font-semibold ${exp.yourDeltaCents >= 0 ? 'text-positive' : 'text-negative'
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
          )}
        </section>
      </div>
    </div>
  );
}
