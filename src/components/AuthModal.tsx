import { useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BrandLogo } from './BrandLogo';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, refreshSession, notify } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const handleDemoLogin = async () => {
    setError('');
    setSubmitting(true);
    try {
      await api.login({
        email: 'demo@umbrellamovie.tv',
        password: 'Umbrella2026!',
      });
      await refreshSession();
      setAuthModalOpen(false);
      notify('Signed in as Alex Mercer (Demo Member).', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'forgot') {
      notify(
        `If ${email || 'that address'} is registered, password reset guidance has been queued.`,
        'info'
      );
      setMode('login');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await api.signup({ email, password, displayName });
        notify('Welcome to Umbrella Movie! Your account is ready.', 'success');
      } else {
        await api.login({ email, password });
        notify('Welcome back to Umbrella Movie.', 'success');
      }
      await refreshSession();
      setAuthModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111827] p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="w-9 h-9 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close sign in dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            {mode === 'login'
              ? 'Sign in to Umbrella Movie'
              : mode === 'signup'
                ? 'Create your free account'
                : 'Reset password'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Sync your watchlist, profiles, and resume playback across screens.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#080B18] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[#FFC400] text-[#080B18]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-[#FFC400] text-[#080B18]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jordan Lee"
                className="w-full h-11 px-3.5 rounded-xl border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500 focus:border-[#FFC400] focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-11 px-3.5 rounded-xl border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500 focus:border-[#FFC400] focus:outline-none"
            />
          </div>

          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="text-xs text-[#FFC400] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full h-11 px-3.5 rounded-xl border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500 focus:border-[#FFC400] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-400 bg-[#E53935]/10 border border-[#E53935]/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Instructions'}
          </button>
        </form>

        {import.meta.env.DEV && (
          <div className="border-t border-white/[0.08] pt-4 space-y-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDemoLogin()}
              className="w-full h-11 rounded-xl border border-white/15 bg-[#080B18] hover:border-[#FFC400]/60 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Continue with Demo Member (Alex - Dev Mode)
            </button>
            <p className="text-[11px] text-center text-slate-400">
              Development test account with sample watchlist and profiles.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
