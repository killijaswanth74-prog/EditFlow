import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  LoaderCircle,
  Mail,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { AuthLayout, EMAIL_REGEX, navigatePath } from '../components/AuthLayout.tsx';
import { Button } from '../components/ui.tsx';

export function VerifyEmailPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const {
    user,
    isConfigured,
    pendingVerificationEmail,
    linkError,
    linkSuccess,
    clearLinkMessages,
    resendVerificationEmail,
    signOut,
  } = useAuth();

  const [emailInput, setEmailInput] = useState(
    () => pendingVerificationEmail || user?.email || ''
  );
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (pendingVerificationEmail) {
      setEmailInput(pendingVerificationEmail);
    } else if (user?.email) {
      setEmailInput(user.email);
    }
  }, [pendingVerificationEmail, user?.email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function handleResend(e: React.FormEvent) {
    e.preventDefault();
    if (resending || cooldown > 0) return;
    clearLinkMessages();
    setStatusError(null);
    setStatusSuccess(null);

    const clean = emailInput.trim();
    if (!clean || !EMAIL_REGEX.test(clean)) {
      setStatusError('Enter the email address you registered with to resend the link.');
      return;
    }

    setResending(true);
    try {
      const result = await resendVerificationEmail(clean);
      if (!result.ok) {
        setStatusError(result.error || 'Could not resend verification email.');
        return;
      }
      setStatusSuccess(result.message || 'Verification email resent.');
      setCooldown(30);
    } finally {
      setResending(false);
    }
  }

  const isVerified = Boolean(user?.emailVerified);

  if (isVerified) {
    return (
      <AuthLayout
        title="Email verified"
        subtitle="Your email address has been confirmed and your workspace is ready."
      >
        <div className="auth-alert auth-alert-success" role="status">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>
            {linkSuccess || 'Your email address is verified.'} Signed in as{' '}
            <strong>{user?.email}</strong>.
          </span>
        </div>

        <Button
          type="button"
          className="auth-submit-btn mt-4"
          onClick={() => navigatePath('/', onNavigate)}
        >
          Continue to Dashboard
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Confirm your email address to activate your EditFlow AI account."
      showSetupNotice={!isConfigured}
    >
      <div className="verify-email-banner">
        <MailCheck size={20} className="text-[var(--primary)] shrink-0" />
        <div>
          <strong>Check your inbox</strong>
          <p>
            {emailInput
              ? `We sent a verification link to ${emailInput}. Click the link inside the email to activate your account.`
              : 'Click the verification link sent to your registered email address to activate your account.'}
          </p>
        </div>
      </div>

      {(statusSuccess || linkSuccess) && (
        <div className="auth-alert auth-alert-success" role="status">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>{statusSuccess || linkSuccess}</span>
        </div>
      )}

      {(statusError || linkError) && (
        <div className="login-alert" role="alert">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{statusError || linkError}</span>
        </div>
      )}

      <form className="auth-form" onSubmit={(e) => void handleResend(e)} noValidate>
        <label>
          Registered email address
          <div className="auth-input-wrap">
            <Mail size={15} className="auth-input-icon" />
            <input
              type="email"
              placeholder="name@agency.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              disabled={resending}
              required
            />
          </div>
        </label>

        <Button
          type="submit"
          variant="outline"
          className="auth-submit-btn"
          disabled={resending || cooldown > 0}
        >
          {resending ? (
            <LoaderCircle size={15} className="animate-spin" />
          ) : (
            <RefreshCw size={14} />
          )}
          <span>
            {resending
              ? 'Sending verification email…'
              : cooldown > 0
                ? `Resend available in ${cooldown}s`
                : 'Resend Verification Email'}
          </span>
        </Button>
      </form>

      <p className="auth-helper-note">
        Didn&apos;t see the email? Check your spam or promotions folder, or verify the address
        above and resend.
      </p>

      <div className="auth-footer-links">
        <button
          type="button"
          className="auth-link inline-flex items-center gap-1.5"
          onClick={() => {
            clearLinkMessages();
            if (user) {
              void signOut().then(() => navigatePath('/login', onNavigate));
            } else {
              navigatePath('/login', onNavigate);
            }
          }}
        >
          <ArrowLeft size={13} />
          <span>Back to Sign In</span>
        </button>
      </div>
    </AuthLayout>
  );
}
