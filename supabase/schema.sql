-- EditFlow AI — Supabase PostgreSQL Schema & Row-Level Security
-- Run this script inside your Supabase Dashboard -> SQL Editor to provision
-- normalized relational tables scoped per authenticated CEO user (auth.uid()).

create extension if not exists "pgcrypto";

-- 1. Workspace Settings
create table if not exists public.workspace_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace_name text not null default 'EditFlow AI',
  billing_email text not null default '',
  owner_name text not null default 'Agency owner',
  owner_title text not null default 'CEO & Founder',
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  currency text not null default 'USD' check (currency in ('USD', 'INR')),
  custom_exchange_rate numeric(12, 4),
  use_custom_rate boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2. Clients
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  company text default '',
  email text default '',
  phone text default '',
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. AI Employees
create table if not exists public.ai_employees (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  role text not null,
  default_name text not null,
  default_role text not null,
  department text not null,
  description text not null default '',
  responsibilities jsonb not null default '[]'::jsonb,
  tone text not null default 'blue',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 4. Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  name text not null,
  client_name text default '',
  description text default '',
  category text default 'Video editing',
  status text not null default 'New Order',
  progress integer not null default 0 check (progress between 0 and 100),
  budget_usd numeric(14, 2) not null default 0,
  agreed_revenue_usd numeric(14, 2) not null default 0,
  start_date date,
  deadline date,
  assigned_employee_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  employee_id text not null,
  title text not null,
  instructions text default '',
  status text not null default 'Pending' check (
    status in (
      'Pending', 'Assigned', 'In Progress', 'Completed', 'Failed', 'Awaiting Approval',
      'Available', 'Working', 'Waiting for approval', 'Error', 'Offline'
    )
  ),
  assigned_by text not null default 'director',
  output text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Conversations & Messages (CEO <-> Atlas AI Manager)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('ceo', 'atlas')),
  content text not null,
  delegated_task_ids jsonb not null default '[]'::jsonb,
  approval_ids jsonb not null default '[]'::jsonb,
  tool_actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. Revenue Transactions
create table if not exists public.revenue_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  description text not null,
  amount_usd numeric(14, 2) not null,
  original_amount numeric(14, 2) not null,
  original_currency text not null default 'USD' check (original_currency in ('USD', 'INR')),
  exchange_rate_at_entry numeric(12, 4),
  payment_method text default 'Bank Transfer',
  payment_status text not null default 'Paid' check (payment_status in ('Paid', 'Pending')),
  payment_date date not null default current_date,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 8. Expense Transactions
create table if not exists public.expense_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  expense_name text not null,
  expense_category text not null default 'Operations',
  amount_usd numeric(14, 2) not null,
  original_amount numeric(14, 2) not null,
  original_currency text not null default 'USD' check (original_currency in ('USD', 'INR')),
  exchange_rate_at_entry numeric(12, 4),
  expense_date date not null default current_date,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 9. Financial Adjustments (explicit audit trail instead of arbitrary derived overrides)
create table if not exists public.financial_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  target_type text not null check (target_type in ('revenue', 'expense')),
  reason text not null,
  amount_usd numeric(14, 2) not null,
  original_amount numeric(14, 2) not null,
  original_currency text not null default 'USD' check (original_currency in ('USD', 'INR')),
  exchange_rate_at_entry numeric(12, 4),
  effective_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- 10. CEO Approval Queue & Activity Logs
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  action_type text not null,
  target_kind text,
  target_id uuid,
  title text not null,
  description text not null,
  requested_by_employee_id text not null default 'director',
  status text not null default 'Awaiting Approval' check (status in ('Awaiting Approval', 'Approved', 'Rejected')),
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  employee_id text not null default 'director',
  summary text not null,
  occurred_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_projects_user on public.projects(user_id);
create index if not exists idx_tasks_user_emp on public.tasks(user_id, employee_id);
create index if not exists idx_messages_conv on public.messages(conversation_id, created_at);
create index if not exists idx_rev_user_proj on public.revenue_transactions(user_id, project_id);
create index if not exists idx_exp_user_proj on public.expense_transactions(user_id, project_id);
create index if not exists idx_approvals_user_status on public.approvals(user_id, status);

-- Enable Row Level Security (strict multi-user isolation)
alter table public.workspace_settings enable row level security;
alter table public.clients enable row level security;
alter table public.ai_employees enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.revenue_transactions enable row level security;
alter table public.expense_transactions enable row level security;
alter table public.financial_adjustments enable row level security;
alter table public.approvals enable row level security;
alter table public.activity_logs enable row level security;

-- Owner-only policies (auth.uid() = user_id)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'workspace_settings', 'clients', 'ai_employees', 'projects', 'tasks',
    'conversations', 'messages', 'revenue_transactions', 'expense_transactions',
    'financial_adjustments', 'approvals', 'activity_logs'
  ] loop
    execute format('drop policy if exists "owner_all_%s" on public.%I', tbl, tbl);
    execute format(
      'create policy "owner_all_%s" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      tbl, tbl
    );
  end loop;
end $$;
