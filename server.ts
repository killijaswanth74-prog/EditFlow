import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import { createInitialWorkspaceState } from './src/data/defaults.ts';
import { computeProjectFinancials, computeWorkspaceFinancials } from './src/lib/finance.ts';
import type {
  AgencyRecord,
  AgencyRecordPayload,
  ApprovalActionType,
  ApprovalRequest,
  ChatMessage,
  Conversation,
  RecordKind,
  WorkspaceSettings,
  WorkspaceState,
} from './src/types/agency.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_DIR = path.resolve(DATA_DIR, 'users');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

interface AuthedRequest extends express.Request {
  authUser?: AuthUser;
  accessToken?: string;
}

function ensureUsersDir(): void {
  if (!fs.existsSync(USERS_DIR)) {
    fs.mkdirSync(USERS_DIR, { recursive: true });
  }
}

function resolveUserDataFile(userId: string): string {
  ensureUsersDir();
  const safeId = userId === 'local-dev-user' ? 'local-dev-user' : UUID_RE.test(userId) ? userId : '';
  if (!safeId) {
    throw new Error('Invalid user identifier');
  }
  const resolved = path.resolve(USERS_DIR, `${safeId}.json`);
  if (!resolved.startsWith(USERS_DIR + path.sep)) {
    throw new Error('Invalid workspace storage path');
  }
  return resolved;
}

function normalizeWorkspaceState(parsed: Partial<WorkspaceState>): WorkspaceState {
  const initial = createInitialWorkspaceState();
  return {
    settings: parsed.settings ? { ...initial.settings, ...parsed.settings } : initial.settings,
    employees: Array.isArray(parsed.employees) && parsed.employees.length
      ? parsed.employees
      : initial.employees,
    records: Array.isArray(parsed.records) ? parsed.records : initial.records,
    conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
    approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
  };
}

function readUserWorkspace(userId: string): WorkspaceState {
  const filePath = resolveUserDataFile(userId);
  if (!fs.existsSync(filePath)) {
    const initial = createInitialWorkspaceState();
    fs.writeFileSync(filePath, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!parsed.settings || !Array.isArray(parsed.employees) || !Array.isArray(parsed.records)) {
      throw new Error('Invalid workspace schema');
    }
    return normalizeWorkspaceState(parsed);
  } catch {
    const initial = createInitialWorkspaceState();
    fs.writeFileSync(filePath, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function writeUserWorkspace(userId: string, state: WorkspaceState): void {
  const filePath = resolveUserDataFile(userId);
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
}

function getReqUserId(req: AuthedRequest): string {
  return req.authUser?.id || 'local-dev-user';
}

interface RateCache {
  rate: number;
  updatedAt: string;
  fetchedAtMs: number;
}

let rateCache: RateCache | null = null;
const ONE_HOUR_MS = 60 * 60 * 1000;

async function fetchLiveUsdToInr(): Promise<{
  rate: number | null;
  source: 'live' | 'cached' | 'unavailable';
  updatedAt: string | null;
}> {
  if (rateCache && Date.now() - rateCache.fetchedAtMs < ONE_HOUR_MS) {
    return {
      rate: rateCache.rate,
      source: 'cached',
      updatedAt: rateCache.updatedAt,
    };
  }

  const providers = [
    async () => {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error('open.er-api failed');
      const data = (await res.json()) as { rates?: { INR?: number } };
      if (typeof data?.rates?.INR !== 'number') throw new Error('Missing INR rate');
      return data.rates.INR;
    },
    async () => {
      const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=INR', {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error('frankfurter failed');
      const data = (await res.json()) as { rates?: { INR?: number } };
      if (typeof data?.rates?.INR !== 'number') throw new Error('Missing INR rate');
      return data.rates.INR;
    },
  ];

  for (const provider of providers) {
    try {
      const rate = await provider();
      const updatedAt = new Date().toISOString();
      rateCache = { rate, updatedAt, fetchedAtMs: Date.now() };
      return { rate, source: 'live', updatedAt };
    } catch {
      // try next provider
    }
  }

  if (rateCache) {
    return {
      rate: rateCache.rate,
      source: 'cached',
      updatedAt: rateCache.updatedAt,
    };
  }

  return {
    rate: null,
    source: 'unavailable',
    updatedAt: null,
  };
}

function getSupabaseServerConfig(): { url: string; publishableKey: string } {
  const url = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  const publishableKey = (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  return { url, publishableKey };
}

async function requireSupabaseAuth(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const { url: supabaseUrl, publishableKey: supabaseKey } = getSupabaseServerConfig();

  if (!supabaseUrl || !supabaseKey) {
    req.authUser = { id: 'local-dev-user', email: 'owner@editflow.ai' };
    next();
    return;
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const verifyRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }
    const userJson = (await verifyRes.json()) as {
      id?: string;
      email?: string;
      user_metadata?: { full_name?: string; name?: string };
    };
    if (!userJson?.id || !UUID_RE.test(userJson.id)) {
      res.status(401).json({ error: 'Invalid authenticated user profile' });
      return;
    }
    req.authUser = {
      id: userJson.id,
      email: userJson.email || '',
      name: userJson.user_metadata?.full_name || userJson.user_metadata?.name,
    };
    req.accessToken = token;
    next();
  } catch {
    res.status(401).json({ error: 'Could not verify authentication session' });
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function resolveEffectiveInrRate(
  settings: WorkspaceSettings,
  liveRate: number | null
): number | null {
  if (settings.useCustomRate && settings.customExchangeRate) {
    return settings.customExchangeRate;
  }
  return liveRate ?? settings.customExchangeRate ?? null;
}

function formatMoneyForPrompt(
  usd: number,
  settings: WorkspaceSettings,
  inrRate: number | null
): string {
  if (settings.currency === 'INR' && inrRate) {
    const inr = Math.round(usd * inrRate);
    return `₹${inr.toLocaleString('en-IN')} INR ($${usd.toFixed(2)} USD)`;
  }
  return `$${usd.toFixed(2)} USD`;
}

// Gemini Function Declarations for Atlas (Main AI Manager)
const getWorkspaceSnapshotTool: FunctionDeclaration = {
  name: 'get_workspace_snapshot',
  description:
    'Read the current live workspace snapshot: active & completed projects with computed financials (budget, agreed revenue, received cash, remaining receivable, expenses, net profit, margin %), overall workspace financial summary, all AI employees (with current customized names and roles), recent & active tasks, pending CEO approvals, and recent/today office activities.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      focus: {
        type: Type.STRING,
        description:
          'Optional focus filter: "all", "projects", "finances", "employees", "tasks", "approvals", or "activities".',
      },
    },
  },
};

const assignTaskTool: FunctionDeclaration = {
  name: 'assign_task',
  description:
    'Assign a task to an AI employee in the workspace. Creates a real tracked task record and activity log entry.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      employeeIdOrName: {
        type: Type.STRING,
        description:
          'Target AI employee ID (e.g. "finance", "client", "creative", "video", "photo", "graphic", "audio", "quality", "delivery", "director") or their current display name.',
      },
      title: {
        type: Type.STRING,
        description: 'Concise task title (5 to 80 characters).',
      },
      instructions: {
        type: Type.STRING,
        description: 'Detailed instructions for the employee.',
      },
      projectIdOrName: {
        type: Type.STRING,
        description: 'Optional linked project ID or project name.',
      },
      status: {
        type: Type.STRING,
        description: 'Initial status: "Pending", "Assigned", or "In Progress".',
      },
    },
    required: ['employeeIdOrName', 'title', 'instructions'],
  },
};

