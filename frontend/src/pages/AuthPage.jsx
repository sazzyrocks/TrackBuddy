import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ReceiptText,
  User,
  Wallet,
} from 'lucide-react';
import { trackbuddyApi } from '../api/trackbuddyApi';
import { useAuth } from '../context/AuthContext';
import { toCents } from '../utils/money';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const DEMO_RAW_ENTRIES = [
  { id: 'exp-1', title: 'Alfama Loft Deposit', payer: 'Nadia Okafor', split: 'Equal · 4 ways', amount: '$640.00' },
  { id: 'exp-2', title: 'Sintra Rail & Trams', payer: 'Karan Kulkarni', split: 'Exact shares', amount: '$148.40' },
  { id: 'exp-3', title: 'Mercado da Ribeira', payer: 'Nadia Okafor', split: 'Excluded Toby', amount: '$214.80' },
  { id: 'exp-4', title: 'Airport Transfer', payer: 'Karan Kulkarni', split: 'Percentage', amount: '$281.40' },
];

const DEMO_TRANSFERS = [
  { id: 'tx-1', from: 'Toby Jenkins', to: 'Karan Kulkarni', reason: 'Rail + Airport share', amount: '$142.35' },
  { id: 'tx-2', from: 'Samira Haddad', to: 'Nadia Okafor', reason: 'Loft + Dinner balance', amount: '$67.80' },
];

const syncFieldAria = (input) => {
  if (!input) return;
  const invalid = !input.checkValidity();
  if (invalid) {
    input.setAttribute('aria-invalid', 'true');
    input.classList.add('user-invalid-fallback');
  } else {
    input.removeAttribute('aria-invalid');
    input.classList.remove('user-invalid-fallback');
  }
};

