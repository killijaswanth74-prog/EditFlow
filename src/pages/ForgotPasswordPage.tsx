import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, LoaderCircle, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { AuthLayout, EMAIL_REGEX, navigatePath } from '../components/AuthLayout.tsx';
import { Button } from '../components/ui.tsx';

export function ForgotPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { isConfigured, sendPasswordResetEmail, clearLinkMessages } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    clearLinkMessages();
    setError(null);
    setSentMessage(null);

    const clean = email.trim();
    if (!clean || !EMAIL_REGEX.test(clean)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await sendPasswordResetEmail(clean);
      if (!result.ok) {
        setError(result.error || 'Could not send password recovery email.');
        return;
      }
      setSentMessage(
        result.message ||
          `We sent password reset instructions to ${clean}. Check your inbox to continue.`
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your registered email address and we'll send you a secure link to reset your password."
      showSetupNotice={!isConfigured}
    >
      {sentMessage && (
        <div className="auth-alert auth-alert-success" role="status">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>{sentMessage}</span>
        </div>
      )}

      {error && (
        <div className="login-alert" role="alert">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form className="auth-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <label>
          Registered email address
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

        <Button
          type="submit"
          className="auth-submit-btn"
          disabled={submitting}
        >
          {submitting && <LoaderCircle size={15} className="animate-spin" />}
          <span>{submitting ? 'Sending reset link…' : 'Send Recovery Email'}</span>
        </Button>
      </form>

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
