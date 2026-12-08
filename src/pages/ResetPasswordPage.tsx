import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  AuthLayout,
  navigatePath,
  validatePasswordStrength,
} from '../components/AuthLayout.tsx';
import { Button } from '../components/ui.tsx';

export function ResetPasswordPage({
  onNavigate,
  onResetComplete,
}: {
  onNavigate: (path: string) => void;
  onResetComplete: (message: string) => void;
}) {
  const {
    user,
    isConfigured,
    recoveryReady,
    linkError,
    clearLinkMessages,
    updatePassword,
  } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const strength = validatePasswordStrength(password);
  const canReset = Boolean(recoveryReady || user);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    clearLinkMessages();
    setError(null);
    setSuccessMsg(null);

    if (!strength.isValid) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await updatePassword(password);
      if (!result.ok) {
        setError(result.error || 'Could not update password.');
        return;
      }

      const message =
        result.message || 'Password updated successfully. Please sign in with your new password.';
      setSuccessMsg(message);
      onResetComplete(message);
      navigatePath('/login', onNavigate);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Create a strong new password for your EditFlow AI account."
      showSetupNotice={!isConfigured}
    >
      {successMsg && (
        <div className="auth-alert auth-alert-success" role="status">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {(error || linkError) && (
        <div className="login-alert" role="alert">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{error || linkError}</span>
        </div>
      )}

      {!canReset || linkError ? (
        <div className="flex flex-col gap-3 mt-4">
          <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
            {linkError
              ? 'Your password reset link may have expired or already been used. Request a new recovery email below.'
              : 'Open the password reset link sent to your email address, or request a new link below.'}
          </p>
          <Button
            type="button"
            className="auth-submit-btn"
            onClick={() => {
              clearLinkMessages();
              navigatePath('/forgot-password', onNavigate);
            }}
          >
            Request New Reset Link
          </Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <label>
            New password
            <div className="auth-input-wrap">
              <Lock size={15} className="auth-input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Enter new password"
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

          <div className="password-rules" aria-label="Password requirements">
            <span className={strength.minLength ? 'rule-met' : ''}>
              <Check size={12} /> 8+ characters
            </span>
            <span className={strength.hasUpper ? 'rule-met' : ''}>
              <Check size={12} /> Uppercase letter
            </span>
            <span className={strength.hasLower ? 'rule-met' : ''}>
              <Check size={12} /> Lowercase letter
            </span>
            <span className={strength.hasNumber ? 'rule-met' : ''}>
              <Check size={12} /> Number
            </span>
          </div>

          <label>
            Confirm new password
            <div className="auth-input-wrap">
              <Lock size={15} className="auth-input-icon" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                required
              />
              <button
                type="button"
                className="auth-eye-btn"
                aria-label={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                tabIndex={-1}
              >
                {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          <Button
            type="submit"
            className="auth-submit-btn"
            disabled={submitting}
          >
            {submitting && <LoaderCircle size={15} className="animate-spin" />}
            <span>{submitting ? 'Updating password…' : 'Reset Password'}</span>
          </Button>
        </form>
      )}

      <div className="auth-footer-links">
        <a
          href="/login"
          className="auth-link inline-flex items-center gap-1.5"
          onClick={(e) => {
            e.preventDefault();
            clearLinkMessages();
            navigatePath('/login', onNavigate);
          }}
        >
          <ArrowLeft size={13} />
          <span>Back to Sign In</span>
        </a>
      </div>
    </AuthLayout>
  );
}
