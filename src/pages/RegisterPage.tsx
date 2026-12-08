import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  AuthLayout,
  EMAIL_REGEX,
  navigatePath,
  validatePasswordStrength,
} from '../components/AuthLayout.tsx';
import { Button } from '../components/ui.tsx';

export function RegisterPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { isConfigured, signUpWithEmail, clearLinkMessages } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const strength = validatePasswordStrength(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    clearLinkMessages();
    setError(null);
    setSuccessMsg(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!strength.isValid) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please verify both fields.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUpWithEmail(cleanName, cleanEmail, password);
      if (!result.ok) {
        setError(result.error || 'Could not create account.');
        return;
      }

      setSuccessMsg(result.message || 'Account created successfully.');
      if (result.needsVerification) {
        navigatePath('/verify-email', onNavigate);
      } else {
        navigatePath('/', onNavigate);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Register with your email address to set up your EditFlow AI agency workspace."
      showSetupNotice={!isConfigured}
    >
      {successMsg && (
        <div className="auth-alert auth-alert-success" role="status">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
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
          Full name
          <div className="auth-input-wrap">
            <User size={15} className="auth-input-icon" />
            <input
              type="text"
              autoComplete="name"
              placeholder="Alex Morgan"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
        </label>

        <label>
          Email address
          <div className="auth-input-wrap">
            <Mail size={15} className="auth-input-icon" />
            <input
              type="email"
              autoComplete="email"
              placeholder="alex@agency.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
        </label>

        <label>
          Password
          <div className="auth-input-wrap">
            <Lock size={15} className="auth-input-icon" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Create a strong password"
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
          Confirm password
          <div className="auth-input-wrap">
            <Lock size={15} className="auth-input-icon" />
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting}
              required
            />
            <button
              type="button"
              className="auth-eye-btn"
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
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
          <span>{submitting ? 'Creating account…' : 'Create Account'}</span>
        </Button>
      </form>

      <div className="auth-footer-links">
        <span>Already have an account?</span>{' '}
        <a
          href="/login"
          className="auth-link"
          onClick={(e) => {
            e.preventDefault();
            clearLinkMessages();
            navigatePath('/login', onNavigate);
          }}
        >
          Sign In
        </a>
      </div>
    </AuthLayout>
  );
}
