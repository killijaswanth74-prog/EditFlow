import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  CheckCircle2,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  LoaderCircle,
  Palette,
  Pencil,
  Plus,
  Video,
  X,
} from 'lucide-react';
import {
  EDITING_CATEGORIES,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  PROJECT_STATUSES,
  defaultEmployeesForCategory,
  progressForStatus,
} from '../data/defaults.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { AIEmployee, AgencyRecord, CurrencyCode, RecordKind } from '../types/agency.ts';

export const CATEGORY_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  'Video editing': Video,
  'Photo editing': ImageIcon,
  'Graphic design': Palette,
  'Audio editing': AudioLines,
  'Document editing': FileText,
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'outline' | 'ghost' | 'link' | 'destructive';
  size?: 'default' | 'sm' | 'icon';
}

export function Button({
  variant = 'default',
  size = 'default',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0';
  const variants: Record<string, string> = {
    default: 'bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90',
    outline:
      'border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--accent)]',
    ghost: 'text-[var(--foreground)] hover:bg-[var(--accent)]',
    link: 'text-[var(--primary)] underline-offset-4 hover:underline p-0 h-auto',
    destructive:
      'bg-[var(--destructive)] text-[var(--destructive-foreground)] hover:opacity-90',
  };
  const sizes: Record<string, string> = {
    default: 'h-9 px-4 py-2',
    sm: 'h-8 px-3 text-xs',
    icon: 'h-9 w-9 p-0',
  };

  return (
    <button
      className={`${base} ${variants[variant] || variants.default} ${
        variant === 'link' ? '' : sizes[size] || sizes.default
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  className = '',
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'var(--overlay)' }}
      onClick={() => onOpenChange(false)}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`relative w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--card-foreground)] p-6 shadow-2xl ${className}`}
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Close modal"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] cursor-pointer"
        >
          <X size={16} />
        </button>
        {title && <h2 className="dialog-title text-lg font-semibold pr-8">{title}</h2>}
        {description && (
          <p className="mt-1 mb-4 text-xs text-[var(--muted-foreground)]">{description}</p>
        )}
        {children}
      </div>
    </div>
  );
}

export function PageHeading({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = ['Completed', 'Approved', 'Delivered', 'Available', 'Paid'].includes(status)
    ? 'green'
    : [
          'Quality Check',
          'Waiting for approval',
          'Awaiting Approval',
          'Pending',
        ].includes(status)
      ? 'orange'
      : ['In Progress', 'Working', 'Assigned'].includes(status)
        ? 'blue'
        : ['Revision Required', 'Error', 'Failed', 'Rejected'].includes(status)
          ? 'pink'
          : 'neutral';

  return (
    <span className={`status-badge tone-${tone}`}>
      <span />
      {status}
    </span>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <FolderKanban size={20} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function RecordForm({
  kind,
  record,
  defaultTransactionType,
  onClose,
}: {
  kind: 'client' | 'project' | 'transaction';
  record?: AgencyRecord;
  defaultTransactionType?: 'Income' | 'Expense' | 'Adjustment';
  onClose: () => void;
}) {
  const {
    saveRecord,
    records,
    employees,
    notify,
    settings,
    effectiveInrRate,
    convertToUsd,
    convertFromUsd,
  } = useWorkspace();
  const [submitting, setSubmitting] = useState(false);
  const f = record?.payload;

  const [selectedEmployees, setSelectedEmployees] = useState<string[]>(
    () => f?.employees ?? []
  );
  const [txType, setTxType] = useState<string>(
    f?.type ?? defaultTransactionType ?? 'Income'
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(f?.projectId ?? '');
  const [txClient, setTxClient] = useState<string>(f?.client ?? '');

  const projectsList = records.filter((r) => r.kind === 'project');
  const clientsList = records.filter((r) => r.kind === 'client');

  const toDisplayNumber = (usdVal?: number) => {
    if (typeof usdVal !== 'number' || !Number.isFinite(usdVal)) return '';
    if (settings.currency === 'INR' && effectiveInrRate) {
      return Math.round(usdVal * effectiveInrRate);
    }
    return usdVal;
  };

  const toBaseUsd = (entered: number, entryCurrency: CurrencyCode): number => {
    if (entryCurrency === 'INR' && effectiveInrRate) {
      return Math.round((entered / effectiveInrRate) * 100) / 100;
    }
    if (entryCurrency === 'USD') {
      return Math.round(entered * 100) / 100;
    }
    return convertToUsd(entered);
  };

  const initialDisplayAmount =
    kind === 'transaction' && typeof f?.amount === 'number'
      ? f.originalAmount !== undefined && f.originalCurrency === settings.currency
        ? f.originalAmount
        : toDisplayNumber(f.amount)
      : '';

  function toggleAssignedEmployee(empId: string) {
    setSelectedEmployees((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const val = (key: string) => String(form.get(key) ?? '');
    setSubmitting(true);

    try {
      let payload: AgencyRecord['payload'] = { name: val('name').trim() };

      if (kind === 'client') {
        payload = {
          ...payload,
          email: val('email').trim(),
          phone: val('phone').trim(),
          company: val('company').trim(),
          notes: val('notes').trim(),
        };
      }

      if (kind === 'project') {
        const clientId = val('clientId');
        const clientRec = records.find((r) => r.id === clientId);
        const category = val('category');
        const status = val('status') || 'New Order';
        const entryCurrency = (val('projectCurrency') || settings.currency) as CurrencyCode;
        const budgetRaw = Number(val('budget') || 0);
        const revenueRaw = Number(val('agreedRevenue') || 0);

        const assignedList =
          selectedEmployees.length > 0
            ? selectedEmployees
            : record
              ? []
              : defaultEmployeesForCategory(category);

        payload = {
          ...payload,
          clientId,
          client: clientRec?.payload.company || clientRec?.payload.name || 'Unassigned',
          category,
          status,
          startDate: val('startDate') || f?.startDate || new Date().toISOString().slice(0, 10),
          deadline: val('deadline'),
          employees: assignedList,
          notes: val('notes').trim(),
          progress: progressForStatus(status),
          budget: toBaseUsd(Math.max(0, budgetRaw), entryCurrency),
          agreedRevenue: toBaseUsd(Math.max(0, revenueRaw), entryCurrency),
          budgetCurrency: entryCurrency,
          budgetOriginalAmount: Math.max(0, budgetRaw),
          agreedRevenueCurrency: entryCurrency,
          agreedRevenueOriginalAmount: Math.max(0, revenueRaw),
        };
      }

      if (kind === 'transaction') {
        const enteredAmount = Number(val('amount'));
        if (!Number.isFinite(enteredAmount) || (txType !== 'Adjustment' && enteredAmount <= 0)) {
          throw new Error('Please enter a valid positive amount');
        }
        if (txType === 'Adjustment' && enteredAmount === 0) {
          throw new Error('Adjustment amount cannot be zero');
        }

        const entryCurrency = (val('entryCurrency') || settings.currency) as CurrencyCode;
        const baseUsd = toBaseUsd(enteredAmount, entryCurrency);
        const projRec = projectsList.find((p) => p.id === selectedProjectId);
        const resolvedClient =
          txClient.trim() || projRec?.payload.client || '';

        payload = {
          ...payload,
          projectId: projRec?.id || '',
          projectName: projRec?.payload.name || '',
          client: resolvedClient,
          clientId: projRec?.payload.clientId || '',
          amount: baseUsd,
          originalAmount: enteredAmount,
          originalCurrency: entryCurrency,
          exchangeRateAtEntry: entryCurrency === 'INR' ? effectiveInrRate : 1,
          type: txType,
          category: txType === 'Expense' ? val('expenseCategory') : undefined,
          paymentMethod: txType === 'Income' ? val('paymentMethod') : undefined,
          adjustmentTarget:
            txType === 'Adjustment'
              ? (val('adjustmentTarget') as 'revenue' | 'expense')
              : undefined,
          status: txType === 'Income' ? val('status') : 'Paid',
          date: val('date'),
          notes: val('notes').trim(),
        };
      }

      await saveRecord(kind as RecordKind, payload, record?.id);
      if (!record && kind === 'project') {
        await saveRecord('activity', {
          name: `New project created: ${payload.name}`,
          employee: 'director',
          date: new Date().toISOString(),
        });
      } else if (kind === 'transaction') {
        await saveRecord('activity', {
          name: `${record ? 'Updated' : 'Recorded'} ${payload.type?.toLowerCase()}: ${payload.name}`,
          employee: 'finance',
          date: new Date().toISOString(),
        });
      }
      notify(record ? 'Changes saved' : 'Record created');
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="record-form" onSubmit={handleSubmit}>
      <label>
        {kind === 'client'
          ? 'Client name'
          : kind === 'project'
            ? 'Project name'
            : txType === 'Expense'
              ? 'Expense name'
              : txType === 'Adjustment'
                ? 'Adjustment title'
                : 'Entry description'}
        <input
          name="name"
          required
          defaultValue={f?.name}
          placeholder={
            kind === 'project'
              ? 'e.g. Brand launch film'
              : kind === 'transaction'
                ? txType === 'Expense'
                  ? 'e.g. Adobe Creative Cloud license'
                  : txType === 'Adjustment'
                    ? 'e.g. Retainer credit adjustment'
                    : 'e.g. Milestone 1 payment'
                : 'Name'
          }
        />
      </label>

      {kind === 'client' && (
        <>
          <div className="form-grid">
            <label>
              Email
              <input type="email" name="email" required defaultValue={f?.email} />
            </label>
            <label>
              Phone
              <input name="phone" type="tel" defaultValue={f?.phone} />
            </label>
          </div>
          <label>
            Company
            <input name="company" defaultValue={f?.company} />
          </label>
        </>
      )}

      {kind === 'project' && (
        <>
          <div className="form-grid">
            <label>
              Client
              <select name="clientId" required defaultValue={f?.clientId ?? ''}>
                <option value="" disabled>
                  Select a client
                </option>
                {clientsList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.payload.company || c.payload.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select name="category" defaultValue={f?.category ?? EDITING_CATEGORIES[0]}>
                {EDITING_CATEGORIES.map((cat) => (
                  <option key={cat}>{cat}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-grid">
            <label>
              Start date
              <input
                name="startDate"
                type="date"
                defaultValue={f?.startDate ?? new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Deadline
              <input
                name="deadline"
                type="date"
                required
                defaultValue={f?.deadline ?? '2026-12-20'}
              />
            </label>
          </div>

          <div className="form-grid">
            <label>
              Project budget ({settings.currency})
              <input
                name="budget"
                type="number"
                min="0"
                step="0.01"
                defaultValue={toDisplayNumber(f?.budget)}
                placeholder="0.00"
              />
            </label>
            <label>
              Agreed revenue ({settings.currency})
              <input
                name="agreedRevenue"
                type="number"
                min="0"
                step="0.01"
                defaultValue={toDisplayNumber(f?.agreedRevenue)}
                placeholder="0.00"
              />
            </label>
          </div>

          <div className="form-grid">
            <label>
              Project status
              <select name="status" defaultValue={f?.status ?? PROJECT_STATUSES[0]}>
                {PROJECT_STATUSES.map((st) => (
                  <option key={st}>{st}</option>
                ))}
              </select>
            </label>
            <label>
              Financial entry currency
              <select name="projectCurrency" defaultValue={settings.currency}>
                <option value="USD">USD ($)</option>
                <option value="INR" disabled={!effectiveInrRate}>
                  INR (₹){!effectiveInrRate ? ' — Set rate first' : ''}
                </option>
              </select>
            </label>
          </div>

          <div>
            <span className="block text-xs font-medium mb-2">Assigned AI employees</span>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--background)] p-2.5">
              {employees.map((emp) => {
                const checked = selectedEmployees.includes(emp.id);
                return (
                  <label
                    key={emp.id}
                    className="flex-row items-center gap-2 text-xs font-normal cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAssignedEmployee(emp.id)}
                    />
                    <span className="truncate">
                      {emp.name} ({emp.role})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </>
      )}

      {kind === 'transaction' && (
        <>
          <div className="form-grid">
            <label>
              Entry type
              <select
                name="type"
                value={txType}
                onChange={(e) => setTxType(e.target.value)}
              >
                <option value="Income">Income (Revenue)</option>
                <option value="Expense">Expense</option>
                <option value="Adjustment">Financial Adjustment</option>
              </select>
            </label>
            <label>
              Related project
              <select
                name="projectId"
                value={selectedProjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedProjectId(id);
                  const proj = projectsList.find((p) => p.id === id);
                  if (proj?.payload.client && !txClient) {
                    setTxClient(proj.payload.client);
                  }
                }}
              >
                <option value="">General agency (unlinked)</option>
                {projectsList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.payload.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-grid">
            <label>
              Amount ({settings.currency})
              <input
                name="amount"
                type="number"
                min={txType === 'Adjustment' ? undefined : '0.01'}
                step="0.01"
                required
                defaultValue={initialDisplayAmount}
              />
              {typeof f?.amount === 'number' && settings.currency === 'INR' && effectiveInrRate && (
                <small className="text-[var(--muted-foreground)] font-normal">
                  Stored base: ${f.amount.toFixed(2)} USD (≈ ₹
                  {Math.round(convertFromUsd(f.amount) ?? 0).toLocaleString('en-IN')})
                </small>
              )}
            </label>
            <label>
              Entry currency
              <select
                name="entryCurrency"
                defaultValue={f?.originalCurrency ?? settings.currency}
              >
                <option value="USD">USD ($)</option>
                <option value="INR" disabled={!effectiveInrRate}>
                  INR (₹){!effectiveInrRate ? ' — Set rate first' : ''}
                </option>
              </select>
            </label>
          </div>

          {txType === 'Income' && (
            <div className="form-grid">
              <label>
                Client
                <input
                  name="client"
                  value={txClient}
                  onChange={(e) => setTxClient(e.target.value)}
                  placeholder="Client or company name"
                />
              </label>
              <label>
                Payment method
                <select
                  name="paymentMethod"
                  defaultValue={f?.paymentMethod ?? PAYMENT_METHODS[0]}
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm}>{pm}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {txType === 'Expense' && (
            <div className="form-grid">
              <label>
                Expense category
                <select
                  name="expenseCategory"
                  defaultValue={f?.category ?? EXPENSE_CATEGORIES[0]}
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat}>{cat}</option>
                  ))}
                </select>
              </label>
              <label>
                Vendor / Client reference
                <input
                  name="client"
                  value={txClient}
                  onChange={(e) => setTxClient(e.target.value)}
                  placeholder="Optional vendor or client"
                />
              </label>
            </div>
          )}

          {txType === 'Adjustment' && (
            <div className="form-grid">
              <label>
                Adjusts metric
                <select
                  name="adjustmentTarget"
                  defaultValue={f?.adjustmentTarget ?? 'revenue'}
                >
                  <option value="revenue">Received Revenue (+/-)</option>
                  <option value="expense">Total Expenses (+/-)</option>
                </select>
              </label>
              <label>
                Client / Reference
                <input
                  name="client"
                  value={txClient}
                  onChange={(e) => setTxClient(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="form-grid">
            <label>
              Date
              <input
                name="date"
                type="date"
                required
                defaultValue={f?.date ?? new Date().toISOString().slice(0, 10)}
              />
            </label>
            {txType === 'Income' ? (
              <label>
                Payment status
                <select name="status" defaultValue={f?.status ?? 'Paid'}>
                  <option value="Paid">Paid (Collected Cash)</option>
                  <option value="Pending">Pending (Receivable Invoice)</option>
                </select>
              </label>
            ) : (
              <div className="flex flex-col justify-end pb-1">
                <small className="text-[var(--muted-foreground)] font-normal">
                  {txType === 'Adjustment'
                    ? 'Recorded explicitly as an adjustment transaction.'
                    : 'Expenses are counted toward project & agency cost totals.'}
                </small>
              </div>
            )}
          </div>
        </>
      )}

      <label>
        {kind === 'project'
          ? 'Project description & instructions'
          : kind === 'transaction'
            ? txType === 'Adjustment'
              ? 'Adjustment reason (required for audit)'
              : 'Transaction description / notes'
            : 'Notes'}
        <textarea
          name="notes"
          rows={kind === 'transaction' ? 2 : 3}
          required={kind === 'transaction' && txType === 'Adjustment'}
          defaultValue={f?.notes}
          placeholder={
            kind === 'transaction' && txType === 'Adjustment'
              ? 'Explain why this manual correction is recorded...'
              : undefined
          }
        />
      </label>

      <div className="form-footer">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
          {record ? 'Save changes' : `Create ${kind}`}
        </Button>
      </div>
    </form>
  );
}

export function NewRecordButton({
  kind,
  label,
  defaultTransactionType,
  variant = 'default',
}: {
  kind: 'client' | 'project' | 'transaction';
  label?: string;
  defaultTransactionType?: 'Income' | 'Expense' | 'Adjustment';
  variant?: 'default' | 'outline';
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <Plus size={15} />
        {label ?? `New ${kind}`}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={
          defaultTransactionType === 'Adjustment'
            ? 'Record financial adjustment'
            : defaultTransactionType === 'Expense'
              ? 'Add expense entry'
              : defaultTransactionType === 'Income'
                ? 'Add revenue entry'
                : `New ${kind}`
        }
        description={`Add a ${kind} to your agency workspace.`}
      >
        <RecordForm
          kind={kind}
          defaultTransactionType={defaultTransactionType}
          onClose={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}

export function StaffEditModal({
  employee,
  onClose,
}: {
  employee: AIEmployee | null;
  onClose: () => void;
}) {
  const { updateEmployee, notify } = useWorkspace();
  const [name, setName] = useState(employee?.name ?? '');
  const [role, setRole] = useState(employee?.role ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (employee) {
      setName(employee.name);
      setRole(employee.role);
    }
  }, [employee]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!employee) return;
    if (!name.trim() || !role.trim()) {
      notify('Display name and job title are required', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateEmployee(employee.id, name.trim(), role.trim());
      notify(`Updated ${name.trim()} (${role.trim()})`);
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update staff member', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={!!employee}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title={`Edit Staff · ${employee?.name ?? ''}`}
      description="Customize this AI employee's display name and job title. Their core role, responsibilities, and assigned tasks stay unchanged."
    >
      {employee && (
        <form className="record-form" onSubmit={handleSave}>
          <label>
            Display name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`e.g. ${employee.defaultName}`}
              required
              maxLength={40}
            />
          </label>
          <label>
            Job title
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder={`e.g. ${employee.defaultRole}`}
              required
              maxLength={60}
            />
          </label>
          <div className="rounded-md border border-[var(--border)] bg-[var(--muted)] p-3 text-xs text-[var(--muted-foreground)]">
            <strong className="text-[var(--foreground)]">Unchanged responsibilities:</strong>{' '}
            {employee.responsibilities.join(' · ')} ({employee.department})
          </div>
          <div className="form-footer">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <Pencil size={15} />
              )}
              Save
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function ToastViewport() {
  const { toasts, dismissToast } = useWorkspace();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] text-[var(--popover-foreground)] px-4 py-3 text-xs shadow-lg"
        >
          <CheckCircle2
            size={15}
            className={
              t.type === 'error'
                ? 'text-[var(--destructive)]'
                : t.type === 'info'
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--success)]'
            }
          />
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
