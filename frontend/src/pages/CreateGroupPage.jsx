import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, UserPlus, X } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { toCents } from '../utils/money';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const CATEGORIES = ['Trips', 'Home', 'Friends', 'Events'];

export function CreateGroupPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Trips');
  const [budgetInput, setBudgetInput] = useState('');
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [memberEmails, setMemberEmails] = useState([]);
  const [submitting, setSubmitting] = useState(false);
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
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await trackbuddyApi.createGroup({
        name: name.trim(),
        category,
        budgetCents: budgetInput.trim() ? toCents(budgetInput) : 0,
        memberEmails,
      });
      navigate(`/groups/${res.group.id}`);
    } catch (err) {
      setError(err.message || 'Unable to create group.');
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

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs"
      >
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-muted px-4 py-2 text-sm font-semibold text-charcoal hover:bg-zinc-200"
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
                <button
                  type="button"
                  onClick={() => removeEmail(email)}
                  aria-label={`Remove ${email}`}
                  className="text-charcoal-soft hover:text-negative"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-border-subtle pt-4">
          <Link
            to="/groups"
            className="rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-semibold text-charcoal hover:bg-surface-muted"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Creating...' : 'Create Group'}
          </button>
        </div>
      </form>
    </div>
  );
}
