import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  ReceiptText,
  RotateCcw,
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

  const deleteGroupDialogRef = useRef(null);
  const deleteGroupTitleId = useId();
  const deletePointerOutsideRef = useRef(false);

  const removeMemberDialogRef = useRef(null);
  const removeMemberTitleId = useId();
  const removePointerOutsideRef = useRef(false);

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [removeMemberError, setRemoveMemberError] = useState('');
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [deleteGroupError, setDeleteGroupError] = useState('');
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [payingKey, setPayingKey] = useState('');
  const [archiveNotice, setArchiveNotice] = useState('');
  const [showDirectPay, setShowDirectPay] = useState(false);
  const [payToUserId, setPayToUserId] = useState('');
  const [payAmountInput, setPayAmountInput] = useState('');
  const [directPaying, setDirectPaying] = useState(false);
  const [reopening, setReopening] = useState(false);

  const refreshGroup = useCallback(async () => {
    const res = await trackbuddyApi.getGroupDetails(groupId);
    setDetails(res);
  }, [groupId]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;
    trackbuddyApi
      .getGroupDetails(groupId)
      .then((res) => {
        if (active) setDetails(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load group details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId, reloadKey]);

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

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!memberEmail.trim()) return;
    setMemberBusy(true);
    setError('');
    try {
      await trackbuddyApi.addGroupMember(groupId, { email: memberEmail.trim() });
      setMemberEmail('');
      await refreshGroup();
    } catch (err) {
      setError(err.message || 'Could not add member.');
    } finally {
      setMemberBusy(false);
    }
  };

  const openRemoveMemberDialog = (member) => {
    setRemoveMemberError('');
    setMemberToRemove(member);
    removeMemberDialogRef.current?.showModal();
  };

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove || removingMember) return;
    setRemovingMember(true);
    setRemoveMemberError('');
    try {
      await trackbuddyApi.removeGroupMember(groupId, memberToRemove.userId);
      removeMemberDialogRef.current?.close();
      await refreshGroup();
    } catch (err) {
      setRemoveMemberError(err.message || 'Could not remove member.');
    } finally {
      setRemovingMember(false);
    }
  };

  const openDeleteGroupDialog = () => {
    setDeleteGroupError('');
    deleteGroupDialogRef.current?.showModal();
  };

  const handleConfirmDeleteGroup = async () => {
    if (deletingGroup) return;
    setDeletingGroup(true);
    setDeleteGroupError('');
    try {
      await trackbuddyApi.deleteGroup(groupId);
      deleteGroupDialogRef.current?.close();
      navigate('/groups');
    } catch (err) {
      setDeleteGroupError(err.message || 'Could not delete group.');
    } finally {
      setDeletingGroup(false);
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
      await refreshGroup();
    } catch (err) {
      setError(err.message || 'Could not update group budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handlePayTransfer = async (transfer, index) => {
    const key = `${transfer.fromUserId}-${transfer.toUserId}-${index}`;
    setPayingKey(key);
    setError('');
    setArchiveNotice('');
    try {
      const res = await trackbuddyApi.recordSettlement(groupId, {
        fromUserId: transfer.fromUserId,
        toUserId: transfer.toUserId,
        amountCents: transfer.amountCents,
        status: 'SETTLED',
        note: 'Paid via group ledger',
      });
      if (res?.groupArchived) {
        setArchiveNotice(
          'All group balances are now settled! This group has moved from your Active Queue to Previous Trips.',
        );
      }
      await refreshGroup();
    } catch (err) {
      setError(err.message || 'Could not record payment.');
    } finally {
      setPayingKey('');
    }
  };

  const handleCreatorDirectPay = async (event) => {
    event.preventDefault();
    const amountCents = toCents(payAmountInput);
    if (!payToUserId || amountCents <= 0) {
      setError('Select a member and enter a payment amount greater than zero.');
      return;
    }
    setDirectPaying(true);
    setError('');
    setArchiveNotice('');
    try {
      const res = await trackbuddyApi.recordSettlement(groupId, {
        fromUserId: user.id,
        toUserId: Number(payToUserId),
        amountCents,
        status: 'SETTLED',
        note: 'Direct payment by group creator',
      });
      setPayAmountInput('');
      setShowDirectPay(false);
      if (res?.groupArchived) {
        setArchiveNotice(
          'All group balances are now settled! This group has moved from your Active Queue to Previous Trips.',
        );
      }
      await refreshGroup();
    } catch (err) {
      setError(err.message || 'Could not record payment.');
    } finally {
      setDirectPaying(false);
    }
  };

  const handleReopenGroup = async () => {
    setReopening(true);
    setError('');
    setArchiveNotice('');
    try {
      await trackbuddyApi.reopenGroup(groupId);
      await refreshGroup();
    } catch (err) {
      setError(err.message || 'Could not reopen group.');
    } finally {
      setReopening(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const group = details?.group;
  if (!group) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Group not found.'} onRetry={handleRetry} />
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
  const settlements = details.settlements || [];
  const expenses = details.expenses || [];
  const isSettled = group.status === 'SETTLED';
  const isCreator = group.createdBy === user?.id;
  const otherMembers = members.filter((m) => m.id !== user?.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={group.name}
        subtitle={`${group.category} group · ${members.length} members${
          isSettled ? ' · Settled & archived' : ''
        }`}
        actions={
          <>
            <Link
              to={isSettled ? '/previous-trips' : '/groups'}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {isSettled ? 'Previous Trips' : 'All Groups'}
            </Link>
            {isSettled ? (
              <button
                type="button"
                onClick={handleReopenGroup}
                disabled={reopening}
                className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {reopening ? 'Reopening...' : 'Reopen Group'}
              </button>
            ) : (
              <Link
                to={`/expenses/new?groupId=${group.id}&splitType=${group.defaultSplitType || 'EQUAL'}`}
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Expense
              </Link>
            )}
          </>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      {(archiveNotice || isSettled) && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-positive/25 bg-positive-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-positive" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-positive">
                {archiveNotice || 'This trip / group bill is settled'}
              </p>
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Removed from the active groups queue and saved here in Previous Trips
                {group.settledAt ? ` (${group.settledAt})` : ''} so every member can inspect who paid
                how much.
              </p>
            </div>
          </div>
          <Link
            to="/previous-trips"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-surface px-3.5 py-2 text-xs font-semibold text-charcoal shadow-xs hover:bg-surface-muted"
          >
            View Previous Trips
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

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
      {(group.budgetCents > 0 || (!isSettled && isCreator)) && (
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

            {!isSettled && isCreator && (
              !editingBudget ? (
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
              )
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
      )}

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
                    {!isSettled && !isSelf && mb.userId !== group.createdBy && members.length > 1 && memberInfo && (
                      <button
                        type="button"
                        onClick={() =>
                          openRemoveMemberDialog({ userId: mb.userId, userName: mb.userName })
                        }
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

          {!isSettled && (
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal px-3.5 py-2 text-xs font-semibold text-white hover:bg-charcoal/90 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {memberBusy ? 'Adding...' : 'Add'}
                </button>
              </div>
            </form>
          )}

          <div className="border-t border-border-subtle pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-charcoal">
                Simplified Settlement Plan
              </h3>
              <div className="flex items-center gap-3">
                {!isSettled && isCreator && otherMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!payToUserId && otherMembers[0]) {
                        setPayToUserId(String(otherMembers[0].id));
                      }
                      setShowDirectPay((prev) => !prev);
                    }}
                    className="rounded-lg border border-brand-border bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-hover hover:bg-brand-border/40"
                  >
                    {showDirectPay ? 'Close Pay' : 'Pay Member'}
                  </button>
                )}
                <Link to="/balances" className="text-xs font-semibold text-brand">
                  Details →
                </Link>
              </div>
            </div>

            {showDirectPay && !isSettled && isCreator && otherMembers.length > 0 && (
              <form
                onSubmit={handleCreatorDirectPay}
                className="mb-3 space-y-2.5 rounded-xl border border-brand-border bg-brand-soft/40 p-3"
              >
                <p className="text-xs font-semibold text-charcoal">
                  Record a direct payment from you ({user?.name})
                </p>
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Member to pay"
                    value={payToUserId || String(otherMembers[0].id)}
                    onChange={(e) => setPayToUserId(e.target.value)}
                    className="flex-1 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-charcoal outline-none focus:border-brand"
                  >
                    {otherMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        Pay {m.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    aria-label="Payment amount"
                    value={payAmountInput}
                    onChange={(e) => setPayAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="money-figure w-28 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-charcoal outline-none focus:border-brand"
                  />
                  <button
                    type="submit"
                    disabled={directPaying}
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    {directPaying ? 'Paying...' : 'Pay Now'}
                  </button>
                </div>
              </form>
            )}

            {simplifiedTransfers.length === 0 ? (
              <p className="text-xs text-charcoal-muted">All balances in this group are settled.</p>
            ) : (
              <ul className="space-y-2">
                {simplifiedTransfers.map((t, idx) => {
                  const key = `${t.fromUserId}-${t.toUserId}-${idx}`;
                  const isDebtor = t.fromUserId === user?.id;
                  const canSettle = isDebtor || t.toUserId === user?.id || isCreator;
                  return (
                    <li
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-soft/60 px-3 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-charcoal">
                        {t.fromName} → {t.toName}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="money-figure font-bold text-brand-hover">
                          {formatCents(t.amountCents, currency)}
                        </span>
                        {canSettle && (
                          <button
                            type="button"
                            disabled={payingKey === key}
                            onClick={() => handlePayTransfer(t, idx)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                              isDebtor || isCreator
                                ? 'bg-brand text-white hover:bg-brand-hover'
                                : 'bg-charcoal text-white hover:bg-charcoal/90'
                            }`}
                          >
                            {payingKey === key ? 'Paying...' : isDebtor ? 'Pay' : 'Mark Paid'}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {settlements.length > 0 && (
              <div className="mt-4 border-t border-border-subtle pt-3">
                <p className="mb-2 text-xs font-semibold text-charcoal-soft uppercase tracking-wider">
                  Completed Payments
                </p>
                <ul className="space-y-1.5">
                  {settlements.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between rounded-lg bg-canvas px-3 py-1.5 text-xs"
                    >
                      <span className="text-charcoal-muted">
                        <strong className="text-charcoal">{s.fromName}</strong> paid{' '}
                        <strong className="text-charcoal">{s.toName}</strong>
                        {s.date ? ` · ${s.date}` : ''}
                      </span>
                      <span className="money-figure font-semibold text-positive">
                        {formatCents(s.amountCents, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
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
              description={
                isSettled
                  ? 'This archived group has no recorded expenses.'
                  : 'Record a shared bill to start tracking splits and balances.'
              }
              actionLabel={isSettled ? undefined : 'Add Expense'}
              actionTo={isSettled ? undefined : `/expenses/new?groupId=${group.id}`}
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

          {!isSettled && isCreator && (
            <div className="mt-6 flex justify-end border-t border-border-subtle pt-4">
              <button
                type="button"
                onClick={openDeleteGroupDialog}
                className="inline-flex items-center gap-1.5 rounded-xl border border-negative/25 bg-negative-soft px-3 py-1.5 text-xs font-semibold text-negative hover:bg-negative/15"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Group
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Native <dialog> Remove Member confirmation */}
      <dialog
        ref={removeMemberDialogRef}
        closedby="any"
        aria-labelledby={removeMemberTitleId}
        onCancel={(e) => {
          if (removingMember) e.preventDefault();
        }}
        onClose={() => {
          setMemberToRemove(null);
          setRemoveMemberError('');
        }}
        onPointerDown={(e) => {
          removePointerOutsideRef.current = isOutsideDialog(e, removeMemberDialogRef.current);
        }}
        onPointerUp={(e) => {
          if (
            !removingMember &&
            !('closedBy' in HTMLDialogElement.prototype) &&
            removePointerOutsideRef.current &&
            isOutsideDialog(e, removeMemberDialogRef.current)
          ) {
            removeMemberDialogRef.current?.close();
          }
          removePointerOutsideRef.current = false;
        }}
        className="m-auto w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-xl"
      >
        <h2 id={removeMemberTitleId} className="font-display text-lg font-bold text-charcoal">
          Remove {memberToRemove?.userName || 'member'}?
        </h2>
        <p className="mt-2 text-sm text-charcoal-muted">
          Members can only be removed once their balance in <strong>{group.name}</strong> is
          settled.
        </p>
        <div className="mt-3">
          <ErrorBanner message={removeMemberError} />
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            disabled={removingMember}
            onClick={() => removeMemberDialogRef.current?.close()}
            className="rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={removingMember}
            onClick={handleConfirmRemoveMember}
            className="rounded-xl bg-negative px-4 py-2 text-sm font-semibold text-white hover:bg-negative/90 disabled:opacity-60"
          >
            {removingMember ? 'Removing...' : 'Remove Member'}
          </button>
        </div>
      </dialog>

      {/* Native <dialog> Delete Group confirmation */}
      <dialog
        ref={deleteGroupDialogRef}
        closedby="any"
        aria-labelledby={deleteGroupTitleId}
        onCancel={(e) => {
          if (deletingGroup) e.preventDefault();
        }}
        onClose={() => setDeleteGroupError('')}
        onPointerDown={(e) => {
          deletePointerOutsideRef.current = isOutsideDialog(e, deleteGroupDialogRef.current);
        }}
        onPointerUp={(e) => {
          if (
            !deletingGroup &&
            !('closedBy' in HTMLDialogElement.prototype) &&
            deletePointerOutsideRef.current &&
            isOutsideDialog(e, deleteGroupDialogRef.current)
          ) {
            deleteGroupDialogRef.current?.close();
          }
          deletePointerOutsideRef.current = false;
        }}
        className="m-auto w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-xl"
      >
        <h2 id={deleteGroupTitleId} className="font-display text-lg font-bold text-charcoal">
          Delete {group.name}?
        </h2>
        <p className="mt-2 text-sm text-charcoal-muted">
          This permanently removes <strong>{group.name}</strong>, all of its recorded expenses, and
          its settlement history. This action cannot be undone.
        </p>
        <div className="mt-3">
          <ErrorBanner message={deleteGroupError} />
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            disabled={deletingGroup}
            onClick={() => deleteGroupDialogRef.current?.close()}
            className="rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deletingGroup}
            onClick={handleConfirmDeleteGroup}
            className="rounded-xl bg-negative px-4 py-2 text-sm font-semibold text-white hover:bg-negative/90 disabled:opacity-60"
          >
            {deletingGroup ? 'Deleting...' : 'Delete Group'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
