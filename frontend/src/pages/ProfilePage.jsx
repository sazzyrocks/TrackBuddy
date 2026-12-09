import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, LogOut, Save } from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD'];

export function ProfilePage() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [defaultCurrency, setDefaultCurrency] = useState(user?.defaultCurrency || 'USD');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await trackbuddyApi.updateProfile({
        name: name.trim(),
        defaultCurrency,
      });
      updateUser(res.user);
      setSavedMsg('Profile preferences saved.');
    } catch (err) {
      setError(err.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    logout();
    navigate('/auth');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Profile & Settings"
        subtitle="Manage your TrackBuddy identity and display currency."
      />

      <ErrorBanner message={error} />

      {savedMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-positive-soft px-4 py-3 text-sm font-medium text-positive"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs"
      >
        <div className="flex items-center gap-4 border-b border-border-subtle pb-5">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-charcoal text-lg font-bold text-white">
            {user?.initials || 'TB'}
          </span>
          <div>
            <p className="font-display text-lg font-bold text-charcoal">{user?.name}</p>
            <p className="text-sm text-charcoal-muted">{user?.email}</p>
          </div>
        </div>

        <div>
          <label htmlFor="profile-name" className="block text-sm font-semibold text-charcoal">
            Display Name
          </label>
          <input
            id="profile-name"
            name="name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
          />
        </div>

        <div>
          <label htmlFor="profile-email" className="block text-sm font-semibold text-charcoal">
            Email Address
          </label>
          <input
            id="profile-email"
            type="email"
            disabled
            value={user?.email || ''}
            className="mt-1.5 w-full rounded-xl border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-sm text-charcoal-muted"
          />
        </div>

        <div>
          <label htmlFor="profile-currency" className="block text-sm font-semibold text-charcoal">
            Default Currency
          </label>
          <select
            id="profile-currency"
            name="defaultCurrency"
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
          >
            {CURRENCIES.map((cur) => (
              <option key={cur} value={cur}>
                {cur}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-negative-soft px-4 py-2 text-sm font-semibold text-negative hover:bg-red-100"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
