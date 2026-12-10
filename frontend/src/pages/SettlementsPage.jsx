import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents, toCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function SettlementsPage() {
  const { user } = useAuth();
  const currency = user?.defaultCurrency || 'USD';

  const modalRef = useRef(null);
  const modalTitleId = useId();

  const [data, setData] = useState(null);
  const [groups, setGroups] = useState([]);
  const [groupMembers, setGroupMembers] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [settleRes, groupsRes] = await Promise.all([
        trackbuddyApi.getSettlements(),
        trackbuddyApi.getGroups(),
      ]);
      setData(settleRes);
      const loadedGroups = groupsRes.groups || [];
      setGroups(loadedGroups);
      if (loadedGroups.length > 0) {
        setSelectedGroupId((prev) => prev || String(loadedGroups[0].id));
      }
    } catch (err) {
      setError(err.message || 'Unable to load settlements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedGroupId) return undefined;
    let active = true;
    trackbuddyApi
      .getGroupDetails(selectedGroupId)
      .then((res) => {
        if (!active) return;
        const members = res.members || [];
        setGroupMembers(members);
        if (members.length >= 1) setFromUserId(String(user?.id || members[0].id));
        if (members.length >= 2) {
          const other = members.find((m) => m.id !== user?.id) || members[1];
          setToUserId(String(other.id));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedGroupId, user?.id]);

  const handleRecord = async (event) => {
    event.preventDefault();
    const amountCents = toCents(amountInput);
    if (!selectedGroupId || !fromUserId || !toUserId || fromUserId === toUserId || amountCents <= 0) {
      setError('Choose a group, two distinct members, and an amount greater than zero.');
      return;
    }

    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await trackbuddyApi.recordSettlement(selectedGroupId, {
        fromUserId: Number(fromUserId),
        toUserId: Number(toUserId),
        amountCents,
        status: 'SETTLED',
        note: note.trim(),
      });
      if (res?.groupArchived) {
        setNotice('Group fully settled! Moved from Active Queue to Previous Trips.');
      }
      modalRef.current?.close();
      setAmountInput('');
      setNote('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to record settlement.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettleRecommendation = async (rec) => {
    setError('');
    setNotice('');
    try {
      const res = await trackbuddyApi.recordSettlement(rec.groupId, {
        fromUserId: rec.fromUserId,
        toUserId: rec.toUserId,
        amountCents: rec.amountCents,
        status: 'SETTLED',
        note: 'Settled recommended transfer',
      });
      if (res?.groupArchived) {
        setNotice(`${rec.groupName} is fully settled and moved to Previous Trips.`);
      }
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to mark settlement.');
    }
  };

  const handleMarkPendingSettled = async (settlementId) => {
    setError('');
    setNotice('');
    try {
      const res = await trackbuddyApi.markSettled(settlementId);
      if (res?.groupArchived) {
        setNotice('Group is now fully settled and moved to Previous Trips.');
      }
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update settlement status.');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const recommended = data?.recommended || [];
  const history = data?.history || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settlements"
        subtitle="Record payments, clear pending balances, and track settlement history."
        actions={
          groups.length > 0 && (
            <button
              type="button"
              onClick={() => modalRef.current?.showModal()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Record Settlement
            </button>
          )
        }
      />

      <ErrorBanner message={error} onRetry={loadData} />

      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-positive/25 bg-positive-soft px-4 py-3 text-sm font-medium text-positive"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-5">
          <h2 className="font-display text-lg font-bold text-charcoal">Pending Payments</h2>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            Recommended minimum transfers to settle active balances
          </p>

          <div className="mt-4">
            {recommended.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No pending payments"
                description="Everyone across your groups is squared up."
              />
            ) : (
              <ul className="space-y-3">
                {recommended.map((rec, idx) => (
                  <li
                    key={`${rec.groupId}-${idx}`}
                    className="rounded-xl border border-border-subtle bg-canvas p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-charcoal">
                          {rec.fromName} → {rec.toName}
                        </p>
                        <Badge variant="brand" className="mt-1">
                          {rec.groupName}
                        </Badge>
                      </div>
                      <span className="money-figure text-sm font-bold text-charcoal">
                        {formatCents(rec.amountCents, currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSettleRecommendation(rec)}
                      className="mt-3 w-full rounded-xl bg-charcoal px-3 py-2 text-xs font-semibold text-white hover:bg-charcoal/90"
                    >
                      Mark as Settled
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs lg:col-span-7">
          <h2 className="font-display text-lg font-bold text-charcoal">Settlement History</h2>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            Chronological log of all recorded repayments
          </p>

          <div className="mt-4">
            {history.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No settlement history yet"
                description="Recorded payments will appear here with dates and notes."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-charcoal">
                          {item.fromName} paid {item.toName}
                        </span>
                        <Badge variant={item.status === 'SETTLED' ? 'positive' : 'brand'}>
                          {item.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-charcoal-muted">
                        {item.groupName} · {item.date}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="money-figure text-sm font-bold text-positive">
                        {formatCents(item.amountCents, currency)}
                      </span>
                      {item.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => handleMarkPendingSettled(item.id)}
                          className="rounded-lg border border-border-subtle px-2.5 py-1 text-xs font-semibold text-charcoal hover:bg-surface-muted"
                        >
                          Mark Settled
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Native <dialog> Record Settlement modal */}
      <dialog
        ref={modalRef}
        aria-labelledby={modalTitleId}
        className="m-auto w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-xl"
      >
        <h1 id={modalTitleId} className="font-display text-lg font-bold text-charcoal">
          Record Settlement
        </h1>
        <form onSubmit={handleRecord} className="mt-4 space-y-4">
          <div>
            <label htmlFor="settle-group" className="block text-xs font-semibold text-charcoal">
              Group
            </label>
            <select
              id="settle-group"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="settle-from" className="block text-xs font-semibold text-charcoal">
                From
              </label>
              <select
                id="settle-from"
                value={fromUserId}
                onChange={(e) => setFromUserId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
              >
                {groupMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="settle-to" className="block text-xs font-semibold text-charcoal">
                To
              </label>
              <select
                id="settle-to"
                value={toUserId}
                onChange={(e) => setToUserId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
              >
                {groupMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="settle-amount" className="block text-xs font-semibold text-charcoal">
              Amount ({currency})
            </label>
            <input
              id="settle-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0.00"
              className="money-figure mt-1 w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="settle-note" className="block text-xs font-semibold text-charcoal">
              Note (Optional)
            </label>
            <input
              id="settle-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., UPI / Bank transfer"
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => modalRef.current?.close()}
              className="rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Settlement'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