const executeEmployeeWorkTool: FunctionDeclaration = {
  name: 'execute_employee_work',
  description:
    'Assign a brief/analytical/reporting task to a specialist AI employee and immediately run AI execution on their behalf using live workspace context (e.g., asking Ledger/Finance to prepare a financial report or review expenses, asking Orion/Vega for a production plan, etc.). Saves the task as Completed (or Failed on error) with full output and activity log.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      employeeIdOrName: {
        type: Type.STRING,
        description: 'Target AI employee ID or current display name.',
      },
      title: {
        type: Type.STRING,
        description: 'Short task title.',
      },
      instructions: {
        type: Type.STRING,
        description: 'Detailed instructions for what the specialist should analyze, draft, or prepare.',
      },
      projectIdOrName: {
        type: Type.STRING,
        description: 'Optional related project ID or name.',
      },
    },
    required: ['employeeIdOrName', 'title', 'instructions'],
  },
};

const updateTaskStatusTool: FunctionDeclaration = {
  name: 'update_task_status',
  description: 'Update the status of an existing task in the workspace.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      taskId: {
        type: Type.STRING,
        description: 'ID of the existing task to update.',
      },
      status: {
        type: Type.STRING,
        description:
          'New status: "Pending", "Assigned", "In Progress", "Completed", "Failed", or "Awaiting Approval".',
      },
      note: {
        type: Type.STRING,
        description: 'Optional status update note.',
      },
    },
    required: ['taskId', 'status'],
  },
};

const requestCeoApprovalTool: FunctionDeclaration = {
  name: 'request_ceo_approval',
  description:
    'Create an explicit CEO Approval Request before executing any sensitive, destructive, financial commitment, external communication, or irreversible action (such as deleting a project/record, emailing a client externally, approving a vendor payout/commitment). NEVER execute those actions directly without calling this tool first.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      actionType: {
        type: Type.STRING,
        description:
          'One of: "delete_project", "delete_record", "external_communication", "financial_commitment", "irreversible_action", "other".',
      },
      title: {
        type: Type.STRING,
        description: 'Short approval request title.',
      },
      description: {
        type: Type.STRING,
        description: 'Clear explanation of what will happen if the CEO approves.',
      },
      targetId: {
        type: Type.STRING,
        description: 'Optional ID of the record/project targeted by this action.',
      },
      targetKind: {
        type: Type.STRING,
        description: 'Optional kind: "project", "client", "transaction", "task", "file".',
      },
      requestedByEmployeeId: {
        type: Type.STRING,
        description: 'Employee ID initiating this request (default "director").',
      },
    },
    required: ['actionType', 'title', 'description'],
  },
};

const ATLAS_TOOLS = [
  {
    functionDeclarations: [
      getWorkspaceSnapshotTool,
      assignTaskTool,
      executeEmployeeWorkTool,
      updateTaskStatusTool,
      requestCeoApprovalTool,
    ],
  },
];

