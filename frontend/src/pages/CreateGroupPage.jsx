import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Equal, Plus, SlidersHorizontal, UserPlus, X } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { formatCents, toCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const CATEGORIES = ['Trips', 'Home', 'Friends', 'Events'];

export function CreateGroupPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const currency = user?.defaultCurrency || 'USD';

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Trips');
  const [splitMode, setSplitMode] = useState('EQUAL'); // 'EQUAL' | 'EXACT'
  const [budgetInput, setBudgetInput] = useState('');
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [memberEmails, setMemberEmails] = useState([]);

  const [includeFirstBill, setIncludeFirstBill] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billPaidBy, setBillPaidBy] = useState('SELF'); // 'SELF' | member email
  const [individualShares, setIndividualShares] = useState({});

  const [submitting, setSubmitting] = useState(false);
  const [createdGroup, setCreatedGroup] = useState(null);
  const [error, setError] = useState('');

  const addEmail = () => {
    const email = memberEmailInput.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setError('Enter a valid member email address before adding.');
      return;
    }
    if (email === user?.email?.toLowerCase()) {
      setError('You are automatically included as the group admin.');
      return;
    }
    if (memberEmails.includes(email)) {
      setError('That member is already in the invite list.');
      return;
    }
    setError('');
    setMemberEmails((prev) => [...prev, email]);
    setMemberEmailInput('');
  };

  const removeEmail = (email) => {
    setMemberEmails((prev) => prev.filter((item) => item !== email));
    if (billPaidBy === email) setBillPaidBy('SELF');
  };

  const billTotalCents = toCents(billAmount);
  const shareKeys = ['SELF', ...memberEmails];
  const individualSumCents = shareKeys.reduce(
    (sum, key) => sum + toCents(individualShares[key] || 0),
    0,
  );

  const handleCreate = async (event, { startSplitAfter = false } = {}) => {
    event.preventDefault();
    const form = event.currentTarget.closest('form') || event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (includeFirstBill) {
      if (billTitle.trim().length < 2) {
        setError('Enter a title for the first bill (at least 2 characters).');
        return;
      }
      if (billTotalCents <= 0) {
        setError('First bill amount must be greater than zero.');
        return;
      }
      if (splitMode === 'EXACT' && individualSumCents !== billTotalCents) {
        setError(
          `Individual split amounts (${formatCents(individualSumCents, currency)}) must equal ${formatCents(billTotalCents, currency)}.`,
        );
        return;
      }
    }

    setError('');
    setSubmitting(true);
    let targetGroup = createdGroup;
    try {
      if (!targetGroup) {
        const res = await trackbuddyApi.createGroup({
          name: name.trim(),
          category,
          budgetCents: budgetInput.trim() ? toCents(budgetInput) : 0,
          defaultSplitType: splitMode,
          memberEmails,
        });
        let roster = res.resolvedMembers;
        if (!Array.isArray(roster) || roster.length === 0) {
          const details = await trackbuddyApi.getGroupDetails(res.group.id);
          roster = details.members || [];
        }
        targetGroup = {
          groupId: res.group.id,
          resolvedMembers: roster,
        };
        setCreatedGroup(targetGroup);
      }

      if (includeFirstBill) {
        const roster = targetGroup.resolvedMembers || [];
        const emailToUserId = {};
        for (const m of roster) {
          if (m.email) emailToUserId[m.email.toLowerCase()] = m.id;
        }
        const payerId =
          billPaidBy === 'SELF' ? user.id : emailToUserId[billPaidBy] || user.id;

        const participants = roster.map((m) => {
          const isSelf = m.id === user.id;
          const shareKey = isSelf ? 'SELF' : m.email?.toLowerCase();
          return {
            userId: m.id,
            exactCents:
              splitMode === 'EXACT' ? toCents(individualShares[shareKey] || 0) : 0,
            percentageBps: 0,
          };
        });

        await trackbuddyApi.createExpense(targetGroup.groupId, {
          paidById: payerId,
          title: billTitle.trim(),
          description: '',
          amountCents: billTotalCents,
          category: 'General',
          splitType: splitMode,
          date: new Date().toISOString().slice(0, 10),
          participants,
        });
        navigate(`/groups/${targetGroup.groupId}`);
        return;
      }

      if (startSplitAfter) {
        navigate(`/expenses/new?groupId=${targetGroup.groupId}&splitType=${splitMode}`);
      } else {
        navigate(`/groups/${targetGroup.groupId}`);
      }
    } catch (err) {
      if (targetGroup) {
        setError(
          `Group "${name.trim()}" was created, but adding the initial bill failed: ${err.message || 'Unknown error'}. Adjust the bill below and retry without creating a duplicate group.`
        );
      } else {
        setError(err.message || 'Unable to create group.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Create Group"
        subtitle="Organize shared expenses for a trip, apartment, event, or friend circle."
        actions={
          <Link
            to="/groups"
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Groups
          </Link>
        }
      />

      <ErrorBanner message={error} />

      {createdGroup && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border bg-brand-soft px-4 py-3 text-xs text-charcoal"
        >
          <span>
            Group <strong>{name.trim()}</strong> is already saved. Retry adding the initial bill
            below, or open the group now.
          </span>
          <Link
            to={`/groups/${createdGroup.groupId}`}
            className="font-semibold text-brand-hover underline"
          >
            Open Group →
          </Link>
        </div>
      )}

      <form
        onSubmit={(e) => handleCreate(e)}
        noValidate
        className="space-y-6 rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs"
      >
        <fieldset disabled={Boolean(createdGroup)} className="space-y-6 disabled:opacity-75">
          <legend className="visually-hidden">Group details</legend>
          <div>
            <label htmlFor="group-name" className="block text-sm font-semibold text-charcoal">
              Group Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="group-name"
              name="name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Goa Winter Escape"
              className="tb-input mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
            />
            <p className="tb-error-msg mt-1 text-xs text-negative">
              Enter a group name (at least 2 characters).
            </p>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-charcoal">Group Category</legend>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {CATEGORIES.map((cat) => (
                <label
                  key={cat}
                  className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                    category === cat
                      ? 'border-brand bg-brand-soft text-brand-hover'
                      : 'border-border-subtle bg-canvas text-charcoal-muted hover:bg-surface-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="category"
                    value={cat}
                    checked={category === cat}
                    onChange={() => setCategory(cat)}
                    className="visually-hidden"
                  />
                  {cat}
                </label>
              ))}
            </div>
          </fieldset>

          {/* Split Mode Prompt: Equal vs Individual */}
          <fieldset>
            <legend className="text-sm font-semibold text-charcoal">
              How do you want to split bills?
            </legend>
            <p className="mt-0.5 text-xs text-charcoal-soft">
              Choose Equal Splits or Individual Splits as your default split workflow for this group.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                  splitMode === 'EQUAL'
                    ? 'border-brand bg-brand-soft'
                    : 'border-border-subtle bg-canvas hover:bg-surface-muted'
                }`}
              >
                <input
                  type="radio"
                  name="splitMode"
                  value="EQUAL"
                  checked={splitMode === 'EQUAL'}
                  onChange={() => setSplitMode('EQUAL')}
                  className="visually-hidden"
                />
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    splitMode === 'EQUAL'
                      ? 'bg-brand text-white'
                      : 'bg-surface-muted text-charcoal-muted'
                  }`}
                >
                  <Equal className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block text-sm font-bold text-charcoal">Equal Splits</span>
                  <span className="mt-0.5 block text-xs text-charcoal-muted">
                    Divide shared bills evenly across all included members.
                  </span>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                  splitMode === 'EXACT'
                    ? 'border-brand bg-brand-soft'
                    : 'border-border-subtle bg-canvas hover:bg-surface-muted'
                }`}
              >
                <input
                  type="radio"
                  name="splitMode"
                  value="EXACT"
                  checked={splitMode === 'EXACT'}
                  onChange={() => setSplitMode('EXACT')}
                  className="visually-hidden"
                />
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    splitMode === 'EXACT'
                      ? 'bg-brand text-white'
                      : 'bg-surface-muted text-charcoal-muted'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block text-sm font-bold text-charcoal">Individual Splits</span>
                  <span className="mt-0.5 block text-xs text-charcoal-muted">
                    Assign custom amounts or percentages per individual member.
                  </span>
                </div>
              </label>
            </div>
          </fieldset>

          <div>
            <label htmlFor="group-budget" className="block text-sm font-semibold text-charcoal">
              Group Budget <span className="font-normal text-charcoal-soft">(Optional)</span>
            </label>
            <span className="mt-0.5 block text-xs text-charcoal-soft">
              Track total trip, event, or monthly flat spending against a shared target.
            </span>
            <input
              id="group-budget"
              name="budget"
              type="number"
              step="0.01"
              min="0"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder="e.g., 1500.00"
              className="money-figure mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="member-email" className="block text-sm font-semibold text-charcoal">
              Add Registered Members (Optional)
            </label>
            <span id="member-email-hint" className="mt-0.5 block text-xs text-charcoal-soft">
              Enter a friend&apos;s TrackBuddy email address. You can also add members later.
            </span>
            <div className="mt-2 flex gap-2">
              <input
                id="member-email"
                name="memberEmail"
                type="email"
                aria-describedby="member-email-hint"
                value={memberEmailInput}
                onChange={(e) => setMemberEmailInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addEmail();
                  }
                }}
                placeholder="friend@example.com"
                className="flex-1 rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
              />
              <button
                type="button"
                onClick={addEmail}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-muted px-4 py-2 text-sm font-semibold text-charcoal hover:bg-border-subtle"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-hover">
                {user?.name || 'You'} (Admin)
              </span>
              {memberEmails.map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1 text-xs font-semibold text-charcoal"
                >
                  {email}
                  {!createdGroup && (
                    <button
                      type="button"
                      onClick={() => removeEmail(email)}
                      aria-label={`Remove ${email}`}
                      className="text-charcoal-soft hover:text-negative"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </fieldset>

        {/* Optional Initial Bill Right During Group Setup */}
        <div className="rounded-xl border border-border-subtle bg-canvas p-4">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <span className="block text-sm font-semibold text-charcoal">
                Add initial bill right now (Optional)
              </span>
              <span className="block text-xs text-charcoal-soft">
                Log your first {splitMode === 'EQUAL' ? 'equal split' : 'individual split'} bill as
                part of creating this group.
              </span>
            </div>
            <input
              type="checkbox"
              checked={includeFirstBill}
              onChange={(e) => setIncludeFirstBill(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
          </label>

          {includeFirstBill && (
            <div className="mt-4 space-y-4 border-t border-border-subtle pt-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="init-bill-title" className="block text-xs font-semibold text-charcoal">
                    Bill Title
                  </label>
                  <input
                    id="init-bill-title"
                    type="text"
                    value={billTitle}
                    onChange={(e) => setBillTitle(e.target.value)}
                    placeholder="e.g., Hotel Booking or Dinner"
                    className="mt-1 w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="init-bill-amount" className="block text-xs font-semibold text-charcoal">
                    Amount ({currency})
                  </label>
                  <input
                    id="init-bill-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                    placeholder="0.00"
                    className="money-figure mt-1 w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm font-bold text-charcoal outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="init-bill-payer" className="block text-xs font-semibold text-charcoal">
                  Who Paid
                </label>
                <select
                  id="init-bill-payer"
                  value={billPaidBy}
                  onChange={(e) => setBillPaidBy(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm text-charcoal outline-none focus:border-brand"
                >
                  <option value="SELF">{user?.name || 'You'} (Creator)</option>
                  {memberEmails.map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
              </div>

              {splitMode === 'EXACT' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-charcoal">Individual member shares</span>
                    <span
                      className={`money-figure font-semibold ${
                        individualSumCents === billTotalCents ? 'text-positive' : 'text-negative'
                      }`}
                    >
                      Allocated: {formatCents(individualSumCents, currency)} /{' '}
                      {formatCents(billTotalCents, currency)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2">
                      <span className="text-xs font-medium text-charcoal">
                        {user?.name || 'You'} (Creator)
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        aria-label={`Initial share for ${user?.name || 'You'}`}
                        value={individualShares.SELF ?? ''}
                        onChange={(e) =>
                          setIndividualShares((prev) => ({ ...prev, SELF: e.target.value }))
                        }
                        placeholder="0.00"
                        className="money-figure w-28 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-right text-xs text-charcoal outline-none focus:border-brand"
                      />
                    </div>
                    {memberEmails.map((em) => (
                      <div
                        key={em}
                        className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2"
                      >
                        <span className="text-xs font-medium text-charcoal">{em}</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Initial share for ${em}`}
                          value={individualShares[em] ?? ''}
                          onChange={(e) =>
                            setIndividualShares((prev) => ({ ...prev, [em]: e.target.value }))
                          }
                          placeholder="0.00"
                          className="money-figure w-28 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-right text-xs text-charcoal outline-none focus:border-brand"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-border-subtle pt-4">
          <Link
            to="/groups"
            className="rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            Cancel
          </Link>
          {!includeFirstBill && (
            <button
              type="button"
              disabled={submitting}
              onClick={(e) => handleCreate(e, { startSplitAfter: true })}
              className="inline-flex items-center gap-2 rounded-xl border border-brand-border bg-brand-soft px-4 py-2.5 text-sm font-semibold text-brand-hover hover:bg-brand-border/40 disabled:opacity-60"
            >
              Create &amp; Add First Split
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {submitting
              ? 'Saving...'
              : createdGroup
                ? includeFirstBill
                  ? 'Retry Initial Bill'
                  : 'Open Created Group'
                : includeFirstBill
                  ? 'Create Group & Split'
                  : 'Create Group'}
          </button>
        </div>
      </form>
    </div>
  );
}
