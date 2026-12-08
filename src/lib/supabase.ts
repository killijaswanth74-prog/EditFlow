import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const envPublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  '';

const REMEMBER_ME_KEY = 'editflow_remember_me';

export function getRememberMePreference(): boolean {
  try {
    return localStorage.getItem(REMEMBER_ME_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setRememberMePreference(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, remember ? 'true' : 'false');
  } catch {
    // ignore storage restriction
  }
}

const dynamicAuthStorage = {
  getItem(key: string): string | null {
    try {
      return sessionStorage.getItem(key) ?? localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (getRememberMePreference()) {
        localStorage.setItem(key, value);
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, value);
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage restriction
    }
  },
  removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      // ignore storage restriction
    }
  },
};

let activeUrl = envUrl;
let activeKey = envPublishableKey;
let clientInstance: SupabaseClient | null =
  activeUrl && activeKey ? createSupabaseInstance(activeUrl, activeKey) : null;

function createSupabaseInstance(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: dynamicAuthStorage,
    },
  });
}

export function configureSupabaseClient(url: string, publishableKey: string): SupabaseClient | null {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = publishableKey.trim();
  if (!cleanUrl || !cleanKey) return clientInstance;

  if (clientInstance && activeUrl === cleanUrl && activeKey === cleanKey) {
    return clientInstance;
  }

  activeUrl = cleanUrl;
  activeKey = cleanKey;
  clientInstance = createSupabaseInstance(cleanUrl, cleanKey);
  return clientInstance;
}

export function getSupabaseClient(): SupabaseClient | null {
  return clientInstance;
}

export function hasSupabaseConfig(): boolean {
  return Boolean(clientInstance);
}

export function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  return null;
}

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  provider: string;
}

export function extractUserProfile(user: User | null | undefined): AuthUserProfile | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (user.email ? user.email.split('@')[0] : 'Account');

  return {
    id: user.id,
    name: rawName,
    email: user.email || '',
    avatarUrl: sanitizeAvatarUrl(meta.avatar_url ?? meta.picture),
    emailVerified: Boolean(user.email_confirmed_at),
    provider: 'email',
  };
}
