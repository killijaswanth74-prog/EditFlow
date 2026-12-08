import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, LoaderCircle, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { getRememberMePreference } from '../lib/supabase.ts';
import { AuthLayout, EMAIL_REGEX, navigatePath } from '../components/AuthLayout.tsx';
import { Button } from '../components/ui.tsx';

export function LoginPage({
  onNavigate,
  flashMessage,
}: {
  onNavigate: (path: string) => void;
  flashMessage?: string | null;
}) {
  const { isConfigured, signInWithEmail, linkError, linkSuccess, clearLinkMessages } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => getRememberMePreference());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerify, setNeedsVerify] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    clearLinkMessages();
    setError(null);
    setNeedsVerify(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signInWithEmail(trimmedEmail, password, rememberMe);
      if (!result.ok) {
        setError(result.error || 'Could not sign in. Please try again.');
        if (result.needsVerification) {
          setNeedsVerify(true);
        }
        return;
      }
      navigatePath('/', onNavigate);
    } finally {
      setSubmitting(false);
    }
  }

  const displayedSuccess = flashMessage || linkSuccess;
  const displayedError = error || linkError;

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your EditFlow AI workspace to manage AI staff, projects, and agency finances."
      showSetupNotice={!isConfigured}
    >
      {displayedSuccess && (
        <div className="auth-alert auth-alert-success" role="status">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>{displayedSuccess}</span>
        </div>
      )}

      {displayedError && (
        <div className="login-alert" role="alert">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1.5">
            <span>{displayedError}</span>
            {needsVerify && (
              <button
                type="button"
                className="auth-inline-action"
                onClick={() => navigatePath('/verify-email', onNavigate)}
              >
                Go to email verification →
              </button>
            )}
          </div>
        </div>
      )}

      <form className="auth-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <label>
          Email address
          <div className="auth-input-wrap">
            <Mail size={15} className="auth-input-icon" />
            <input
              type="email"
              autoComplete="email"
              placeholder="name@agency.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
        </label>

        <label>
          <span className="auth-label-row">
            <span>Password</span>
            <a
              href="/forgot-password"
              className="auth-link"
              onClick={(e) => {
                e.preventDefault();
                clearLinkMessages();
                navigatePath('/forgot-password', onNavigate);
              }}
            >
              Forgot password?
            </a>
          </span>
          <div className="auth-input-wrap">
            <Lock size={15} className="auth-input-icon" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
            <button
              type="button"
              className="auth-eye-btn"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </label>

        <label className="auth-checkbox-row">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            disabled={submitting}
          />
          <span>Remember me on this device</span>
        </label>

        <Button
          type="submit"
          className="auth-submit-btn"
          disabled={submitting}
        >
          {submitting && <LoaderCircle size={15} className="animate-spin" />}
          <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
        </Button>
      </form>

      <div className="auth-footer-links">
        <span>Don&apos;t have an account?</span>{' '}
        <a
          href="/register"
          className="auth-link"
          onClick={(e) => {
            e.preventDefault();
            clearLinkMessages();
            navigatePath('/register', onNavigate);
          }}
        >
          Create Account
        </a>
      </div>
    </AuthLayout>
  );
}