function findEmployeeMatch(state: WorkspaceState, idOrName: string) {
  const q = idOrName.trim().toLowerCase();
  return (
    state.employees.find((e) => e.id.toLowerCase() === q) ||
    state.employees.find((e) => e.name.toLowerCase() === q) ||
    state.employees.find(
      (e) => e.role.toLowerCase().includes(q) || e.department.toLowerCase().includes(q)
    ) ||
    state.employees[0]
  );
}

function findProjectMatch(state: WorkspaceState, idOrName?: string): AgencyRecord | undefined {
  if (!idOrName || !idOrName.trim()) return undefined;
  const q = idOrName.trim().toLowerCase();
  return state.records.find(
    (r) =>
      r.kind === 'project' &&
      (r.id.toLowerCase() === q || r.payload.name.toLowerCase().includes(q))
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Public Supabase client configuration (Project URL + Publishable Key only)
  app.get('/api/auth/config', (_req, res) => {
    const { url, publishableKey } = getSupabaseServerConfig();
    res.json({
      configured: Boolean(url && publishableKey),
      supabaseUrl: url,
      supabasePublishableKey: publishableKey,
    });
  });

  // Check whether Supabase SQL schema tables have been provisioned in the user's Supabase project
  app.get('/api/system/database-status', requireSupabaseAuth, async (req: AuthedRequest, res) => {
    const { url, publishableKey } = getSupabaseServerConfig();
    if (!url || !publishableKey || !req.accessToken) {
      res.json({
        supabaseConfigured: false,
        tablesReady: false,
        mode: 'user-isolated-local',
        message:
          'Running with user-isolated workspace persistence. Configure Supabase URL + Publishable Key and apply supabase/schema.sql to inspect cloud tables.',
      });
      return;
    }

    try {
      const checkRes = await fetch(`${url}/rest/v1/projects?select=id&limit=1`, {
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${req.accessToken}`,
        },
        signal: AbortSignal.timeout(4000),
      });
      if (checkRes.ok) {
        res.json({
          supabaseConfigured: true,
          tablesReady: true,
          mode: 'hybrid-synced',
          message: 'Supabase Auth and PostgreSQL RLS tables are reachable.',
        });
        return;
      }
      res.json({
        supabaseConfigured: true,
        tablesReady: false,
        mode: 'user-isolated-local',
        message:
          'Supabase Auth is active. Run supabase/schema.sql in your Supabase SQL Editor if you also want normalized cloud PostgreSQL tables.',
      });
    } catch {
      res.json({
        supabaseConfigured: true,
        tablesReady: false,
        mode: 'user-isolated-local',
        message:
          'Supabase Auth is active; cloud PostgreSQL tables could not be verified.',
      });
    }
  });

  // Get full workspace state (strictly scoped to authenticated user)
  app.get('/api/workspace', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    res.json(readUserWorkspace(userId));
  });

  // Update workspace settings
  app.put('/api/workspace/settings', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const body = req.body as Partial<WorkspaceSettings>;

    const nextSettings: WorkspaceSettings = {
      workspaceName:
        typeof body.workspaceName === 'string' && body.workspaceName.trim()
          ? body.workspaceName.trim()
          : state.settings.workspaceName,
      billingEmail:
        typeof body.billingEmail === 'string'
          ? body.billingEmail.trim()
          : state.settings.billingEmail,
      ownerName:
        typeof body.ownerName === 'string' && body.ownerName.trim()
          ? body.ownerName.trim()
          : state.settings.ownerName,
      ownerTitle:
        typeof body.ownerTitle === 'string' && body.ownerTitle.trim()
          ? body.ownerTitle.trim()
          : state.settings.ownerTitle,
      theme:
        body.theme === 'light' || body.theme === 'dark' || body.theme === 'system'
          ? body.theme
          : state.settings.theme,
      currency:
        body.currency === 'USD' || body.currency === 'INR'
          ? body.currency
          : state.settings.currency,
      customExchangeRate:
        body.customExchangeRate === null
          ? null
          : typeof body.customExchangeRate === 'number' &&
              Number.isFinite(body.customExchangeRate) &&
              body.customExchangeRate > 0
            ? body.customExchangeRate
            : state.settings.customExchangeRate,
      useCustomRate:
        typeof body.useCustomRate === 'boolean'
          ? body.useCustomRate
          : state.settings.useCustomRate,
    };

    state.settings = nextSettings;
    writeUserWorkspace(userId, state);
    res.json(state.settings);
  });

  // Update AI employee display name and job title
  app.put('/api/staff/:id', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const idx = state.employees.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Staff member not found' });
      return;
    }

    const { name, role } = req.body as { name?: string; role?: string };
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanRole = typeof role === 'string' ? role.trim() : '';

    if (!cleanName || !cleanRole) {
      res.status(400).json({ error: 'Display name and job title are required' });
      return;
    }

    state.employees[idx] = {
      ...state.employees[idx],
      name: cleanName,
      role: cleanRole,
    };

    writeUserWorkspace(userId, state);
    res.json(state.employees[idx]);
  });

  // Create a record (client, project, transaction, task, activity, file)
  app.post('/api/records', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const { kind, payload } = req.body as {
      kind?: RecordKind;
      payload?: AgencyRecordPayload;
    };

    const validKinds: RecordKind[] = [
      'client',
      'project',
      'transaction',
      'task',
      'activity',
      'file',
    ];
    if (!kind || !validKinds.includes(kind) || !payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Invalid record payload' });
      return;
    }

    const record: AgencyRecord = {
      id: crypto.randomUUID(),
      kind,
      payload,
      created_at: new Date().toISOString(),
    };

    state.records = [record, ...state.records];
    writeUserWorkspace(userId, state);
    res.status(201).json(record);
  });

  // Update an existing record
  app.put('/api/records/:id', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const idx = state.records.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Record not found' });
      return;
    }

    const { payload } = req.body as { payload?: AgencyRecordPayload };
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Invalid payload' });
      return;
    }

    state.records[idx] = {
      ...state.records[idx],
      payload: {
        ...payload,
        updatedAt: new Date().toISOString(),
      },
    };

    writeUserWorkspace(userId, state);
    res.json(state.records[idx]);
  });

  // Delete a record
  app.delete('/api/records/:id', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const next = state.records.filter((r) => r.id !== req.params.id);
    if (next.length === state.records.length) {
      res.status(404).json({ error: 'Record not found' });
      return;
    }
    state.records = next;
    writeUserWorkspace(userId, state);
    res.json({ ok: true });
  });

  // Live USD -> INR exchange rate endpoint
  app.get('/api/exchange-rate', async (req, res) => {
    if (req.query.refresh === '1') {
      rateCache = null;
    }
    const info = await fetchLiveUsdToInr();
    res.json({
      base: 'USD',
      target: 'INR',
      ...info,
    });
  });

  // Conversations CRUD
  app.get('/api/conversations', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const state = readUserWorkspace(getReqUserId(req));
    res.json(state.conversations);
  });

  app.post('/api/conversations', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const rawTitle = (req.body as { title?: string })?.title;
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: crypto.randomUUID(),
      title: typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim().slice(0, 60) : 'New conversation',
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    state.conversations = [conv, ...state.conversations];
    writeUserWorkspace(userId, state);
    res.status(201).json(conv);
  });

  app.post('/api/conversations/:id/clear', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const idx = state.conversations.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    state.conversations[idx] = {
      ...state.conversations[idx],
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    writeUserWorkspace(userId, state);
    res.json(state.conversations[idx]);
  });

  app.delete('/api/conversations/:id', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const next = state.conversations.filter((c) => c.id !== req.params.id);
    if (next.length === state.conversations.length) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    state.conversations = next;
    writeUserWorkspace(userId, state);
    res.json({ ok: true });
  });

  // CEO Approval Decision Endpoint
  app.post('/api/approvals/:id/decision', requireSupabaseAuth, (req: AuthedRequest, res) => {
    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const idx = state.approvals.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Approval request not found' });
      return;
    }

    const { decision, note } = req.body as {
      decision?: 'Approved' | 'Rejected';
      note?: string;
    };
    if (decision !== 'Approved' && decision !== 'Rejected') {
      res.status(400).json({ error: 'Decision must be Approved or Rejected' });
      return;
    }

    const approval = state.approvals[idx];
    if (approval.status !== 'Awaiting Approval') {
      res.status(409).json({ error: `Request was already ${approval.status.toLowerCase()}` });
      return;
    }

    const now = new Date().toISOString();
    const updatedApproval: ApprovalRequest = {
      ...approval,
      status: decision,
      decidedAt: now,
      decisionNote: typeof note === 'string' ? note.trim() : undefined,
    };
    state.approvals[idx] = updatedApproval;

    // Execute authorized action if approved
    let actionSummary = '';
    if (
      decision === 'Approved' &&
      (approval.actionType === 'delete_project' || approval.actionType === 'delete_record') &&
      approval.targetId
    ) {
      const targetRec = state.records.find((r) => r.id === approval.targetId);
      if (targetRec) {
        state.records = state.records.filter((r) => r.id !== approval.targetId);
        actionSummary = `CEO approved deletion of "${targetRec.payload.name}"`;
      } else {
        actionSummary = `CEO approved "${approval.title}" (record already removed)`;
      }
    } else if (decision === 'Approved') {
      actionSummary = `CEO approved: ${approval.title}`;
    } else {
      actionSummary = `CEO rejected: ${approval.title}`;
    }

    // Update linked task status if present
    if (approval.taskId) {
      state.records = state.records.map((r) =>
        r.id === approval.taskId && r.kind === 'task'
          ? {
              ...r,
              payload: {
                ...r.payload,
                status: decision === 'Approved' ? 'Completed' : 'Failed',
                output: actionSummary,
                updatedAt: now,
              },
            }
          : r
      );
    }

    const actRecord: AgencyRecord = {
      id: crypto.randomUUID(),
      kind: 'activity',
      payload: {
        name: actionSummary,
        employee: approval.requestedByEmployeeId || 'director',
        date: now,
      },
      created_at: now,
    };
    state.records = [actRecord, ...state.records];

    writeUserWorkspace(userId, state);
    res.json({
      approval: updatedApproval,
      approvals: state.approvals,
      records: state.records,
    });
  });

  // CEO <-> Atlas AI Manager Chat Endpoint
  app.post('/api/atlas/chat', requireSupabaseAuth, async (req: AuthedRequest, res) => {
    const { conversationId, message } = req.body as {
      conversationId?: string;
      message?: string;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Please enter a message for Atlas.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Atlas cannot run AI reasoning until GEMINI_API_KEY is added in Secrets.',
      });
      return;
    }

    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const now = new Date().toISOString();

    let convIndex = conversationId
      ? state.conversations.findIndex((c) => c.id === conversationId)
      : -1;

    if (convIndex === -1) {
      const newConv: Conversation = {
        id: crypto.randomUUID(),
        title: message.trim().slice(0, 48),
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      state.conversations = [newConv, ...state.conversations];
      convIndex = 0;
    }

    const conv = state.conversations[convIndex];
    if (conv.messages.length === 0 && conv.title === 'New conversation') {
      conv.title = message.trim().slice(0, 48);
    }

    const ceoMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'ceo',
      content: message.trim(),
      createdAt: now,
    };
    conv.messages = [...conv.messages, ceoMsg];
    conv.updatedAt = now;

    const rateInfo = await fetchLiveUsdToInr();
    const effectiveRate = resolveEffectiveInrRate(state.settings, rateInfo.rate);
    const atlasStaff =
      state.employees.find((e) => e.id === 'director') ?? state.employees[0];

    const createdTaskIds: string[] = [];
    const createdApprovalIds: string[] = [];
    const toolActions: string[] = [];

    const employeeRoster = state.employees
      .map((e) => `- ${e.name} (id: "${e.id}", role: "${e.role}", dept: "${e.department}")`)
      .join('\n');

    const systemInstruction = [
      `You are ${atlasStaff.name}, serving as ${atlasStaff.role} and central AI Office Manager at "${state.settings.workspaceName}".`,
      `You report directly to the human CEO (${req.authUser?.name || state.settings.ownerName}).`,
      `Today's UTC timestamp is ${now}. Display currency preference: ${state.settings.currency}${effectiveRate ? ` (1 USD = ₹${effectiveRate.toFixed(2)})` : ''}.`,
      `\nCurrent AI Team Roster (use exact current display names):\n${employeeRoster}`,
      `\nCore Operating Rules:`,
      `1. Always call get_workspace_snapshot before answering questions about projects, finances, team workload, tasks, activities, or pending approvals.`,
      `2. To delegate work, use assign_task (for queued workflow tasks) or execute_employee_work (when the CEO wants an employee like ${state.employees.find((e) => e.id === 'finance')?.name || 'Ledger'} or a creative specialist to analyze data, review expenses, or prepare a report right away).`,
      `3. CEO APPROVAL GATE: Never delete projects/records, send external communications, commit money/payouts, or run irreversible actions yourself. Instead, ALWAYS call request_ceo_approval so the CEO can explicitly Approve or Reject.`,
      `4. HONESTY ABOUT LIMITATIONS: Never pretend external integrations (email sending, Slack, Stripe payouts, cloud rendering) executed if they are not connected. State clearly what is tracked inside EditFlow AI and what requires manual action or an integration.`,
      `5. If the CEO's instruction is ambiguous (e.g., unclear which project or missing budget details), ask a short, direct clarifying question.`,
      `6. Present financial figures in the user's preferred currency (${state.settings.currency}) clearly, keeping Received Cash separate from Agreed Revenue and Pending Receivables.`,
    ].join('\n');

    // Build recent history into Gemini Contents
    const recentHistory = conv.messages.slice(-14);
    const contents: Content[] = recentHistory.map((m) => ({
      role: m.role === 'ceo' ? 'user' : 'model',
      parts: [{ text: m.content }],
    }));

    try {
      let currentContents = contents;
      let finalReply = '';

      for (let step = 0; step < 5; step++) {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: currentContents,
          config: {
            systemInstruction,
            tools: ATLAS_TOOLS,
          },
        });

        const calls = response.functionCalls;
        const candidateContent = response.candidates?.[0]?.content;

        if (!calls || calls.length === 0) {
          finalReply = response.text?.trim() || 'Done.';
          break;
        }

        if (!candidateContent) {
          finalReply = response.text?.trim() || 'Completed requested workspace updates.';
          break;
        }

        const functionResponseParts = [];

        for (const call of calls) {
          const args = (call.args || {}) as Record<string, unknown>;
          let resultPayload: Record<string, unknown> = {};

          if (call.name === 'get_workspace_snapshot') {
            const summary = computeWorkspaceFinancials(state.records, {
              monthPrefix: now.slice(0, 7),
              yearPrefix: now.slice(0, 4),
            });
            const projects = state.records
              .filter((r) => r.kind === 'project')
              .map((p) => {
                const fin = computeProjectFinancials(p, state.records);
                return {
                  id: p.id,
                  name: p.payload.name,
                  client: p.payload.client,
                  category: p.payload.category,
                  status: p.payload.status,
                  progress: p.payload.progress ?? 0,
                  startDate: p.payload.startDate,
                  deadline: p.payload.deadline,
                  assignedEmployees: (p.payload.employees ?? []).map(
                    (id) => state.employees.find((e) => e.id === id)?.name || id
                  ),
                  budgetDisplay: formatMoneyForPrompt(fin.projectBudget, state.settings, effectiveRate),
                  agreedRevenueDisplay: formatMoneyForPrompt(fin.agreedRevenue, state.settings, effectiveRate),
                  amountReceivedDisplay: formatMoneyForPrompt(fin.amountReceived, state.settings, effectiveRate),
                  remainingReceivableDisplay: formatMoneyForPrompt(fin.remainingReceivable, state.settings, effectiveRate),
                  expensesDisplay: formatMoneyForPrompt(fin.totalExpenses, state.settings, effectiveRate),
                  netProfitDisplay: formatMoneyForPrompt(fin.netProfit, state.settings, effectiveRate),
                  profitMarginPercent: fin.profitMargin,
                  budgetRemainingDisplay: formatMoneyForPrompt(fin.budgetRemaining, state.settings, effectiveRate),
                };
              });

            const tasks = state.records
              .filter((r) => r.kind === 'task')
              .slice(0, 25)
              .map((t) => ({
                id: t.id,
                title: t.payload.name,
                status: t.payload.status,
                employee: state.employees.find((e) => e.id === t.payload.employee)?.name || t.payload.employee,
                projectId: t.payload.projectId,
                createdAt: t.created_at,
                hasOutput: Boolean(t.payload.output),
              }));

            const activities = state.records
              .filter((r) => r.kind === 'activity')
              .slice(0, 15)
              .map((a) => ({
                summary: a.payload.name,
                employee: state.employees.find((e) => e.id === a.payload.employee)?.name || a.payload.employee,
                date: a.payload.date || a.created_at,
              }));

            resultPayload = {
              currency: state.settings.currency,
              exchangeRateUsdToInr: effectiveRate,
              financialOverview: {
                totalAgreedRevenue: formatMoneyForPrompt(summary.totalAgreedRevenueUsd, state.settings, effectiveRate),
                receivedRevenueCash: formatMoneyForPrompt(summary.receivedRevenueUsd, state.settings, effectiveRate),
                pendingInvoices: formatMoneyForPrompt(summary.pendingInvoicesUsd, state.settings, effectiveRate),
                remainingReceivables: formatMoneyForPrompt(summary.totalRemainingReceivablesUsd, state.settings, effectiveRate),
                totalExpenses: formatMoneyForPrompt(summary.totalExpensesUsd, state.settings, effectiveRate),
                netProfit: formatMoneyForPrompt(summary.netProfitUsd, state.settings, effectiveRate),
                profitMarginPercent: summary.profitMargin,
                currentMonthRevenue: formatMoneyForPrompt(summary.monthlyRevenueUsd, state.settings, effectiveRate),
                currentMonthExpenses: formatMoneyForPrompt(summary.monthlyExpensesUsd, state.settings, effectiveRate),
                currentMonthNetProfit: formatMoneyForPrompt(summary.monthlyNetProfitUsd, state.settings, effectiveRate),
                yearlyRevenue: formatMoneyForPrompt(summary.yearlyRevenueUsd, state.settings, effectiveRate),
                yearlyExpenses: formatMoneyForPrompt(summary.yearlyExpensesUsd, state.settings, effectiveRate),
                expensesByCategory: summary.expensesByCategory.map((c) => ({
                  category: c.label,
                  amount: formatMoneyForPrompt(c.amountUsd, state.settings, effectiveRate),
                })),
              },
              projects,
              employees: state.employees.map((e) => ({
                id: e.id,
                name: e.name,
                role: e.role,
                department: e.department,
                activeTasks: state.records.filter(
                  (r) =>
                    r.kind === 'task' &&
                    r.payload.employee === e.id &&
                    !['Completed', 'Failed'].includes(r.payload.status ?? '')
                ).length,
              })),
              tasks,
              pendingApprovals: state.approvals.filter((a) => a.status === 'Awaiting Approval'),
              recentActivities: activities,
            };
            toolActions.push('Inspected live workspace snapshot');
          } else if (call.name === 'assign_task') {
            const emp = findEmployeeMatch(state, String(args.employeeIdOrName || 'director'));
            const proj = findProjectMatch(state, String(args.projectIdOrName || ''));
            const title = String(args.title || 'Assigned agency task').trim().slice(0, 80);
            const instructions = String(args.instructions || title).trim();
            const rawStatus = String(args.status || 'Assigned');
            const status = ['Pending', 'Assigned', 'In Progress'].includes(rawStatus)
              ? rawStatus
              : 'Assigned';
            const taskNow = new Date().toISOString();

            const taskRec: AgencyRecord = {
              id: crypto.randomUUID(),
              kind: 'task',
              payload: {
                name: title,
                notes: instructions,
                employee: emp.id,
                assignedBy: atlasStaff.id,
                projectId: proj?.id || '',
                status,
                updatedAt: taskNow,
              },
              created_at: taskNow,
            };
            const actRec: AgencyRecord = {
              id: crypto.randomUUID(),
              kind: 'activity',
              payload: {
                name: `${atlasStaff.name} assigned task to ${emp.name}: ${title}`,
                employee: emp.id,
                date: taskNow,
              },
              created_at: taskNow,
            };

            state.records = [taskRec, actRec, ...state.records];
            createdTaskIds.push(taskRec.id);
            toolActions.push(`Assigned "${title}" to ${emp.name}`);
            resultPayload = {
              ok: true,
              taskId: taskRec.id,
              employeeName: emp.name,
              employeeRole: emp.role,
              status,
              projectName: proj?.payload.name || null,
            };
          } else if (call.name === 'execute_employee_work') {
            const emp = findEmployeeMatch(state, String(args.employeeIdOrName || 'finance'));
            const proj = findProjectMatch(state, String(args.projectIdOrName || ''));
            const title = String(args.title || 'Specialist analysis').trim().slice(0, 80);
            const instructions = String(args.instructions || title).trim();
            const summary = computeWorkspaceFinancials(state.records, {
              monthPrefix: now.slice(0, 7),
              yearPrefix: now.slice(0, 4),
            });

            const specialistContext = [
              `You are ${emp.name}, ${emp.role} (${emp.department}) at ${state.settings.workspaceName}.`,
              `Role: ${emp.description}`,
              `Responsibilities: ${emp.responsibilities.join(', ')}.`,
              proj
                ? `Linked project: ${proj.payload.name} (Client: ${proj.payload.client}, Status: ${proj.payload.status}, Notes: ${proj.payload.notes}).`
                : '',
              `Financial metrics context (${state.settings.currency}): Received Revenue=${formatMoneyForPrompt(summary.receivedRevenueUsd, state.settings, effectiveRate)}, Expenses=${formatMoneyForPrompt(summary.totalExpensesUsd, state.settings, effectiveRate)}, Net Profit=${formatMoneyForPrompt(summary.netProfitUsd, state.settings, effectiveRate)}, Pending Receivables=${formatMoneyForPrompt(summary.totalRemainingReceivablesUsd, state.settings, effectiveRate)}.`,
              `Recent transactions: ${state.records
                .filter((r) => r.kind === 'transaction')
                .slice(0, 12)
                .map(
                  (t) =>
                    `${t.payload.date} | ${t.payload.type} | ${t.payload.name} | ${formatMoneyForPrompt(t.payload.amount ?? 0, state.settings, effectiveRate)} | ${t.payload.status}`
                )
                .join('; ')}`,
            ]
              .filter(Boolean)
              .join('\n');

            const workNow = new Date().toISOString();
            try {
              const subRes = await ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: `${specialistContext}\n\nCEO/Manager Assignment:\n${instructions}`,
              });
              const output = subRes.text?.trim() || 'Completed without additional notes.';
              const taskRec: AgencyRecord = {
                id: crypto.randomUUID(),
                kind: 'task',
                payload: {
                  name: title,
                  notes: instructions,
                  employee: emp.id,
                  assignedBy: atlasStaff.id,
                  projectId: proj?.id || '',
                  status: 'Completed',
                  output,
                  updatedAt: workNow,
                },
                created_at: workNow,
              };
              const actRec: AgencyRecord = {
                id: crypto.randomUUID(),
                kind: 'activity',
                payload: {
                  name: `${emp.name} completed task: ${title}`,
                  employee: emp.id,
                  date: workNow,
                },
                created_at: workNow,
              };
              state.records = [taskRec, actRec, ...state.records];
              createdTaskIds.push(taskRec.id);
              toolActions.push(`${emp.name} completed "${title}"`);
              resultPayload = {
                ok: true,
                taskId: taskRec.id,
                employeeName: emp.name,
                status: 'Completed',
                output,
              };
            } catch (subErr) {
              const errMsg =
                subErr instanceof Error ? subErr.message : 'Specialist execution failed';
              const failedTask: AgencyRecord = {
                id: crypto.randomUUID(),
                kind: 'task',
                payload: {
                  name: title,
                  notes: instructions,
                  employee: emp.id,
                  assignedBy: atlasStaff.id,
                  projectId: proj?.id || '',
                  status: 'Failed',
                  error: errMsg,
                  updatedAt: workNow,
                },
                created_at: workNow,
              };
              state.records = [failedTask, ...state.records];
              createdTaskIds.push(failedTask.id);
              resultPayload = {
                ok: false,
                taskId: failedTask.id,
                employeeName: emp.name,
                status: 'Failed',
                error: errMsg,
              };
            }
          } else if (call.name === 'update_task_status') {
            const tId = String(args.taskId || '');
            const nextStatus = String(args.status || 'In Progress');
            const taskIdx = state.records.findIndex((r) => r.id === tId && r.kind === 'task');
            if (taskIdx === -1) {
              resultPayload = { ok: false, error: 'Task not found' };
            } else {
              const updNow = new Date().toISOString();
              state.records[taskIdx] = {
                ...state.records[taskIdx],
                payload: {
                  ...state.records[taskIdx].payload,
                  status: nextStatus,
                  notes: args.note
                    ? `${state.records[taskIdx].payload.notes || ''}\n[Update]: ${String(args.note)}`.trim()
                    : state.records[taskIdx].payload.notes,
                  updatedAt: updNow,
                },
              };
              const actRec: AgencyRecord = {
                id: crypto.randomUUID(),
                kind: 'activity',
                payload: {
                  name: `Task "${state.records[taskIdx].payload.name}" marked ${nextStatus}`,
                  employee: state.records[taskIdx].payload.employee || atlasStaff.id,
                  date: updNow,
                },
                created_at: updNow,
              };
              state.records = [actRec, ...state.records];
              toolActions.push(`Marked "${state.records[taskIdx].payload.name}" as ${nextStatus}`);
              resultPayload = { ok: true, taskId: tId, status: nextStatus };
            }
          } else if (call.name === 'request_ceo_approval') {
            const validActionTypes: ApprovalActionType[] = [
              'delete_project',
              'delete_record',
              'external_communication',
              'financial_commitment',
              'irreversible_action',
              'other',
            ];
            const rawAction = String(args.actionType || 'other') as ApprovalActionType;
            const actionType = validActionTypes.includes(rawAction) ? rawAction : 'other';
            const title = String(args.title || 'CEO approval required').trim();
            const description = String(args.description || '').trim();
            const targetId = args.targetId ? String(args.targetId) : undefined;
            const targetKind = args.targetKind ? (String(args.targetKind) as RecordKind) : undefined;
            const empId = args.requestedByEmployeeId
              ? findEmployeeMatch(state, String(args.requestedByEmployeeId)).id
              : atlasStaff.id;
            const appNow = new Date().toISOString();
            const approvalId = crypto.randomUUID();
            const taskId = crypto.randomUUID();

            const taskRec: AgencyRecord = {
              id: taskId,
              kind: 'task',
              payload: {
                name: title,
                notes: description,
                employee: empId,
                assignedBy: atlasStaff.id,
                projectId: targetKind === 'project' ? targetId : undefined,
                status: 'Awaiting Approval',
                updatedAt: appNow,
              },
              created_at: appNow,
            };

            const approvalRec: ApprovalRequest = {
              id: approvalId,
              title,
              description,
              actionType,
              targetId,
              targetKind,
              requestedByEmployeeId: empId,
              conversationId: conv.id,
              taskId,
              status: 'Awaiting Approval',
              createdAt: appNow,
            };

            const actRec: AgencyRecord = {
              id: crypto.randomUUID(),
              kind: 'activity',
              payload: {
                name: `Awaiting CEO approval: ${title}`,
                employee: empId,
                date: appNow,
              },
              created_at: appNow,
            };

            state.approvals = [approvalRec, ...state.approvals];
            state.records = [taskRec, actRec, ...state.records];
            createdTaskIds.push(taskId);
            createdApprovalIds.push(approvalId);
            toolActions.push(`Requested CEO approval: ${title}`);
            resultPayload = {
              ok: true,
              approvalId,
              taskId,
              status: 'Awaiting Approval',
            };
          }

          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: resultPayload,
            },
          });
        }

        currentContents = [
          ...currentContents,
          candidateContent,
          { role: 'user', parts: functionResponseParts },
        ];
      }

      if (!finalReply) {
        finalReply =
          'I processed your request and updated the workspace records. Let me know if you would like more details.';
      }

      const replyTime = new Date().toISOString();
      const atlasMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'atlas',
        content: finalReply,
        createdAt: replyTime,
        delegatedTaskIds: createdTaskIds.length ? createdTaskIds : undefined,
        approvalIds: createdApprovalIds.length ? createdApprovalIds : undefined,
        toolActions: toolActions.length ? toolActions : undefined,
      };

      conv.messages = [...conv.messages, atlasMsg];
      conv.updatedAt = replyTime;
      state.conversations[convIndex] = conv;
      writeUserWorkspace(userId, state);

      res.json({
        conversation: conv,
        reply: atlasMsg,
        approvals: state.approvals,
        records: state.records,
      });
    } catch (err) {
      console.error('Atlas chat error:', err);
      const errMsg =
        err instanceof Error ? err.message : 'Atlas could not complete the request.';
      res.status(500).json({ error: errMsg });
    }
  });

  // Server-side AI text assistant using Gemini API (Employees & Studio)
  app.post('/api/ai/assist', requireSupabaseAuth, async (req: AuthedRequest, res) => {
    const { employeeId, instructions, projectId } = req.body as {
      employeeId?: string;
      instructions?: string;
      projectId?: string;
    };

    if (!instructions || instructions.trim().length < 5) {
      res.status(400).json({ error: 'Please provide at least 5 characters of instructions.' });
      return;
    }

    const userId = getReqUserId(req);
    const state = readUserWorkspace(userId);
    const staff = state.employees.find((e) => e.id === employeeId) ?? state.employees[0];
    const project = projectId
      ? state.records.find((r) => r.id === projectId && r.kind === 'project')
      : undefined;

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Secrets to enable live AI generation.',
      });
      return;
    }

    try {
      const systemContext = [
        `You are ${staff.name}, serving as ${staff.role} (${staff.department}) at ${state.settings.workspaceName}.`,
        `Role description: ${staff.description}`,
        `Core responsibilities: ${staff.responsibilities.join(', ')}.`,
        project
          ? `Linked project: "${project.payload.name}" for client "${project.payload.client}" (${project.payload.category}, status: ${project.payload.status}).`
          : '',
        `Provide a concise, actionable, studio-grade production response tailored strictly to the user's instructions.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${systemContext}\n\nUser instructions:\n${instructions.trim()}`,
      });

      const output = response.text?.trim() || 'No output returned.';
      const now = new Date().toISOString();
      const taskRecord: AgencyRecord = {
        id: crypto.randomUUID(),
        kind: 'task',
        payload: {
          name: instructions.trim().slice(0, 70),
          notes: instructions.trim(),
          employee: staff.id,
          projectId: projectId || '',
          status: 'Completed',
          output,
          updatedAt: now,
        },
        created_at: now,
      };

      const activityRecord: AgencyRecord = {
        id: crypto.randomUUID(),
        kind: 'activity',
        payload: {
          name: `${staff.name} completed AI brief: ${instructions.trim().slice(0, 42)}`,
          employee: staff.id,
          date: now,
        },
        created_at: now,
      };

      state.records = [taskRecord, activityRecord, ...state.records];
      writeUserWorkspace(userId, state);

      res.json({ output, task: taskRecord, activity: activityRecord });
    } catch (err) {
      console.error('Gemini assist error:', err);
      res.status(500).json({ error: 'The AI request could not complete.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EditFlow AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
