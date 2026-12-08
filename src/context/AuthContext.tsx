import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { EmailOtpType, Session, SupabaseClient } from '@supabase/supabase-js';
import {
  configureSupabaseClient,
  extractUserProfile,
  getSupabaseClient,
  hasSupabaseConfig,
  setRememberMePreference,
  type AuthUserProfile,
} from '../lib/supabase.ts';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsVerification?: boolean;
  message?: string;
}

interface AuthContextValue {
  user: AuthUserProfile | null;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  pendingVerificationEmail: string | null;
  recoveryReady: boolean;
  linkError: string | null;
  linkSuccess: string | null;
  setPendingVerificationEmail: (email: string | null) => void;
  clearLinkMessages: () => void;
  clearRecoveryState: () => void;
  signInWithEmail: (
    email: string,
    password: string,
    rememberMe: boolean
  ) => Promise<AuthActionResult>;
  signUpWithEmail: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<AuthActionResult>;
  resendVerificationEmail: (email: string) => Promise<AuthActionResult>;
  sendPasswordResetEmail: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  updateProfile: (patch: { fullName?: string; avatarUrl?: string | null }) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

const PENDING_EMAIL_KEY = 'editflow_pending_verification_email';

function readStoredPendingEmail(): string | null {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY);
  } catch {
    return null;
  }
}

