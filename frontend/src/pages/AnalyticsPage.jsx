import { useEffect, useState } from 'react';
import { BarChart3, PieChart as PieIcon, Users, Wallet } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const CATEGORY_COLORS = ['#0E6E52', '#13211C', '#2E5D4F', '#475750', '#638C7E', '#8FA89C'];

const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: '#FCFBF8',
  color: '#13211C',
  borderRadius: '12px',
  border: '1px solid #D8D2C5',
  fontSize: '12px',
};

const RANGE_OPTIONS = [
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: '1y', label: '1Y' },
  { id: 'all', label: 'All' },
];

export function AnalyticsPage() {
  const { user } = useAuth();
  const currency = user?.defaultCurrency || 'USD';

  const [groupId, setGroupId] = useState('all');
  const [range, setRange] = useState('all');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const handleGroupChange = (nextGroupId) => {
    setGroupId(nextGroupId);
    setReport(null);
    setLoading(true);
    setError('');
  };

  const handleRangeChange = (nextRange) => {
    setRange(nextRange);
    setReport(null);
    setLoading(true);
    setError('');
  };

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;
    trackbuddyApi
      .getAnalytics({ groupId, range })
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId, range, reloadKey]);

  if (loading) return <LoadingSkeleton rows={4} />;

  const groups = report?.groups || [];
  const monthly = report?.monthly || [];
  const byCategory = report?.byCategory || [];
  const byMember = report?.byMember || [];
  const byGroup = report?.byGroup || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics Dashboard"
        subtitle="Monthly expenditure, category split, member contributions, and group trends."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter analytics by group"
              value={groupId}
              onChange={(e) => handleGroupChange(e.target.value)}
              className="rounded-xl border border-border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-charcoal outline-none focus:border-brand"
            >
              <option value="all">All Groups</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-xl bg-surface-muted p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={range === opt.id}
                  onClick={() => handleRangeChange(opt.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    range === opt.id
                      ? 'bg-surface text-charcoal shadow-xs'
                      : 'text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Tracked Spend"
          value={formatCents(report?.grandTotalCents || 0, currency)}
          subtitle="Across all your groups"
          tone="accent"
          icon={Wallet}
        />
        <StatCard
          label="Your Cumulative Share"
          value={formatCents(report?.viewerTotalShareCents || 0, currency)}
          subtitle="Your personal portion of shared bills"
          icon={Users}
        />
        <StatCard
          label="Active Categories"
          value={String(byCategory.length)}
          subtitle="Expense categories tracked"
          icon={PieIcon}
        />
      </div>

      {monthly.length === 0 && byCategory.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data yet"
          description="Record expenses in your groups to unlock spending trends and category breakdowns."
          actionLabel="Add Expense"
          actionTo="/expenses/new"
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Monthly Spending */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-charcoal">Monthly Expenses</h2>
            <p className="mb-4 text-xs text-charcoal-muted">Group total vs. your personal share</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D2C5" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#475750', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#475750', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#E7E3D8' }}
                    contentStyle={TOOLTIP_CONTENT_STYLE}
                  />
                  <Bar dataKey="total" name="Total" fill="#9DCAB8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="yourShare" name="Your Share" fill="#0E6E52" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Category-wise Expenditure */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-charcoal">
              Category Expenditure
            </h2>
            <p className="mb-3 text-xs text-charcoal-muted">Where shared money goes</p>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byCategory}
                    dataKey="total"
                    nameKey="category"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={3}
                  >
                    {byCategory.map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 space-y-1.5">
              {byCategory.map((cat, idx) => (
                <li key={cat.category} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-charcoal">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                    />
                    {cat.category} ({cat.count})
                  </span>
                  <span className="money-figure font-semibold text-charcoal">
                    {formatCents(cat.totalCents, currency)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Individual Member Breakdown */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-6">
            <h2 className="font-display text-lg font-bold text-charcoal">
              Individual Spending Breakdown
            </h2>
            <p className="mb-4 text-xs text-charcoal-muted">Paid upfront vs. fair share</p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMember} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D2C5" vertical={false} />
                  <XAxis dataKey="userName" tick={{ fill: '#475750', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#475750', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#E7E3D8' }}
                    contentStyle={TOOLTIP_CONTENT_STYLE}
                  />
                  <Bar dataKey="paid" name="Paid" fill="#0E6E52" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="fairShare" name="Fair Share" fill="#13211C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Group Spending Comparison */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-6">
            <h2 className="font-display text-lg font-bold text-charcoal">Group Spending Trends</h2>
            <p className="mb-4 text-xs text-charcoal-muted">Total spend per group</p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byGroup} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D2C5" vertical={false} />
                  <XAxis dataKey="groupName" tick={{ fill: '#475750', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#475750', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#E7E3D8' }}
                    contentStyle={TOOLTIP_CONTENT_STYLE}
                  />
                  <Bar dataKey="total" name="Group Spend" fill="#0E6E52" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
        </>
      )}
    </div>
  );
}
