import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Users } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { computeSplitPreview, formatCents, toCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const EXPENSE_CATEGORIES = [
  'General',
  'Dining',
  'Stay',
  'Transport',
  'Groceries',
  'Utilities',
  'Entertainment',
];

function buildEqualPercentInputs(targetMembers, allMembers = []) {
  const pctMap = {};
  for (const m of allMembers) {
    pctMap[m.id] = '0.00';
  }
  const n = targetMembers.length;
  if (n > 0) {
    const baseBps = Math.floor(10000 / n);
    const remBps = 10000 % n;
    targetMembers.forEach((m, idx) => {
      pctMap[m.id] = ((baseBps + (idx < remBps ? 1 : 0)) / 100).toFixed(2);
    });
  }
  return pctMap;
}

export function AddExpensePage() {
  const { expenseId } = useParams();
  const isEditing = Boolean(expenseId);
  const [searchParams] = useSearchParams();
  const initialGroupId = searchParams.get('groupId') || '';
  const initialSplitParam = searchParams.get('splitType') || '';
  const hasExplicitSplit = ['EQUAL', 'EXACT', 'PERCENT'].includes(initialSplitParam);

  const { user } = useAuth();
  const navigate = useNavigate();
  const currency = user?.defaultCurrency || 'USD';

  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState(initialGroupId);
  const [members, setMembers] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paidById, setPaidById] = useState('');
  const paidByRef = useRef('');
  const percentDirtyRef = useRef(false);
  const [category, setCategory] = useState('General');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [splitType, setSplitType] = useState(hasExplicitSplit ? initialSplitParam : 'EQUAL');
  const [includedIds, setIncludedIds] = useState([]);
  const [exactInputs, setExactInputs] = useState({});
  const [percentInputs, setPercentInputs] = useState({});

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setReloadKey((k) => k + 1);
  };

  // Load groups (and existing expense when editing)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const groupsRes = await trackbuddyApi.getGroups();
        if (!active) return;
        const loadedGroups = groupsRes.groups || [];
        setGroups(loadedGroups);

        if (isEditing) {
          const expRes = await trackbuddyApi.getExpense(expenseId);
          if (!active) return;
          const exp = expRes.expense;
          const grpMembers = expRes.groupMembers || [];
          const splitIds = (exp.splits || []).map((s) => s.userId);
          setGroupId(String(exp.groupId));
          setMembers(grpMembers);
          setTitle(exp.title);
          setDescription(exp.description || '');
          setAmountInput((exp.amountCents / 100).toFixed(2));
          setPaidById(String(exp.paidById));
          paidByRef.current = String(exp.paidById);
          setCategory(exp.category || 'General');
          setDate(exp.date || new Date().toISOString().slice(0, 10));
          setSplitType(exp.splitType || 'EQUAL');
          setIncludedIds(splitIds);

          const nextExact = {};
          for (const s of exp.splits || []) {
            nextExact[s.userId] = (s.shareCents / 100).toFixed(2);
          }
          setExactInputs(nextExact);

          if (exp.splitType === 'PERCENT') {
            percentDirtyRef.current = true;
            const nextPct = {};
            for (const s of exp.splits || []) {
              nextPct[s.userId] = ((s.percentageBps || 0) / 100).toFixed(2);
            }
            setPercentInputs(nextPct);
          } else {
            percentDirtyRef.current = false;
            const includedMembers = grpMembers.filter((m) => splitIds.includes(m.id));
            setPercentInputs(
              buildEqualPercentInputs(
                includedMembers.length > 0 ? includedMembers : grpMembers,
                grpMembers
              )
            );
          }
        } else {
          const targetGroup =
            loadedGroups.find((g) => String(g.id) === String(initialGroupId)) || loadedGroups[0];
          if (targetGroup) {
            setGroupId(String(targetGroup.id));
          }
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load expense form.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [expenseId, isEditing, initialGroupId, reloadKey]);

  // Load group members whenever groupId changes (in create mode)
  useEffect(() => {
    if (isEditing || !groupId) return undefined;
    let active = true;
    trackbuddyApi
      .getGroupDetails(groupId)
      .then((res) => {
        if (!active) return;
        const grpMembers = res.members || [];
        setMembers(grpMembers);
        setIncludedIds(grpMembers.map((m) => m.id));
        if (!hasExplicitSplit && res.group?.defaultSplitType) {
          setSplitType(res.group.defaultSplitType);
        }
        const currentStillMember = grpMembers.some((m) => String(m.id) === paidByRef.current);
        if ((!paidByRef.current || !currentStillMember) && grpMembers.length > 0) {
          const defaultPayer = grpMembers.find((m) => m.id === user?.id) || grpMembers[0];
          if (defaultPayer) {
            paidByRef.current = String(defaultPayer.id);
            setPaidById(String(defaultPayer.id));
          }
        } else if (grpMembers.length === 0) {
          paidByRef.current = '';
          setPaidById('');
        }
        setPercentInputs(buildEqualPercentInputs(grpMembers, grpMembers));
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load group members.');
      });
    return () => {
      active = false;
    };
  }, [groupId, isEditing, user?.id, hasExplicitSplit, reloadKey]);

  const totalCents = toCents(amountInput);

  const toggleParticipant = (uid) => {
    setIncludedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const activeParticipants = useMemo(
    () => members.filter((m) => includedIds.includes(m.id)),
    [members, includedIds]
  );

  const previewShares = useMemo(() => {
    return computeSplitPreview({
      totalCents,
      splitType,
      participants: activeParticipants.map((m) => ({
        userId: m.id,
        name: m.name,
        amountCents: toCents(exactInputs[m.id] || 0),
        percent: Number.parseFloat(percentInputs[m.id] || '0') || 0,
      })),
    });
  }, [totalCents, splitType, activeParticipants, exactInputs, percentInputs]);

  const exactSumCents = useMemo(
    () => activeParticipants.reduce((sum, m) => sum + toCents(exactInputs[m.id] || 0), 0),
    [activeParticipants, exactInputs]
  );

  const percentSumBps = useMemo(
    () =>
      activeParticipants.reduce(
        (sum, m) => sum + Math.round((Number.parseFloat(percentInputs[m.id] || '0') || 0) * 100),
        0
      ),
    [activeParticipants, percentInputs]
  );

  const handleSelectSplitType = (nextType) => {
    if (
      nextType === 'PERCENT' &&
      (!percentDirtyRef.current || percentSumBps === 0) &&
      activeParticipants.length > 0
    ) {
      setPercentInputs(buildEqualPercentInputs(activeParticipants, members));
    }
    setSplitType(nextType);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (totalCents <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    if (activeParticipants.length === 0) {
      setError('Select at least one participating member.');
      return;
    }
    if (splitType === 'EXACT' && exactSumCents !== totalCents) {
      setError(
        `Exact split amounts (${formatCents(exactSumCents, currency)}) must equal ${formatCents(totalCents, currency)}.`
      );
      return;
    }
    if (splitType === 'PERCENT' && percentSumBps !== 10000) {
      setError(`Percentages (${(percentSumBps / 100).toFixed(2)}%) must sum to exactly 100.00%.`);
      return;
    }

    const participantsPayload = activeParticipants.map((m) => ({
      userId: m.id,
      exactCents: toCents(exactInputs[m.id] || 0),
      percentageBps: Math.round((Number.parseFloat(percentInputs[m.id] || '0') || 0) * 100),
    }));

    setError('');
    setSubmitting(true);
    try {
      const payload = {
        paidById: Number(paidById),
        title: title.trim(),
        description: description.trim(),
        amountCents: totalCents,
        category,
        splitType,
        date,
        participants: participantsPayload,
      };
      if (isEditing) {
        await trackbuddyApi.updateExpense(expenseId, payload);
        navigate(`/expenses/${expenseId}`);
      } else {
        const res = await trackbuddyApi.createExpense(groupId, payload);
        navigate(`/expenses/${res.expense.id}`);
      }
    } catch (err) {
      setError(err.message || 'Unable to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  if (!isEditing && groups.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Add Expense" subtitle="Record a shared expense in seconds." />
        <EmptyState
          icon={Users}
          title="Create a group first"
          description="Expenses belong to a group so TrackBuddy knows who to split with."
          actionLabel="Create Group"
          actionTo="/groups/new"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={isEditing ? 'Edit Expense' : 'Add Expense'}
        subtitle="Minimal steps with live, transparent bill-split math."
        actions={
          <Link
            to={groupId ? `/groups/${groupId}` : '/'}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Cancel
          </Link>
        }
      />

      <ErrorBanner message={error} onRetry={handleRetry} />

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs sm:grid-cols-2">
          <div>
            <label htmlFor="exp-group" className="block text-sm font-semibold text-charcoal">
              Group <span aria-hidden="true">*</span>
            </label>
            <select
              id="exp-group"
              name="groupId"
              disabled={isEditing}
              value={groupId}
              onChange={(e) => {
                paidByRef.current = '';
                percentDirtyRef.current = false;
                setPaidById('');
                setExactInputs({});
                setError('');
                setGroupId(e.target.value);
              }}
              className="mt-1.5 w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand disabled:opacity-60"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.category})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-amount" className="block text-sm font-semibold text-charcoal">
              Amount ({currency}) <span aria-hidden="true">*</span>
            </label>
            <input
              id="exp-amount"
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0.00"
              className="money-figure tb-input mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm font-bold text-charcoal outline-none focus:border-brand"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="exp-title" className="block text-sm font-semibold text-charcoal">
              Title <span aria-hidden="true">*</span>
            </label>
            <input
              id="exp-title"
              name="title"
              type="text"
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Beachfront Villa Deposit or Groceries"
              className="tb-input mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="exp-payer" className="block text-sm font-semibold text-charcoal">
              Paid By
            </label>
            <select
              id="exp-payer"
              name="paidById"
              value={paidById}
              onChange={(e) => {
                paidByRef.current = e.target.value;
                setPaidById(e.target.value);
              }}
              className="mt-1.5 w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.id === user?.id ? '(You)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-category" className="block text-sm font-semibold text-charcoal">
                Category
              </label>
              <select
                id="exp-category"
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-date" className="block text-sm font-semibold text-charcoal">
                Date
              </label>
              <input
                id="exp-date"
                name="date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="exp-desc" className="block text-sm font-semibold text-charcoal">
              Notes / Description (Optional)
            </label>
            <textarea
              id="exp-desc"
              name="description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Receipt details, excluded items, etc."
              className="mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Bill Splitting Section */}
        <div className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs">
          <div>
            <h2 className="font-display text-lg font-bold text-charcoal">
              Split Mode: Equal Splits or Individual Splits
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              First pick Equal Splits or Individual Splits, then toggle who is included in this bill.
            </p>
          </div>

          <fieldset className="mt-4">
            <legend className="visually-hidden">Primary split category</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={splitType === 'EQUAL'}
                onClick={() => handleSelectSplitType('EQUAL')}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  splitType === 'EQUAL'
                    ? 'border-brand bg-brand-soft'
                    : 'border-border-subtle bg-canvas hover:bg-surface-muted'
                }`}
              >
                <span className="block text-sm font-bold text-charcoal">Equal Splits</span>
                <span className="mt-0.5 block text-xs text-charcoal-muted">
                  Divide total evenly across participating members.
                </span>
              </button>

              <button
                type="button"
                aria-pressed={splitType !== 'EQUAL'}
                onClick={() => {
                  if (splitType === 'EQUAL') handleSelectSplitType('EXACT');
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  splitType !== 'EQUAL'
                    ? 'border-brand bg-brand-soft'
                    : 'border-border-subtle bg-canvas hover:bg-surface-muted'
                }`}
              >
                <span className="block text-sm font-bold text-charcoal">Individual Splits</span>
                <span className="mt-0.5 block text-xs text-charcoal-muted">
                  Set custom amounts ({currency}) or percentages (%) per member.
                </span>
              </button>
            </div>
          </fieldset>

          {splitType !== 'EQUAL' && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5">
              <span className="text-xs font-semibold text-charcoal-muted">
                Individual split unit:
              </span>
              <div className="inline-flex rounded-lg bg-surface-muted p-0.5">
                {[
                  { id: 'EXACT', label: `Custom Amount (${currency})` },
                  { id: 'PERCENT', label: 'Percentage (%)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={splitType === tab.id}
                    onClick={() => handleSelectSplitType(tab.id)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                      splitType === tab.id
                        ? 'bg-surface text-charcoal shadow-xs'
                        : 'text-charcoal-muted hover:text-charcoal'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <ul className="mt-5 space-y-2.5">
            {members.map((member) => {
              const isIncluded = includedIds.includes(member.id);
              const preview = previewShares.find((p) => p.userId === member.id);

              return (
                <li
                  key={member.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                    isIncluded
                      ? 'border-border-subtle bg-canvas'
                      : 'border-dashed border-border-subtle bg-surface-muted/50 opacity-65'
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      onChange={() => toggleParticipant(member.id)}
                      className="h-4 w-4 accent-brand"
                    />
                    <div>
                      <span className="text-sm font-semibold text-charcoal">
                        {member.name} {member.id === user?.id ? '(You)' : ''}
                      </span>
                      {!isIncluded && (
                        <span className="ml-2 text-xs text-charcoal-soft">Excluded</span>
                      )}
                    </div>
                  </label>

                  {isIncluded && (
                    <div className="flex items-center gap-3">
                      {splitType === 'EXACT' && (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Exact amount for ${member.name}`}
                          value={exactInputs[member.id] ?? ''}
                          onChange={(e) =>
                            setExactInputs((prev) => ({ ...prev, [member.id]: e.target.value }))
                          }
                          placeholder="0.00"
                          className="money-figure w-28 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 text-right text-sm text-charcoal outline-none focus:border-brand"
                        />
                      )}
                      {splitType === 'PERCENT' && (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            aria-label={`Percentage for ${member.name}`}
                            value={percentInputs[member.id] ?? ''}
                            onChange={(e) => {
                              percentDirtyRef.current = true;
                              setPercentInputs((prev) => ({
                                ...prev,
                                [member.id]: e.target.value,
                              }));
                            }}
                            className="money-figure w-20 rounded-lg border border-border-subtle bg-surface px-2 py-1.5 text-right text-sm text-charcoal outline-none focus:border-brand"
                          />
                          <span className="text-xs font-semibold text-charcoal-muted">%</span>
                        </div>
                      )}
                      <Badge variant="brand" className="money-figure min-w-20 justify-end">
                        {formatCents(preview?.shareCents || 0, currency)}
                      </Badge>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-4 py-2.5 text-xs">
            <span className="font-semibold text-charcoal-muted">
              {activeParticipants.length} of {members.length} members included
            </span>
            <span className="money-figure font-bold text-charcoal">
              {splitType === 'EXACT' &&
                `Assigned: ${formatCents(exactSumCents, currency)} / ${formatCents(totalCents, currency)}`}
              {splitType === 'PERCENT' &&
                `Total: ${(percentSumBps / 100).toFixed(2)}% / 100.00%`}
              {splitType === 'EQUAL' &&
                `Total: ${formatCents(totalCents, currency)}`}
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Saving...' : isEditing ? 'Save Expense Changes' : 'Save Expense'}
          </button>
        </div>
      </form>
    </div>
  );
}
