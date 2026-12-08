import React, { useState } from 'react';
import { CheckCircle2, Copy, Monitor, Moon, ShieldCheck, Sun, WandSparkles } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button } from './ui.tsx';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PasswordValidation {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  isValid: boolean;
}

export function validatePasswordStrength(password: string): PasswordValidation {
  const minLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    isValid: minLength && hasUpper && hasLower && hasNumber,
  };
}

export function navigatePath(path: string, onNavigate?: (path: string) => void): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  onNavigate?.(path);
}

export function AuthLayout({
  title,
  subtitle,
  children,
  showSetupNotice = false,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  showSetupNotice?: boolean;
}) {
  const { settings, resolvedTheme, cycleTheme } = useWorkspace();
  const [copiedUrl, setCopiedUrl] = useState(false);

  const ThemeIcon =
    settings.theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app-url';

  function copyOrigin() {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(`${originUrl}/**`).then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    });
  }

  return (
    <div className="login-page">
      <div className="login-topbar">
        <a
          href="/login"
          className="login-brand-mini"
          onClick={(e) => {
            e.preventDefault();
            navigatePath('/login');
          }}
        >
          <span className="brand-mark">
            <WandSparkles size={19} />
          </span>
          <span className="login-brand-text">
            EditFlow<span className="login-brand-ai"> AI</span>
          </span>
        </a>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void cycleTheme()}
          aria-label={`Switch theme (current ${settings.theme})`}
          className="gap-2"
        >
          <ThemeIcon size={14} />
          <span className="capitalize">{settings.theme}</span>
        </Button>
      </div>

      <main className="login-container">
        <section className="panel login-card auth-card">
          <div className="login-logo-wrap">
            <span className="brand-mark login-brand-mark">
              <WandSparkles size={24} />
            </span>
          </div>

          <h1>{title}</h1>
          <p className="login-subtitle">{subtitle}</p>

          <div className="auth-card-body">{children}</div>

          {showSetupNotice && (
            <div className="login-setup-box">
              <div className="login-setup-header">
                <ShieldCheck size={15} />
                <strong>Supabase Email Auth Setup Required</strong>
              </div>
              <p>
                Authentication is wired for Supabase Email &amp; Password Auth, but Supabase
                credentials are not configured in this environment yet:
              </p>
              <ol>
                <li>
                  Add <code>VITE_SUPABASE_URL</code> (Project URL) and{' '}
                  <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (Publishable Key) in Secrets.
                </li>
                <li>
                  In Supabase Dashboard under <strong>Authentication → Providers → Email</strong>,
                  ensure <strong>Email</strong> and <strong>Confirm email</strong> are enabled.
                </li>
                <li>
                  In <strong>Authentication → URL Configuration</strong>, add this wildcard
                  redirect URL for verification and password reset links:
                </li>
              </ol>
              <div className="login-callback-row">
                <code>{originUrl}/**</code>
                <button
                  type="button"
                  onClick={copyOrigin}
                  aria-label="Copy redirect URL pattern"
                  className="login-copy-btn"
                >
                  {copiedUrl ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                  {copiedUrl ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="login-footer">
        <span>© 2026 EditFlow AI</span>
        <span>Creative Agency Workspace</span>
      </footer>
    </div>
  );
}