export function AuthPage() {
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'forgot'
  const [ledgerTab, setLedgerTab] = useState('settled'); // 'raw' | 'settled'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [resetSent, setResetSent] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  const settledTabRef = useRef(null);
  const rawTabRef = useRef(null);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError(null);
    setResetSent(false);
    setResetComplete(false);
    setResetToken('');
    setResetNewPassword('');
    setShowPassword(false);
    setShowResetPassword(false);
  };

  const handleLedgerTabKeyDown = (event) => {
    const order = ['settled', 'raw'];
    const refs = { settled: settledTabRef, raw: rawTabRef };
    const currentIdx = order.indexOf(ledgerTab);
    let nextTab = null;

    if (event.key === 'ArrowRight') {
      nextTab = order[(currentIdx + 1) % order.length];
    } else if (event.key === 'ArrowLeft') {
      nextTab = order[(currentIdx - 1 + order.length) % order.length];
    } else if (event.key === 'Home') {
      nextTab = order[0];
    } else if (event.key === 'End') {
      nextTab = order[order.length - 1];
    }

    if (nextTab) {
      event.preventDefault();
      setLedgerTab(nextTab);
      refs[nextTab].current?.focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const inputs = form.querySelectorAll('input');
      inputs.forEach(syncFieldAria);
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setLoading(true);
    try {
      if (mode === 'forgot') {
        await trackbuddyApi.forgotPassword(email.trim());
        setResetSent(true);
        setResetComplete(false);
      } else if (mode === 'signup') {
        const trimmedBudget = budgetInput.trim();
        const monthlyBudgetCents = trimmedBudget ? toCents(trimmedBudget) : 0;
        if (monthlyBudgetCents < 0) {
          throw new Error('Monthly budget must be zero or greater.');
        }
        await signup({
          name: name.trim(),
          email: email.trim(),
          password,
          monthlyBudgetCents,
        });
        navigate('/', { replace: true });
      } else {
        await login({ email: email.trim(), password });
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const inputs = form.querySelectorAll('input');
      inputs.forEach(syncFieldAria);
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setLoading(true);
    try {
      await trackbuddyApi.resetPassword({
        email: email.trim(),
        token: resetToken.trim(),
        newPassword: resetNewPassword,
      });
      setResetComplete(true);
      setPassword('');
    } catch (err) {
      setError(err.message || 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const title =
    mode === 'signup'
      ? 'Create your ledger'
      : mode === 'forgot'
        ? 'Reset password'
        : 'Welcome back';

  const subtitle =
    mode === 'signup'
      ? 'Start tracking shared expenses, multi-way splits, and net settlements.'
      : mode === 'forgot'
        ? 'Generate a one-time recovery token and set a new password.'
        : 'Sign in to view your group balances and record new expenses.';

  return (
    <div className="min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12 bg-canvas text-charcoal">
      {/* Asymmetric Editorial Showcase Rail (Left on desktop, Below on mobile) */}
      <aside className="order-2 lg:order-1 lg:col-span-7 bg-charcoal text-white px-6 py-10 sm:px-10 lg:px-14 lg:py-12 flex flex-col justify-between">
        <div className="tb-rise flex flex-col gap-10 max-w-2xl">
          <div className="hidden lg:flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand flex items-center justify-center text-white shrink-0">
              <ReceiptText className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display font-bold text-lg tracking-tight text-white">
                TrackBuddy
              </span>
              <span className="text-xs font-mono uppercase tracking-wider text-white/75">
                Ledger
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight leading-[1.12] text-white">
              Every expense. Every friend.{' '}
              <span className="text-[#5CE0B3]">Sorted cleanly.</span>
            </h2>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-xl">
              Record shared bills in seconds using equal, exact, or percentage splits—then collapse
              tangled group debts into the minimum possible transfers.
            </p>
          </div>

          {/* Interactive Ledger Specimen (Architectural Hairline Grid) */}
          <div className="border border-white/15 rounded-2xl bg-[#0F1B17] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/15 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-white/75">
                  Trip Ledger · Lisbon Autumn
                </p>
                <p className="text-sm font-semibold text-white mt-0.5">
                  4 members · Total spent{' '}
                  <span className="money-figure text-white">$1,284.60</span>
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Ledger computation view"
                className="inline-flex p-1 rounded-lg bg-[#0A1310] border border-white/15"
              >
                <button
                  ref={settledTabRef}
                  id="tab-settled"
                  type="button"
                  role="tab"
                  aria-selected={ledgerTab === 'settled'}
                  aria-controls="panel-settled"
                  tabIndex={ledgerTab === 'settled' ? 0 : -1}
                  onClick={() => setLedgerTab('settled')}
                  onKeyDown={handleLedgerTabKeyDown}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-150 cursor-pointer active:scale-[0.98] ${ledgerTab === 'settled'
                      ? 'bg-brand text-white'
                      : 'text-white/80 hover:text-white'
                    }`}
                >
                  Min transfers (2)
                </button>
                <button
                  ref={rawTabRef}
                  id="tab-raw"
                  type="button"
                  role="tab"
                  aria-selected={ledgerTab === 'raw'}
                  aria-controls="panel-raw"
                  tabIndex={ledgerTab === 'raw' ? 0 : -1}
                  onClick={() => setLedgerTab('raw')}
                  onKeyDown={handleLedgerTabKeyDown}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-150 cursor-pointer active:scale-[0.98] ${ledgerTab === 'raw'
                      ? 'bg-brand text-white'
                      : 'text-white/80 hover:text-white'
                    }`}
                >
                  Recorded bills (4)
                </button>
              </div>
            </div>

            <div
              id="panel-settled"
              role="tabpanel"
              aria-labelledby="tab-settled"
              tabIndex={0}
              hidden={ledgerTab !== 'settled'}
              className="divide-y divide-white/10"
            >
              <div className="px-5 py-3 flex items-center justify-between text-xs text-white/80 bg-white/[0.03]">
                <span>6 cross-obligations simplified via net cash-flow matching</span>
                <span className="font-mono text-[#5CE0B3]">-66% transfers</span>
              </div>
              {DEMO_TRANSFERS.map((tx) => (
                <div
                  key={tx.id}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-white">
                      <span>{tx.from}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#5CE0B3] shrink-0" aria-hidden="true" />
                      <span>{tx.to}</span>
                    </div>
                    <p className="text-xs text-white/75 mt-0.5">{tx.reason}</p>
                  </div>
                  <span className="money-figure text-sm font-semibold text-[#5CE0B3] shrink-0">
                    {tx.amount}
                  </span>
                </div>
              ))}
              <div className="px-5 py-3.5 flex items-center justify-between text-xs text-white/80">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#5CE0B3]" aria-hidden="true" />
                  Net zero balance verified across all 4 participants
                </span>
                <span className="money-figure text-white/90">2 transfers</span>
              </div>
            </div>

            <div
              id="panel-raw"
              role="tabpanel"
              aria-labelledby="tab-raw"
              tabIndex={0}
              hidden={ledgerTab !== 'raw'}
              className="divide-y divide-white/10"
            >
              {DEMO_RAW_ENTRIES.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.title}</p>
                    <p className="text-xs text-white/75 mt-0.5">
                      Paid by {item.payer} · {item.split}
                    </p>
                  </div>
                  <span className="money-figure text-sm font-semibold text-white shrink-0">
                    {item.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs text-white/75">
          <span>Equal · Exact · Percentage splits with exclusions</span>
          <span className="font-mono text-white/75">Simplified settlements · Clear audit trail</span>
        </div>
      </aside>

      {/* Focused Auth Rail (First on mobile, Right on desktop) */}
      <main className="order-1 lg:order-2 lg:col-span-5 bg-surface border-b lg:border-b-0 lg:border-l border-border-subtle px-6 py-8 sm:px-10 lg:px-12 flex flex-col justify-center">
        <div className="tb-rise w-full max-w-md mx-auto">
          {/* Mobile Brand Mark */}
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <div className="w-9 h-9 rounded-xl bg-brand flex items-center justify-center text-white shrink-0">
              <ReceiptText className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-charcoal">
              TrackBuddy
            </span>
          </div>

          {mode !== 'forgot' ? (
            <div
              role="group"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-canvas border border-border-subtle mb-7"
            >
              <button
                type="button"
                aria-pressed={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`py-2.5 text-sm font-semibold rounded-lg transition-all duration-150 cursor-pointer active:scale-[0.98] ${mode === 'login'
                    ? 'bg-surface text-charcoal shadow-xs border border-border-subtle/70'
                    : 'text-charcoal-muted hover:text-charcoal'
                  }`}
              >
                Sign In
              </button>
              <button
                type="button"
                aria-pressed={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`py-2.5 text-sm font-semibold rounded-lg transition-all duration-150 cursor-pointer active:scale-[0.98] ${mode === 'signup'
                    ? 'bg-surface text-charcoal shadow-xs border border-border-subtle/70'
                    : 'text-charcoal-muted hover:text-charcoal'
                  }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-charcoal-muted hover:text-charcoal mb-7 transition-colors cursor-pointer active:scale-[0.98]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Sign In
            </button>
          )}

          <header className="mb-7">
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-charcoal">
              {title}
            </h1>
            <p className="text-sm text-charcoal-muted mt-1.5 leading-relaxed">{subtitle}</p>
          </header>

          {error && <ErrorBanner message={error} />}

          {mode === 'forgot' && resetComplete ? (
            <div className="rounded-xl border border-positive/25 bg-positive-soft p-5 space-y-3">
              <p className="text-sm font-semibold text-positive">Password updated</p>
              <p className="text-sm text-charcoal-muted leading-relaxed">
                Your password for <strong className="text-charcoal">{email}</strong> has been
                updated. You can now sign in with your new password.
              </p>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-sm font-semibold text-brand hover:text-brand-hover transition-colors cursor-pointer"
              >
                Return to sign in
              </button>
            </div>
          ) : mode === 'forgot' && resetSent ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-brand-border bg-brand-soft/60 p-4 space-y-2">
                <p className="text-sm font-semibold text-charcoal">Local recovery mode</p>
                <p className="text-xs text-charcoal-muted leading-relaxed">
                  If an account exists for <strong className="text-charcoal">{email}</strong>, a
                  one-time reset token was printed to the local TrackBuddy server console. Enter
                  that token and your new password below.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setResetSent(false);
                    setError(null);
                  }}
                  className="text-xs font-semibold text-brand hover:text-brand-hover transition-colors cursor-pointer"
                >
                  Request a new token
                </button>
              </div>

              <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
                <div className="tb-field flex flex-col gap-2">
                  <label htmlFor="reset-email" className="text-sm font-medium text-charcoal">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        syncFieldAria(e.currentTarget);
                      }}
                      onBlur={(e) => syncFieldAria(e.currentTarget)}
                      aria-describedby="reset-email-err"
                      placeholder="you@domain.com"
                      className="tb-input w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                  <p id="reset-email-err" className="tb-error-msg text-xs text-negative">
                    Enter a valid email address.
                  </p>
                </div>

                <div className="tb-field flex flex-col gap-2">
                  <label htmlFor="reset-token" className="text-sm font-medium text-charcoal">
                    One-Time Reset Token
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="reset-token"
                      type="text"
                      required
                      minLength={8}
                      autoComplete="one-time-code"
                      value={resetToken}
                      onChange={(e) => {
                        setResetToken(e.target.value);
                        syncFieldAria(e.currentTarget);
                      }}
                      onBlur={(e) => syncFieldAria(e.currentTarget)}
                      aria-describedby="reset-token-err"
                      placeholder="Paste token from server console"
                      className="tb-input font-mono w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft placeholder:font-sans focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                  <p id="reset-token-err" className="tb-error-msg text-xs text-negative">
                    Enter the one-time reset token.
                  </p>
                </div>

                <div className="tb-field flex flex-col gap-2">
                  <label htmlFor="reset-new-password" className="text-sm font-medium text-charcoal">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="reset-new-password"
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={resetNewPassword}
                      onChange={(e) => {
                        setResetNewPassword(e.target.value);
                        syncFieldAria(e.currentTarget);
                      }}
                      onBlur={(e) => syncFieldAria(e.currentTarget)}
                      aria-describedby="reset-password-err"
                      placeholder="At least 8 characters"
                      className="tb-input w-full pl-10 pr-11 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft focus:outline-none focus:border-brand transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      aria-pressed={showResetPassword}
                      aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-charcoal-soft hover:text-charcoal hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      {showResetPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p id="reset-password-err" className="tb-error-msg text-xs text-negative">
                    Password must be at least 8 characters.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-1 py-3 px-4 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] cursor-pointer"
                >
                  {loading ? 'Resetting password...' : 'Update Password'}
                  {!loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {mode === 'signup' && (
                <div className="tb-field flex flex-col gap-2">
                  <label htmlFor="auth-name" className="text-sm font-medium text-charcoal">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        syncFieldAria(e.currentTarget);
                      }}
                      onBlur={(e) => syncFieldAria(e.currentTarget)}
                      aria-describedby="auth-name-err"
                      placeholder="Nadia Okafor"
                      className="tb-input w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                  <p id="auth-name-err" className="tb-error-msg text-xs text-negative">
                    Enter your name (at least 2 characters).
                  </p>
                </div>
              )}

              <div className="tb-field flex flex-col gap-2">
                <label htmlFor="auth-email" className="text-sm font-medium text-charcoal">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      syncFieldAria(e.currentTarget);
                    }}
                    onBlur={(e) => syncFieldAria(e.currentTarget)}
                    aria-describedby="auth-email-err"
                    placeholder="you@domain.com"
                    className="tb-input w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft focus:outline-none focus:border-brand transition-colors"
                  />
                </div>
                <p id="auth-email-err" className="tb-error-msg text-xs text-negative">
                  Enter a valid email address.
                </p>
              </div>

              {mode !== 'forgot' && (
                <div className="tb-field flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="text-sm font-medium text-charcoal">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-medium text-charcoal-muted hover:text-brand transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        syncFieldAria(e.currentTarget);
                      }}
                      onBlur={(e) => syncFieldAria(e.currentTarget)}
                      aria-describedby="auth-password-err"
                      placeholder="At least 8 characters"
                      className="tb-input w-full pl-10 pr-11 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft focus:outline-none focus:border-brand transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-charcoal-soft hover:text-charcoal hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p id="auth-password-err" className="tb-error-msg text-xs text-negative">
                    Password must be at least 8 characters.
                  </p>
                </div>
              )}

              {mode === 'signup' && (
                <div className="tb-field flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-budget" className="text-sm font-medium text-charcoal">
                      Monthly Budget
                    </label>
                    <span className="text-xs text-charcoal-soft">Optional</span>
                  </div>
                  <div className="relative">
                    <Wallet className="w-4 h-4 text-charcoal-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id="auth-budget"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={budgetInput}
                      onChange={(e) => {
                        setBudgetInput(e.target.value);
                        syncFieldAria(e.currentTarget);
                      }}
                      onBlur={(e) => syncFieldAria(e.currentTarget)}
                      aria-describedby="auth-budget-hint"
                      placeholder="1200.00"
                      className="tb-input money-figure w-full pl-10 pr-14 py-2.5 rounded-xl border border-border-subtle bg-surface text-sm text-charcoal placeholder:text-charcoal-soft focus:outline-none focus:border-brand transition-colors"
                    />
                    <span className="text-xs font-mono text-charcoal-soft absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      USD
                    </span>
                  </div>
                  <p id="auth-budget-hint" className="text-xs text-charcoal-soft">
                    Used to track your monthly spending pace on the dashboard.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 py-3 px-4 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] cursor-pointer"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'signup'
                    ? 'Create Account'
                    : mode === 'forgot'
                      ? 'Generate Reset Token'
                      : 'Sign In'}
                {!loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>

              {mode === 'forgot' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setResetSent(true);
                    }}
                    className="text-xs font-medium text-charcoal-muted hover:text-brand transition-colors cursor-pointer"
                  >
                    Already have a reset token? Enter it here
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default AuthPage;
