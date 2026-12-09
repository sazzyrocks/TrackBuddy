import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ReceiptText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner } from '../components/ui/ErrorBanner';

export function AuthPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'forgot'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('aarav@trackbuddy.app');
  const [password, setPassword] = useState('TrackBuddy!2026');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const syncFieldAria = (input) => {
    if (!input) return;
    const isInvalid = input.matches(':user-invalid');
    input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.querySelectorAll('input').forEach(syncFieldAria);
      form.reportValidity();
      return;
    }

    setError('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        await new Promise((r) => setTimeout(r, 250));
        setResetSent(true);
      } else if (mode === 'signup') {
        await signup({ name, email, password });
        navigate('/');
      } else {
        await login({ email, password });
        navigate('/');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-border-subtle bg-surface shadow-sm lg:grid-cols-5">
        {/* Brand panel */}
        <div className="flex flex-col justify-between bg-charcoal p-8 text-white lg:col-span-2">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white">
                <ReceiptText className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-xl font-bold">TrackBuddy</span>
            </div>
            <h1 className="font-display mt-8 text-2xl font-bold leading-snug text-white">
              Every expense. Every friend. Every balance — sorted.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Record shared bills in seconds, split equally or by custom shares, and settle up with
              the minimum number of transfers.
            </p>
          </div>

          <div className="mt-8 rounded-2xl border border-zinc-700 bg-zinc-900/70 p-4 text-xs text-zinc-300">
            <p className="font-semibold text-brand">Demo Mode Active</p>
            <p className="mt-1">
              Pre-filled credentials let you explore the dashboard immediately before connecting the
              C++ MySQL backend.
            </p>
          </div>
        </div>

        {/* Auth form panel */}
        <div className="p-6 sm:p-10 lg:col-span-3">
          <div className="mb-6 flex gap-2 rounded-xl bg-surface-muted p-1">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'signup', label: 'Create Account' },
              { id: 'forgot', label: 'Reset Password' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError('');
                  setResetSent(false);
                }}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  mode === tab.id
                    ? 'bg-surface text-charcoal shadow-xs'
                    : 'text-charcoal-muted hover:text-charcoal'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <ErrorBanner message={error} />

          {resetSent ? (
            <div className="rounded-2xl border border-emerald-200 bg-positive-soft p-5 text-sm text-positive">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Reset link queued
              </div>
              <p className="mt-1.5 text-charcoal-muted">
                If an account exists for <strong className="text-charcoal">{email}</strong>, a
                password reset link has been sent.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-semibold text-charcoal">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={(e) => syncFieldAria(e.target)}
                    aria-invalid="false"
                    placeholder="Aarav Mehta"
                    className="tb-input mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
                  />
                  <p id="name-error" className="tb-error-msg mt-1 text-xs text-negative">
                    Please enter your full name (at least 2 characters).
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-semibold text-charcoal">
                  Email Address
                </label>
                <span id="email-hint" className="mt-0.5 block text-xs text-charcoal-soft">
                  Format: you@example.com
                </span>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  aria-describedby="email-hint"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={(e) => syncFieldAria(e.target)}
                  aria-invalid="false"
                  className="tb-input mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
                />
                <p id="email-error" className="tb-error-msg mt-1 text-xs text-negative">
                  Enter a valid email address in the format you@example.com.
                </p>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-semibold text-charcoal"
                  >
                    Password
                  </label>
                  {mode === 'signup' && (
                    <span id="password-hint" className="mt-0.5 block text-xs text-charcoal-soft">
                      Minimum 8 characters.
                    </span>
                  )}
                  <input
                    id="auth-password"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    aria-describedby={mode === 'signup' ? 'password-hint' : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={(e) => syncFieldAria(e.target)}
                    aria-invalid="false"
                    className="tb-input mt-1.5 w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-brand"
                  />
                  <p id="password-error" className="tb-error-msg mt-1 text-xs text-negative">
                    Password must be at least 8 characters.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                <span>
                  {loading
                    ? 'Please wait...'
                    : mode === 'signup'
                      ? 'Create TrackBuddy Account'
                      : mode === 'forgot'
                        ? 'Send Reset Instructions'
                        : 'Sign In to Dashboard'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
