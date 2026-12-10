import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  ReceiptText,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents, toCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function GroupDetailsPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberBusy, setMemberBusy] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  const loadGroup = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await trackbuddyApi.getGroupDetails(groupId);
      setDetails(res);
    } catch (err) {
      setError(err.message || 'Could not load group details.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!memberEmail.trim()) return;
    setMemberBusy(true);
    setError('');
    try {
      await trackbuddyApi.addGroupMember(groupId, { email: memberEmail.trim() });
      setMemberEmail('');
      await loadGroup();
    } catch (err) {
      setError(err.message || 'Could not add member.');
    } finally {
      setMemberBusy(false);
    }
  };

  const handleRemoveMember = async (targetUserId) => {
    setError('');
    try {
      await trackbuddyApi.removeGroupMember(groupId, targetUserId);
      await loadGroup();
    } catch (err) {
      setError(err.message || 'Could not remove member.');
    }
  };

  const handleDeleteGroup = async () => {
    try {
      await trackbuddyApi.deleteGroup(groupId);
      navigate('/groups');
    } catch (err) {
      setError(err.message || 'Could not delete group.');
    }
  };

  const handleSaveGroupBudget = async (event) => {
    event.preventDefault();
    setSavingBudget(true);
    setError('');
    try {
      const nextBudget = budgetDraft.trim() ? toCents(budgetDraft) : 0;
      await trackbuddyApi.updateGroupBudget(groupId, nextBudget);
      setEditingBudget(false);
      await loadGroup();
    } catch (err) {
      setError(err.message || 'Could not update group budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const group = details?.group;
  if (!group) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Group not found.'} />
        <Link to="/groups" className="text-sm font-semibold text-brand">
          ← Return to Groups
        </Link>
      </div>
    );
  }

  const currency = user?.defaultCurrency || 'USD';
  const members = details.members || [];
  const memberBalances = details.memberBalances || [];
  const simplifiedTransfers = details.simplifiedTransfers || [];
  const expenses = details.expenses || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={group.name}
        subtitle={`${group.category} group · ${members.length} members`}
        actions={
          <>
            <Link
              to="/groups"
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All Groups
            </Link>
            <Link
              to={`/expenses/new?groupId=${group.id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Expense
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={loadGroup} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Group Spend"
          value={formatCents(group.totalSpendCents, currency)}
          subtitle={`${group.expenseCount} recorded expenses`}
          tone="accent"
          icon={Wallet}
        />
        <StatCard
          label="Your Net Position"
          value={formatCents(group.yourNetCents, currency, { showSign: true })}
          subtitle={group.yourNetCents >= 0 ? 'Net receivable in this group' : 'Net amount you owe'}
          tone={group.yourNetCents >= 0 ? 'positive' : 'negative'}
        />
        <StatCard
          label="Members"
          value={String(members.length)}
          subtitle="Active participants"
          icon={Users}
        />
      </div>

      {/* Group Budget Pacing */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-charcoal">
              {group.budgetCents > 0 ? 'Group Budget' : 'Set a Group Budget'}
            </h2>
            {group.budgetCents > 0 ? (
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Spent{' '}
                <strong className="money-figure text-charcoal">
                  {formatCents(group.totalSpendCents, currency)}
                </strong>{' '}
                of{' '}
                <strong className="money-figure text-charcoal">
                  {formatCents(group.budgetCents, currency)}
                </strong>{' '}
                ({Math.min(100, Math.round((group.totalSpendCents / group.budgetCents) * 100))}%
                used)
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Track shared trip or apartment expenses against a group cap.
              </p>
            )}
          </div>

          {!editingBudget ? (
            <button
              type="button"
              onClick={() => {
                setBudgetDraft(group.budgetCents > 0 ? (group.budgetCents / 100).toFixed(2) : '');
                setEditingBudget(true);
              }}
              className="self-start rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-xs font-semibold text-charcoal hover:bg-surface-muted sm:self-auto"
            >
              {group.budgetCents > 0 ? 'Update budget' : 'Set group budget'}
            </button>
          ) : (
            <form onSubmit={handleSaveGroupBudget} className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                aria-label="Group budget amount"
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                placeholder="e.g., 1500.00"
                className="money-figure w-36 rounded-xl border border-border-subtle bg-surface px-3 py-1.5 text-sm text-charcoal outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={savingBudget}
                className="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {savingBudget ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingBudget(false)}
                className="rounded-xl border border-border-subtle px-3 py-1.5 text-xs font-semibold text-charcoal-muted hover:bg-surface-muted"
              >
                Cancel
              </button>
            </form>
          )}
        </div>

        {group.budgetCents > 0 && (
          <div className="mt-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className={`h-full rounded-full transition-all ${
                  group.totalSpendCents > group.budgetCents
                    ? 'bg-negative'
                    : group.totalSpendCents / group.budgetCents >= 0.8
                      ? 'bg-brand'
                      : 'bg-positive'
                }`}
                style={{
                  width: `${Math.min(100, Math.round((group.totalSpendCents / group.budgetCents) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Member Balances & Management */}
        <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-charcoal">Member Balances</h2>
            <Badge variant="brand">{group.category}</Badge>
          </div>

          <ul className="space-y-2.5">
            {memberBalances.map((mb) => {
              const memberInfo = members.find((m) => m.id === mb.userId);
              const isSelf = mb.userId === user?.id;
              return (
                <li
                  key={mb.userId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-charcoal">
                      {mb.userName} {isSelf && <span className="text-xs text-charcoal-soft">(You)</span>}
                    </p>
                    <p className="text-xs text-charcoal-muted">
                      Paid {formatCents(mb.totalPaidCents, currency)} · Share{' '}
                      {formatCents(mb.totalOwedCents, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={mb.netCents > 0 ? 'positive' : mb.netCents < 0 ? 'negative' : 'neutral'}
                      className="money-figure"
                    >
                      {formatCents(mb.netCents, currency, { showSign: true })}
                    </Badge>
                    {!isSelf && members.length > 1 && memberInfo && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(mb.userId)}
                        title={`Remove ${mb.userName}`}
                        aria-label={`Remove ${mb.userName}`}
                        className="rounded-lg p-1 text-charcoal-soft hover:bg-negative-soft hover:text-negative"
                      >
                        <UserMinus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <form onSubmit={handleAddMember} className="border-t border-border-subtle pt-4">
            <label htmlFor="add-member-email" className="block text-xs font-semibold text-charcoal">
              Add Member by Email
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="add-member-email"
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="friend@example.com"
                className="flex-1 rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={memberBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                {memberBusy ? 'Adding...' : 'Add'}
              </button>
            </div>
          </form>

          <div className="border-t border-border-subtle pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-charcoal">
                Simplified Settlement Plan
              </h3>
              <Link to="/balances" className="text-xs font-semibold text-brand">
                Details →
              </Link>
            </div>
            {simplifiedTransfers.length === 0 ? (
              <p className="text-xs text-charcoal-muted">All balances in this group are settled.</p>
            ) : (
              <ul className="space-y-2">
                {simplifiedTransfers.map((t, idx) => (
                  <li
                    key={`${t.fromUserId}-${t.toUserId}-${idx}`}
                    className="flex items-center justify-between rounded-xl bg-brand-soft/60 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-charcoal">
                      {t.fromName} → {t.toName}
                    </span>
                    <span className="money-figure font-bold text-brand-hover">
                      {formatCents(t.amountCents, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Group Recent Expenses */}
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-charcoal">Group Expenses</h2>
              <p className="text-xs text-charcoal-muted">Click any expense to inspect or split-check</p>
            </div>
            <Link
              to={`/groups/${group.id}/expenses`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
            >
              Full history
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {expenses.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="No expenses in this group yet"
              description="Record a shared bill to start tracking splits and balances."
              actionLabel="Add Expense"
              actionTo={`/expenses/new?groupId=${group.id}`}
            />
          ) : (
            <ul className="divide-y divide-border-subtle">
              {expenses.map((exp) => (
                <li key={exp.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/expenses/${exp.id}`}
                    className="flex items-center justify-between gap-4 rounded-xl px-2 py-1.5 hover:bg-canvas"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-charcoal">
                          {exp.title}
                        </span>
                        <Badge variant="neutral">{exp.splitType}</Badge>
                        <Badge variant="brand">{exp.category}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-charcoal-muted">
                        Paid by <strong className="text-charcoal">{exp.paidByName}</strong> · {exp.date}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="money-figure text-sm font-bold text-charcoal">
                        {formatCents(exp.amountCents, currency)}
                      </p>
                      <p
                        className={`money-figure text-xs font-semibold ${
                          exp.yourDeltaCents >= 0 ? 'text-positive' : 'text-negative'
                        }`}
                      >
                        {exp.yourDeltaCents >= 0
                          ? `Lent ${formatCents(exp.yourDeltaCents, currency)}`
                          : `Owe ${formatCents(Math.abs(exp.yourDeltaCents), currency)}`}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 flex justify-end border-t border-border-subtle pt-4">
            <button
              type="button"
              onClick={handleDeleteGroup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-negative-soft px-3 py-1.5 text-xs font-semibold text-negative hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete Group
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
