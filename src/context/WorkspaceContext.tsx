import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createInitialWorkspaceState } from '../data/defaults.ts';
import { computeWorkspaceFinancials, type WorkspaceFinancialSummary } from '../lib/finance.ts';
import { useAuth } from './AuthContext.tsx';
import type {
  AIEmployee,
  AgencyRecord,
  AgencyRecordPayload,
  ApprovalRequest,
  ChatMessage,
  Conversation,
  CurrencyCode,
  ExchangeRateInfo,
  RecordKind,
  ThemeMode,
  WorkspaceSettings,
  WorkspaceState,
} from '../types/agency.ts';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface WorkspaceContextValue {
  settings: WorkspaceSettings;
  employees: AIEmployee[];
  records: AgencyRecord[];
  conversations: Conversation[];
  approvals: ApprovalRequest[];
  pendingApprovalsCount: number;
  financialSummary: WorkspaceFinancialSummary;
  loading: boolean;
  error: string | null;
  resolvedTheme: 'light' | 'dark';
  exchangeRate: ExchangeRateInfo;
  effectiveInrRate: number | null;
  toasts: ToastItem[];
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  refresh: () => Promise<void>;
  updateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  cycleTheme: () => Promise<void>;
  setCurrency: (currency: CurrencyCode) => Promise<void>;
  refreshExchangeRate: (force?: boolean) => Promise<void>;
  updateEmployee: (id: string, name: string, role: string) => Promise<void>;
  getEmployee: (id?: string) => AIEmployee | undefined;
  saveRecord: (kind: RecordKind, payload: AgencyRecordPayload, id?: string) => Promise<AgencyRecord>;
  deleteRecord: (id: string) => Promise<void>;
  uploadFile: (file: File, projectId: string, isFinalOutput?: boolean) => Promise<void>;
  runAiAssist: (params: {
    employeeId: string;
    instructions: string;
    projectId?: string;
  }) => Promise<{ output: string }>;
  createConversation: (title?: string) => Promise<Conversation>;
  deleteConversation: (id: string) => Promise<void>;
  clearConversation: (id: string) => Promise<void>;
  sendAtlasMessage: (params: {
    conversationId?: string;
    message: string;
  }) => Promise<{ conversation: Conversation; reply: ChatMessage }>;
  decideApproval: (
    approvalId: string,
    decision: 'Approved' | 'Rejected',
    note?: string
  ) => Promise<void>;
  formatMoney: (usdAmount: number | undefined | null) => string;
  formatOriginalMoney: (
    amount: number | undefined | null,
    currency: CurrencyCode | undefined
  ) => string;
  convertFromUsd: (usdAmount: number) => number | null;
  convertToUsd: (displayAmount: number) => number;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function applyThemeToDocument(theme: ThemeMode): 'light' | 'dark' {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved: 'light' | 'dark' =
    theme === 'dark' || (theme === 'system' && prefersDark) ? 'dark' : 'light';

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (resolved === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }
  try {
    localStorage.setItem('editflow_theme', theme);
  } catch {
    // ignore storage restriction
  }
  return resolved;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { session, isConfigured, loading: authLoading } = useAuth();
  const initial = useMemo(() => createInitialWorkspaceState(), []);
  const [state, setState] = useState<WorkspaceState>(() => {
    let savedTheme: ThemeMode = 'system';
    try {
      const t = localStorage.getItem('editflow_theme');
      if (t === 'light' || t === 'dark' || t === 'system') {
        savedTheme = t;
      }
    } catch {
      // ignore
    }
    return {
      ...initial,
      settings: { ...initial.settings, theme: savedTheme },
    };
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    applyThemeToDocument(state.settings.theme)
  );
  const [exchangeRate, setExchangeRate] = useState<ExchangeRateInfo>({
    base: 'USD',
    target: 'INR',
    rate: null,
    source: 'unavailable',
    updatedAt: null,
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const authHeaders = useCallback(
    (extra: Record<string, string> = {}): Record<string, string> => {
      if (session?.access_token) {
        return {
          ...extra,
          Authorization: `Bearer ${session.access_token}`,
        };
      }
      return extra;
    },
    [session?.access_token]
  );

  const refresh = useCallback(async () => {
    if (isConfigured && !session?.access_token) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await fetch('/api/workspace', {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not load workspace data');
      const data = (await res.json()) as WorkspaceState;
      setState({
        ...data,
        conversations: Array.isArray(data.conversations) ? data.conversations : [],
        approvals: Array.isArray(data.approvals) ? data.approvals : [],
      });
      setResolvedTheme(applyThemeToDocument(data.settings.theme));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Company data could not load.');
    } finally {
      setLoading(false);
    }
  }, [isConfigured, session?.access_token, authHeaders]);

  const refreshExchangeRate = useCallback(async (force = false) => {
    try {
      const res = await fetch(`/api/exchange-rate${force ? '?refresh=1' : ''}`);
      if (!res.ok) throw new Error('Rate fetch failed');
      const data = (await res.json()) as ExchangeRateInfo;
      setExchangeRate(data);
    } catch {
      setExchangeRate((prev) => ({
        ...prev,
        source: prev.rate ? 'cached' : 'unavailable',
      }));
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      void refresh();
    }
    void refreshExchangeRate(false);
  }, [authLoading, refresh, refreshExchangeRate]);

  useEffect(() => {
    setResolvedTheme(applyThemeToDocument(state.settings.theme));
    if (state.settings.theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      setResolvedTheme(applyThemeToDocument('system'));
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [state.settings.theme]);

  const updateSettings = useCallback(
    async (patch: Partial<WorkspaceSettings>) => {
      setState((prev) => {
        const nextSettings = { ...prev.settings, ...patch };
        if (patch.theme) {
          setResolvedTheme(applyThemeToDocument(patch.theme));
        }
        return { ...prev, settings: nextSettings };
      });

      if (isConfigured && !session?.access_token) {
        return;
      }

      const res = await fetch('/api/workspace/settings', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Could not save settings');
      const saved = (await res.json()) as WorkspaceSettings;
      setState((prev) => ({ ...prev, settings: saved }));
      setResolvedTheme(applyThemeToDocument(saved.theme));
    },
    [isConfigured, session?.access_token, authHeaders]
  );

  const setTheme = useCallback(
    async (theme: ThemeMode) => {
      await updateSettings({ theme });
    },
    [updateSettings]
  );

  const cycleTheme = useCallback(async () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(state.settings.theme);
    const next = order[(idx + 1) % order.length];
    await setTheme(next);
    notify(
      next === 'system'
        ? 'Theme set to System default'
        : `Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme`,
      'info'
    );
  }, [state.settings.theme, setTheme, notify]);

  const setCurrency = useCallback(
    async (currency: CurrencyCode) => {
      await updateSettings({ currency });
    },
    [updateSettings]
  );

  const updateEmployee = useCallback(
    async (id: string, name: string, role: string) => {
      const res = await fetch(`/api/staff/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name, role }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not update staff member');
      }
      const updated = (await res.json()) as AIEmployee;
      setState((prev) => ({
        ...prev,
        employees: prev.employees.map((e) => (e.id === id ? updated : e)),
      }));
    },
    [authHeaders]
  );

  const getEmployee = useCallback(
    (id?: string) => state.employees.find((e) => e.id === id),
    [state.employees]
  );

  const saveRecord = useCallback(
    async (kind: RecordKind, payload: AgencyRecordPayload, id?: string) => {
      const url = id ? `/api/records/${encodeURIComponent(id)}` : '/api/records';
      const method = id ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(id ? { payload } : { kind, payload }),
      });
      if (!res.ok) throw new Error('Could not save this record');
      const saved = (await res.json()) as AgencyRecord;
      setState((prev) => ({
        ...prev,
        records: id
          ? prev.records.map((r) => (r.id === id ? saved : r))
          : [saved, ...prev.records],
      }));
      return saved;
    },
    [authHeaders]
  );

  const deleteRecord = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/records/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not delete record');
      setState((prev) => ({
        ...prev,
        records: prev.records.filter((r) => r.id !== id),
      }));
    },
    [authHeaders]
  );

  const uploadFile = useCallback(
    async (file: File, projectId: string, isFinalOutput = false) => {
      if (file.size > 10 * 1024 * 1024) {
        throw new Error('Files must be 10 MB or smaller');
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      await saveRecord('file', {
        name: file.name,
        projectId,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        type: isFinalOutput ? 'Final output' : 'Source file',
      });
    },
    [saveRecord]
  );

  const runAiAssist = useCallback(
    async (params: { employeeId: string; instructions: string; projectId?: string }) => {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(params),
      });
      const body = (await res.json().catch(() => ({}))) as {
        output?: string;
        task?: AgencyRecord;
        activity?: AgencyRecord;
        error?: string;
      };
      if (!res.ok || !body.output) {
        throw new Error(body.error || 'The AI request could not complete.');
      }
      setState((prev) => ({
        ...prev,
        records: [
          ...(body.task ? [body.task] : []),
          ...(body.activity ? [body.activity] : []),
          ...prev.records,
        ],
      }));
      return { output: body.output };
    },
    [authHeaders]
  );

  const createConversation = useCallback(
    async (title?: string) => {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error('Could not create conversation');
      const conv = (await res.json()) as Conversation;
      setState((prev) => ({
        ...prev,
        conversations: [conv, ...prev.conversations],
      }));
      return conv;
    },
    [authHeaders]
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not delete conversation');
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.filter((c) => c.id !== id),
      }));
    },
    [authHeaders]
  );

  const clearConversation = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}/clear`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not clear conversation');
      const updated = (await res.json()) as Conversation;
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) => (c.id === id ? updated : c)),
      }));
    },
    [authHeaders]
  );

  const sendAtlasMessage = useCallback(
    async (params: { conversationId?: string; message: string }) => {
      const res = await fetch('/api/atlas/chat', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(params),
      });
      const body = (await res.json().catch(() => ({}))) as {
        conversation?: Conversation;
        reply?: ChatMessage;
        approvals?: ApprovalRequest[];
        records?: AgencyRecord[];
        error?: string;
      };
      if (!res.ok || !body.conversation || !body.reply) {
        throw new Error(body.error || 'Atlas could not respond right now.');
      }

      setState((prev) => {
        const exists = prev.conversations.some((c) => c.id === body.conversation!.id);
        return {
          ...prev,
          conversations: exists
            ? prev.conversations.map((c) =>
                c.id === body.conversation!.id ? body.conversation! : c
              )
            : [body.conversation!, ...prev.conversations],
          approvals: body.approvals ?? prev.approvals,
          records: body.records ?? prev.records,
        };
      });

      return { conversation: body.conversation, reply: body.reply };
    },
    [authHeaders]
  );

  const decideApproval = useCallback(
    async (approvalId: string, decision: 'Approved' | 'Rejected', note?: string) => {
      const res = await fetch(
        `/api/approvals/${encodeURIComponent(approvalId)}/decision`,
        {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ decision, note }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        approvals?: ApprovalRequest[];
        records?: AgencyRecord[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Could not record approval decision');
      }
      setState((prev) => ({
        ...prev,
        approvals: body.approvals ?? prev.approvals,
        records: body.records ?? prev.records,
      }));
    },
    [authHeaders]
  );

  const effectiveInrRate = useMemo(() => {
    if (state.settings.useCustomRate && state.settings.customExchangeRate) {
      return state.settings.customExchangeRate;
    }
    if (exchangeRate.rate !== null) {
      return exchangeRate.rate;
    }
    if (state.settings.customExchangeRate) {
      return state.settings.customExchangeRate;
    }
    return null;
  }, [state.settings.useCustomRate, state.settings.customExchangeRate, exchangeRate.rate]);

  const convertFromUsd = useCallback(
    (usdAmount: number): number | null => {
      if (state.settings.currency === 'USD') return usdAmount;
      if (effectiveInrRate === null) return null;
      return usdAmount * effectiveInrRate;
    },
    [state.settings.currency, effectiveInrRate]
  );

  const convertToUsd = useCallback(
    (displayAmount: number): number => {
      if (state.settings.currency === 'USD') return displayAmount;
      if (!effectiveInrRate) return displayAmount;
      return Math.round((displayAmount / effectiveInrRate) * 100) / 100;
    },
    [state.settings.currency, effectiveInrRate]
  );

  const formatMoney = useCallback(
    (usdAmount: number | undefined | null): string => {
      const safe = Number(usdAmount ?? 0);
      if (state.settings.currency === 'INR') {
        if (effectiveInrRate === null) {
          return '₹— (Set rate)';
        }
        const inrValue = Math.round(safe * effectiveInrRate);
        return new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
          maximumFractionDigits: 0,
        }).format(inrValue);
      }
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(safe);
    },
    [state.settings.currency, effectiveInrRate]
  );

  const formatOriginalMoney = useCallback(
    (amount: number | undefined | null, currency: CurrencyCode | undefined): string => {
      const safe = Number(amount ?? 0);
      if (currency === 'INR') {
        return new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
          maximumFractionDigits: 0,
        }).format(safe);
      }
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(safe);
    },
    []
  );

  const financialSummary = useMemo(
    () => computeWorkspaceFinancials(state.records),
    [state.records]
  );

  const pendingApprovalsCount = useMemo(
    () => state.approvals.filter((a) => a.status === 'Awaiting Approval').length,
    [state.approvals]
  );

  const value: WorkspaceContextValue = {
    settings: state.settings,
    employees: state.employees,
    records: state.records,
    conversations: state.conversations,
    approvals: state.approvals,
    pendingApprovalsCount,
    financialSummary,
    loading,
    error,
    resolvedTheme,
    exchangeRate,
    effectiveInrRate,
    toasts,
    notify,
    dismissToast,
    refresh,
    updateSettings,
    setTheme,
    cycleTheme,
    setCurrency,
    refreshExchangeRate,
    updateEmployee,
    getEmployee,
    saveRecord,
    deleteRecord,
    uploadFile,
    runAiAssist,
    createConversation,
    deleteConversation,
    clearConversation,
    sendAtlasMessage,
    decideApproval,
    formatMoney,
    formatOriginalMoney,
    convertFromUsd,
    convertToUsd,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