function writeStoredPendingEmail(email: string | null): void {
  try {
    if (email) {
      sessionStorage.setItem(PENDING_EMAIL_KEY, email);
    } else {
      sessionStorage.removeItem(PENDING_EMAIL_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

function mapAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email address or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address has not been verified yet. Please check your inbox or resend the verification email.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'An account with this email address already exists. Please sign in or reset your password.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a minute before trying again.';
  }
  if (lower.includes('otp_expired') || lower.includes('expired') || lower.includes('invalid token')) {
    return 'This verification or recovery link has expired or is invalid. Please request a new link.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'Please choose a new password that is different from your previous password.';
  }
  if (lower.includes('invalid api key')) {
    return 'The configured Supabase publishable key was rejected. Check your VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY values.';
  }
  return rawMessage;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [isConfigured, setIsConfigured] = useState<boolean>(() => hasSupabaseConfig());
  const [loading, setLoading] = useState<boolean>(true);
  const [pendingVerificationEmail, setPendingEmailState] = useState<string | null>(() =>
    readStoredPendingEmail()
  );
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState<string | null>(null);

  const setPendingVerificationEmail = useCallback((email: string | null) => {
    setPendingEmailState(email);
    writeStoredPendingEmail(email);
  }, []);

  const clearLinkMessages = useCallback(() => {
    setLinkError(null);
    setLinkSuccess(null);
  }, []);

  const clearRecoveryState = useCallback(() => {
    setRecoveryReady(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;

    async function resolveClient(): Promise<SupabaseClient | null> {
      try {
        const res = await fetch('/api/auth/config');
        if (res.ok) {
          const cfg = (await res.json()) as {
            configured?: boolean;
            supabaseUrl?: string;
            supabasePublishableKey?: string;
          };
          if (cfg.configured && cfg.supabaseUrl && cfg.supabasePublishableKey) {
            return configureSupabaseClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
          }
        }
      } catch {
        // fall back to build-time client if available
      }
      return getSupabaseClient();
    }

    async function initializeAuth() {
      try {
        const client = await resolveClient();
        if (!mounted) return;

        if (!client) {
          setIsConfigured(false);
          setSession(null);
          setUser(null);
          setLoading(false);
          return;
        }

        setIsConfigured(true);

        const searchParams = new URLSearchParams(window.location.search);
        const hashRaw = window.location.hash.startsWith('#')
          ? window.location.hash.slice(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(hashRaw);

        const urlError =
          searchParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error_description') ||
          hashParams.get('error');
        const urlErrorCode = searchParams.get('error_code') || hashParams.get('error_code');

        if (urlError || urlErrorCode) {
          if (mounted) {
            setLinkError(mapAuthError(urlError || urlErrorCode || 'Link expired'));
          }
          window.history.replaceState({}, '', window.location.pathname || '/login');
        }

        const tokenHash = searchParams.get('token_hash');
        const otpType = searchParams.get('type') as EmailOtpType | null;
        const code = searchParams.get('code');
        const hashType = hashParams.get('type');

        if (hashType === 'recovery' && !urlError) {
          if (mounted) setRecoveryReady(true);
        }

        if (tokenHash && otpType) {
          const { error } = await client.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          window.history.replaceState({}, '', window.location.pathname || '/');
          if (error) {
            if (mounted) setLinkError(mapAuthError(error.message));
          } else if (mounted) {
            if (otpType === 'recovery') {
              setRecoveryReady(true);
            } else {
              setLinkSuccess('Email verified successfully.');
              setPendingVerificationEmail(null);
            }
          }
        } else if (code) {
          const { error } = await client.auth.exchangeCodeForSession(code);
          const cleanPath = window.location.pathname || '/';
          window.history.replaceState({}, '', cleanPath);
          if (error) {
            if (mounted) setLinkError(mapAuthError(error.message));
          } else if (mounted) {
            if (cleanPath === '/reset-password' || otpType === 'recovery') {
              setRecoveryReady(true);
            } else {
              setLinkSuccess('Email verified successfully.');
              setPendingVerificationEmail(null);
            }
          }
        }

        const {
          data: { subscription },
        } = client.auth.onAuthStateChange((event, nextSession) => {
          if (!mounted) return;
          setSession(nextSession);
          setUser(extractUserProfile(nextSession?.user));
          setLoading(false);

          if (event === 'PASSWORD_RECOVERY') {
            setRecoveryReady(true);
          } else if (event === 'SIGNED_IN' && nextSession?.user?.email_confirmed_at) {
            setPendingVerificationEmail(null);
          } else if (event === 'SIGNED_OUT') {
            setRecoveryReady(false);
          }
        });
        unsubscribe = () => subscription.unsubscribe();

        const { data, error } = await client.auth.getSession();
        if (!mounted) return;
        if (error) {
          setLinkError(mapAuthError(error.message));
        }
        setSession(data.session ?? null);
        setUser(extractUserProfile(data.session?.user));
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void initializeAuth();

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [setPendingVerificationEmail]);

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      rememberMe: boolean
    ): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error:
            'Supabase Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment secrets.',
        };
      }

      setRememberMePreference(rememberMe);

      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('email not confirmed')) {
          setPendingVerificationEmail(cleanEmail);
          return {
            ok: false,
            needsVerification: true,
            error: mapAuthError(error.message),
          };
        }
        return { ok: false, error: mapAuthError(error.message) };
      }

      if (data.user && !data.user.email_confirmed_at) {
        setPendingVerificationEmail(cleanEmail);
        return {
          ok: false,
          needsVerification: true,
          error: 'Please verify your email address before accessing your workspace.',
        };
      }

      setSession(data.session ?? null);
      setUser(extractUserProfile(data.user));
      setPendingVerificationEmail(null);
      return { ok: true };
    },
    [setPendingVerificationEmail]
  );

  const signUpWithEmail = useCallback(
    async (
      fullName: string,
      email: string,
      password: string
    ): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error:
            'Supabase Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment secrets.',
        };
      }

      const cleanName = fullName.trim();
      const cleanEmail = email.trim().toLowerCase();

      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
          },
          emailRedirectTo: `${window.location.origin}/verify-email`,
        },
      });

      if (error) {
        return { ok: false, error: mapAuthError(error.message) };
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          ok: false,
          error:
            'An account with this email address already exists. Please sign in or reset your password.',
        };
      }

      if (!data.session) {
        setPendingVerificationEmail(cleanEmail);
        return {
          ok: true,
          needsVerification: true,
          message: `Account created! We sent a verification link to ${cleanEmail}.`,
        };
      }

      setSession(data.session);
      setUser(extractUserProfile(data.user));
      setPendingVerificationEmail(null);
      return {
        ok: true,
        needsVerification: false,
        message: 'Account created successfully.',
      };
    },
    [setPendingVerificationEmail]
  );

  const resendVerificationEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Authentication is not configured yet.',
        };
      }

      const cleanEmail = email.trim().toLowerCase();
      const { error } = await client.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/verify-email`,
        },
      });

      if (error) {
        return { ok: false, error: mapAuthError(error.message) };
      }

      setPendingVerificationEmail(cleanEmail);
      return {
        ok: true,
        message: `A fresh verification link has been sent to ${cleanEmail}.`,
      };
    },
    [setPendingVerificationEmail]
  );

  const sendPasswordResetEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Authentication is not configured yet.',
        };
      }

      const cleanEmail = email.trim().toLowerCase();
      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        return { ok: false, error: mapAuthError(error.message) };
      }

      return {
        ok: true,
        message: `If an account exists for ${cleanEmail}, a password recovery link has been sent.`,
      };
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Authentication is not configured yet.',
        };
      }

      const { error } = await client.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        return { ok: false, error: mapAuthError(error.message) };
      }

      await client.auth.signOut();
      setSession(null);
      setUser(null);
      setRecoveryReady(false);

      return {
        ok: true,
        message: 'Your password has been updated. Please sign in with your new password.',
      };
    },
    []
  );

  const updateProfile = useCallback(
    async (patch: {
      fullName?: string;
      avatarUrl?: string | null;
    }): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Authentication is not configured.',
        };
      }

      const metadataPatch: Record<string, string> = {};
      if (typeof patch.fullName === 'string' && patch.fullName.trim()) {
        metadataPatch.full_name = patch.fullName.trim();
      }
      if (patch.avatarUrl !== undefined) {
        metadataPatch.avatar_url = patch.avatarUrl || '';
      }

      const { data, error } = await client.auth.updateUser({
        data: metadataPatch,
      });

      if (error) {
        return { ok: false, error: mapAuthError(error.message) };
      }

      if (data.user) {
        setUser(extractUserProfile(data.user));
      }

      return { ok: true, message: 'Profile updated successfully.' };
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    setLinkError(null);
    setLinkSuccess(null);
    setRecoveryReady(false);
    setPendingVerificationEmail(null);
    if (client) {
      await client.auth.signOut();
    }
    setSession(null);
    setUser(null);
  }, [setPendingVerificationEmail]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isConfigured,
        pendingVerificationEmail,
        recoveryReady,
        linkError,
        linkSuccess,
        setPendingVerificationEmail,
        clearLinkMessages,
        clearRecoveryState,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        sendPasswordResetEmail,
        updatePassword,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
