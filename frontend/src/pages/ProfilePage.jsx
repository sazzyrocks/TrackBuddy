import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, LogOut, Save } from 'lucide-react';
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
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState('');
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

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setPwSaving(true);
    setError('');
    setPwMessage('');
    try {
      await trackbuddyApi.updatePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPwMessage('Password updated successfully.');
    } catch (err) {
      setError(err.message || 'Unable to update password.');
    } finally {
      setPwSaving(false);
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
          className="flex items-center gap-2 rounded-2xl border border-positive/25 bg-positive-soft px-4 py-3 text-sm font-medium text-positive"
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
            className="inline-flex items-center gap-2 rounded-xl border border-negative/25 bg-negative-soft px-4 py-2 text-sm font-semibold text-negative hover:bg-negative/15"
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

      <form
        onSubmit={handlePasswordChange}
        className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs"
      >
        <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
          <KeyRound className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-charcoal">Change Password</h2>
        </div>

        {pwMessage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-positive/25 bg-positive-soft px-3.5 py-2.5 text-xs font-medium text-positive"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{pwMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="current-pw" className="block text-sm font-semibold text-charcoal">
              Current Password
            </label>
            <input
              id="current-pw"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-sm font-semibold text-charcoal">
              New Password (8+ chars)
            </label>
            <input
              id="new-pw"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center gap-2 rounded-xl bg-charcoal px-5 py-2 text-sm font-semibold text-white hover:bg-charcoal/90 disabled:opacity-60"
          >
            {pwSaving ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
