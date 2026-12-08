import React, { useEffect, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  Database,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  RefreshCw,
  Save,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, PageHeading } from '../components/ui.tsx';
import type { CurrencyCode, ThemeMode } from '../types/agency.ts';

export function SettingsPage() {
  const { user, session, updateProfile, signOut } = useAuth();
  const {
    settings,
    employees,
    exchangeRate,
    effectiveInrRate,
    updateSettings,
    setTheme,
    setCurrency,
    refreshExchangeRate,
    updateEmployee,
    notify,
  } = useWorkspace();

  // Currency custom rate form state
  const [customRateInput, setCustomRateInput] = useState(
    settings.customExchangeRate ? String(settings.customExchangeRate) : ''
  );
  const [useCustomRate, setUseCustomRate] = useState(settings.useCustomRate);

  // Account & Workspace form state
  const [workspaceName, setWorkspaceName] = useState(settings.workspaceName);
  const [billingEmail, setBillingEmail] = useState(settings.billingEmail);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [ownerTitle, setOwnerTitle] = useState(settings.ownerTitle);
  const [profileFullName, setProfileFullName] = useState(user?.name || '');
  const [savingAccount, setSavingAccount] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);

  useEffect(() => {
    setWorkspaceName(settings.workspaceName);
    setBillingEmail(settings.billingEmail);
    setOwnerName(settings.ownerName);
    setOwnerTitle(settings.ownerTitle);
    setCustomRateInput(
      settings.customExchangeRate ? String(settings.customExchangeRate) : ''
    );
    setUseCustomRate(settings.useCustomRate);
  }, [settings]);

  useEffect(() => {
    if (user?.name) {
      setProfileFullName(user.name);
    }
  }, [user?.name]);

  // Inline AI staff editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftRole, setDraftRole] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);

  // Database status
  const [dbStatus, setDbStatus] = useState<{
    supabaseConfigured: boolean;
    tablesReady: boolean;
    mode: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = session?.access_token
      ? { Authorization: `Bearer ${session.access_token}` }
      : {};
    fetch('/api/system/database-status', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setDbStatus(data);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [session?.access_token]);

  const themeOptions: {
    id: ThemeMode;
    label: string;
    desc: string;
    icon: React.ComponentType<{ size?: number }>;
  }[] = [
    {
      id: 'light',
      label: 'Light Theme',
      desc: 'Crisp white cards with a synchronized light sidebar.',
      icon: Sun,
    },
    {
      id: 'dark',
      label: 'Dark Theme',
      desc: 'Full dark canvas, cards, charts, tables, and popups.',
      icon: Moon,
    },
    {
      id: 'system',
      label: 'System Default',
      desc: 'Follows your device appearance automatically.',
      icon: Monitor,
    },
  ];

  async function handleCurrencySelect(nextCurrency: CurrencyCode) {
    try {
      await setCurrency(nextCurrency);
      notify(`Display currency set to ${nextCurrency}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update currency', 'error');
    }
  }

  async function handleSaveExchangeConfig(e: React.FormEvent) {
    e.preventDefault();
    const parsed = customRateInput.trim() ? Number(customRateInput) : null;
    if (useCustomRate && (!parsed || !Number.isFinite(parsed) || parsed <= 0)) {
      notify('Enter a valid positive USD → INR rate', 'error');
      return;
    }
    try {
      await updateSettings({
        customExchangeRate: parsed && parsed > 0 ? parsed : null,
        useCustomRate,
      });
      notify('Exchange rate preferences saved');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save rate', 'error');
    }
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setSavingAccount(true);
    try {
      await updateSettings({
        workspaceName,
        billingEmail,
        ownerName,
        ownerTitle,
      });
      if (user && profileFullName.trim() && profileFullName.trim() !== user.name) {
        const res = await updateProfile({ fullName: profileFullName.trim() });
        if (!res.ok) {
          throw new Error(res.error || 'Could not update profile name');
        }
      }
      notify('Account settings saved');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save account settings', 'error');
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('Please choose a PNG, JPEG, or WebP image', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Profile photo must be under 5 MB', 'error');
      return;
    }

    setSavingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          const size = 144;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not process image'));
            return;
          }
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Invalid image file'));
        };
        img.src = objectUrl;
      });

      const res = await updateProfile({ avatarUrl: dataUrl });
      if (!res.ok) throw new Error(res.error || 'Could not save profile photo');
      notify('Profile photo updated');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update profile photo', 'error');
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setSavingAvatar(true);
    try {
      const res = await updateProfile({ avatarUrl: null });
      if (!res.ok) throw new Error(res.error || 'Could not remove photo');
      notify('Profile photo removed', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove photo', 'error');
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleSaveStaff(id: string) {
    if (!draftName.trim() || !draftRole.trim()) {
      notify('Display name and job title are required', 'error');
      return;
    }
    setSavingStaff(true);
    try {
      await updateEmployee(id, draftName.trim(), draftRole.trim());
      setEditingId(null);
      notify(`Updated ${draftName.trim()} (${draftRole.trim()})`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update AI staff', 'error');
    } finally {
      setSavingStaff(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Settings"
        subtitle="The essentials for your creative company."
      />

      {/* 1. Appearance & Themes */}
      <section id="appearance-settings" className="settings-section">
        <h3>Appearance &amp; Themes</h3>
        <p>
          Choose how EditFlow AI looks across all pages, sidebar, charts, tables, and dialogs. Your
          preference is saved and restored without flashing on reload.
        </p>

        <div className="theme-cards-grid" role="radiogroup" aria-label="Theme preference">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`theme-option-card ${active ? 'active' : ''}`}
                onClick={() => {
                  void setTheme(opt.id);
                  notify(`${opt.label} applied`, 'info');
                }}
              >
                <div className="theme-preview-swatch">
                  <div
                    className="w-1/4 h-full border-r border-[var(--border)]"
                    style={{
                      background: opt.id === 'dark' ? '#161924' : '#ffffff',
                    }}
                  />
                  <div
                    className="flex-1 h-full p-2 flex flex-col gap-1.5"
                    style={{
                      background:
                        opt.id === 'dark'
                          ? '#191c28'
                          : opt.id === 'light'
                            ? '#f8f9fc'
                            : 'linear-gradient(90deg, #f8f9fc 50%, #191c28 50%)',
                    }}
                  >
                    <div
                      className="h-2 w-2/3 rounded-sm"
                      style={{
                        background:
                          opt.id === 'dark' ? '#2c3144' : '#e4e7f0',
                      }}
                    />
                    <div
                      className="h-3 w-full rounded-sm"
                      style={{
                        background:
                          opt.id === 'dark' ? '#232738' : '#ffffff',
                      }}
                    />
                  </div>
                </div>

                <div className="flex w-full items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <Icon size={15} />
                    {opt.label}
                  </span>
                  {active && <Check size={14} className="text-[var(--primary)]" />}
                </div>
                <span className="text-[11px] text-[var(--muted-foreground)] leading-snug">
                  {opt.desc}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Currency Preferences */}
      <section className="settings-section">
        <h3>Currency Preferences</h3>
        <p>
          Financial records are stored in a consistent base currency (USD). Switching between
          US Dollars and Indian Rupees converts every revenue card, budget, invoice, and report
          using live market exchange rates without altering the underlying stored amounts.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5 max-w-[600px]">
          <button
            type="button"
            onClick={() => void handleCurrencySelect('USD')}
            className={`theme-option-card ${settings.currency === 'USD' ? 'active' : ''}`}
          >
            <div className="flex w-full items-center justify-between">
              <strong className="text-sm">USD ($) — US Dollar</strong>
              {settings.currency === 'USD' && (
                <Check size={15} className="text-[var(--primary)]" />
              )}
            </div>
            <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
              Example format: $1,200.00
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleCurrencySelect('INR')}
            className={`theme-option-card ${settings.currency === 'INR' ? 'active' : ''}`}
          >
            <div className="flex w-full items-center justify-between">
              <strong className="text-sm">INR (₹) — Indian Rupee</strong>
              {settings.currency === 'INR' && (
                <Check size={15} className="text-[var(--primary)]" />
              )}
            </div>
            <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
              Example format: ₹1,00,000
            </span>
          </button>
        </div>

        <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 max-w-[600px] mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <strong className="text-xs block">Live Exchange Rate (USD → INR)</strong>
              <span className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                {exchangeRate.rate !== null
                  ? `1 USD = ₹${exchangeRate.rate.toFixed(2)} (${exchangeRate.source}${
                      exchangeRate.updatedAt
                        ? ` · updated ${new Date(exchangeRate.updatedAt).toLocaleTimeString()}`
                        : ''
                    })`
                  : 'Exchange-rate API currently unavailable. Configure a custom rate below.'}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void refreshExchangeRate(true);
                notify('Checking live exchange rate', 'info');
              }}
            >
              <RefreshCw size={13} /> Refresh rate
            </Button>
          </div>

          <form onSubmit={handleSaveExchangeConfig} className="flex flex-col gap-3">
            <label className="flex-row items-center gap-2.5 text-xs font-normal cursor-pointer">
              <input
                type="checkbox"
                checked={useCustomRate}
                onChange={(e) => setUseCustomRate(e.target.checked)}
              />
              <span>
                Use configurable custom exchange rate instead of live API rate
              </span>
            </label>

            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 min-w-[200px]">
                Configurable USD → INR rate
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder={
                    exchangeRate.rate ? exchangeRate.rate.toFixed(2) : 'e.g. 84.50'
                  }
                  value={customRateInput}
                  onChange={(e) => setCustomRateInput(e.target.value)}
                />
              </label>
              <Button type="submit" variant="outline">
                <Save size={14} /> Save rate preference
              </Button>
            </div>
            <p className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
              Active conversion rate:{' '}
              <strong>
                {effectiveInrRate
                  ? `1 USD = ₹${effectiveInrRate.toFixed(2)}`
                  : 'Not set'}
              </strong>
            </p>
          </form>
        </div>
      </section>

      {/* 3. AI Staff Management */}
      <section className="settings-section">
        <h3>AI Staff Management</h3>
        <p>
          Edit the display name and job title of any AI employee. Changes update across the
          dashboard, team lists, project assignments, reports, and activity history without
          changing their core responsibilities or assigned tasks.
        </p>

        <div className="staff-settings-list">
          {employees.map((emp) => {
            const isEditing = editingId === emp.id;
            return (
              <div key={emp.id} className="staff-settings-row">
                {isEditing ? (
                  <div className="w-full flex flex-col gap-3">
                    <div className="form-grid">
                      <label>
                        Display name
                        <input
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder={emp.defaultName}
                        />
                      </label>
                      <label>
                        Job title
                        <input
                          value={draftRole}
                          onChange={(e) => setDraftRole(e.target.value)}
                          placeholder={emp.defaultRole}
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[11px] text-[var(--muted-foreground)]">
                        Core responsibilities unchanged: {emp.responsibilities.join(', ')}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingId(null)}
                        >
                          <X size={13} /> Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingStaff}
                          onClick={() => void handleSaveStaff(emp.id)}
                        >
                          <Save size={13} /> Save
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`bot-avatar tone-${emp.tone}`}>
                        <Bot size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <strong className="text-xs">{emp.name}</strong>
                          <span className="ai-tag">AI</span>
                          <span className="text-[11px] text-[var(--primary)] font-medium">
                            {emp.role}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 truncate">
                          {emp.department} · {emp.responsibilities.join(' · ')}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingId(emp.id);
                        setDraftName(emp.name);
                        setDraftRole(emp.role);
                      }}
                    >
                      <Pencil size={13} /> Edit Staff
                    </Button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Account Settings */}
      <section id="account-settings" className="settings-section">
        <h3>Account Settings</h3>

        {user && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 max-w-[560px]">
            <div className="flex items-center gap-3 min-w-0">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="user-avatar-img"
                />
              ) : (
                <span className="ceo-avatar">
                  {user.name.slice(0, 1).toUpperCase() || 'U'}
                </span>
              )}
              <div className="min-w-0">
                <strong className="block text-xs truncate">{user.name}</strong>
                <span className="block text-[11px] text-[var(--muted-foreground)] truncate">
                  {user.email} · {user.emailVerified ? 'Verified account' : 'Pending verification'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex flex-row items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1.5 text-[11px] font-medium cursor-pointer hover:bg-[var(--accent)]">
                <Camera size={13} />
                <span>{savingAvatar ? 'Saving…' : 'Upload photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={savingAvatar}
                  onChange={(e) => void handleAvatarUpload(e)}
                />
              </label>
              {user.avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={savingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                >
                  <Trash2 size={13} />
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void signOut()}
              >
                <LogOut size={13} /> Sign Out
              </Button>
            </div>
          </div>
        )}

        <form className="record-form" onSubmit={handleSaveAccount}>
          {user && (
            <div className="form-grid">
              <label>
                Your full name
                <input
                  value={profileFullName}
                  onChange={(e) => setProfileFullName(e.target.value)}
                  required
                />
              </label>
              <label>
                Registered email
                <input type="email" value={user.email} disabled />
              </label>
            </div>
          )}

          <div className="form-grid">
            <label>
              Workspace name
              <input
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                required
              />
            </label>
            <label>
              Billing contact
              <input
                type="email"
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
              />
            </label>
          </div>

          <div className="form-grid">
            <label>
              Owner display name
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
              />
            </label>
            <label>
              Owner title
              <input
                value={ownerTitle}
                onChange={(e) => setOwnerTitle(e.target.value)}
                required
              />
            </label>
          </div>

          <Button type="submit" disabled={savingAccount}>
            <Save size={15} /> {savingAccount ? 'Saving…' : 'Save account settings'}
          </Button>
        </form>
      </section>

      {/* 5. Database & Multi-User Storage Status */}
      <section className="settings-section">
        <h3>Database &amp; Security Architecture</h3>
        <p>
          All workspace records, projects, financial transactions, conversations, and CEO approval
          queues are strictly isolated per authenticated user ID.
        </p>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 max-w-[640px] text-xs flex flex-col gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <Database size={15} className="text-[var(--primary)]" />
            <span>
              {dbStatus?.tablesReady
                ? 'Supabase Auth + Cloud PostgreSQL RLS Active'
                : 'User-Isolated Backend Persistence Active'}
            </span>
          </div>
          <p className="text-[var(--muted-foreground)] leading-relaxed">
            {dbStatus?.message ||
              'Authenticated user isolation is active. Apply supabase/schema.sql in your Supabase SQL Editor when provisioning normalized cloud PostgreSQL tables with Row-Level Security.'}
          </p>
          <div className="text-[11px] text-[var(--muted-foreground)]">
            SQL Migration Path: <code className="font-mono">supabase/schema.sql</code>
          </div>
        </div>
      </section>
    </>
  );
}
