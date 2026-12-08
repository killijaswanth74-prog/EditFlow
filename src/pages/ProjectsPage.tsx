import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Download,
  FileText,
  FolderKanban,
  PackageCheck,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { PROJECT_STATUSES, progressForStatus } from '../data/defaults.ts';
import { computeProjectFinancials } from '../lib/finance.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  Button,
  CATEGORY_ICONS,
  Dialog,
  EmptyState,
  NewRecordButton,
  PageHeading,
  RecordForm,
  StatusBadge,
} from '../components/ui.tsx';
import type { AgencyRecord } from '../types/agency.ts';

export function ProjectsPage({
  mode = 'all',
}: {
  mode?: 'all' | 'quality' | 'delivery';
}) {
  const { records, employees, saveRecord, deleteRecord, uploadFile, formatMoney, notify } =
    useWorkspace();
  const [statusFilter, setStatusFilter] = useState('All projects');
  const [search, setSearch] = useState('');
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const headings: Record<string, [string, string]> = {
    all: ['Projects', 'From the first brief to the final delivery.'],
    quality: ['Quality control', 'A thoughtful final check before every delivery.'],
    delivery: ['Deliveries', 'The right files. The right client. Right on time.'],
  };

  const filtered = records.filter((r) => {
    if (r.kind !== 'project') return false;
    if (
      mode === 'quality' &&
      !['Quality Check', 'Revision Required'].includes(r.payload.status ?? '')
    ) {
      return false;
    }
    if (
      mode === 'delivery' &&
      !['Approved', 'Delivered', 'Completed'].includes(r.payload.status ?? '')
    ) {
      return false;
    }
    if (statusFilter !== 'All projects' && r.payload.status !== statusFilter) {
      return false;
    }
    return `${r.payload.name} ${r.payload.client ?? ''}`
      .toLowerCase()
      .includes(search.toLowerCase());
  });

  const activeProject = records.find((r) => r.id === openProjectId) ?? null;
  const activeProjectFin = activeProject
    ? computeProjectFinancials(activeProject, records)
    : null;
  const activeProjectTransactions = activeProject
    ? records.filter(
        (r) => r.kind === 'transaction' && r.payload.projectId === activeProject.id
      )
    : [];

  async function updateStatus(proj: AgencyRecord, nextStatus: string) {
    try {
      await saveRecord(
        'project',
        {
          ...proj.payload,
          status: nextStatus,
          progress: progressForStatus(nextStatus),
        },
        proj.id
      );
      await saveRecord('activity', {
        name: `${proj.payload.name} moved to ${nextStatus}`,
        employee: mode === 'quality' ? 'quality' : 'delivery',
        date: new Date().toISOString(),
      });
      notify(`Project ${nextStatus.toLowerCase()}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  }

  async function handleDeleteProject(proj: AgencyRecord) {
    setDeleting(true);
    try {
      await deleteRecord(proj.id);
      await saveRecord('activity', {
        name: `Deleted project: ${proj.payload.name}`,
        employee: 'director',
        date: new Date().toISOString(),
      });
      setConfirmDelete(false);
      setOpenProjectId(null);
      notify('Project deleted');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete project', 'error');
    } finally {
      setDeleting(false);
    }
  }

  function downloadProjectFile(fileRec: AgencyRecord) {
    if (!fileRec.payload.dataUrl) {
      notify('File preview unavailable', 'error');
      return;
    }
    const a = document.createElement('a');
    a.href = fileRec.payload.dataUrl;
    a.download = fileRec.payload.name;
    a.click();
  }

  return (
    <>
      <PageHeading title={headings[mode][0]} subtitle={headings[mode][1]}>
        {mode === 'all' && <NewRecordButton kind="project" label="Add new project" />}
      </PageHeading>

      <div className="list-toolbar">
        <div className="search-field">
          <Search size={15} />
          <input
            aria-label="Search projects"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
          />
        </div>
        <select
          aria-label="Filter project status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option>All projects</option>
          {PROJECT_STATUSES.map((st) => (
            <option key={st}>{st}</option>
          ))}
        </select>
      </div>

      <div className="project-grid">
        {filtered.map((proj) => {
          const CatIcon = CATEGORY_ICONS[proj.payload.category ?? ''] ?? FolderKanban;
          const fin = computeProjectFinancials(proj, records);
          return (
            <article key={proj.id} className="panel project-card">
              <div className="flex items-center justify-between">
                <span className="category-icon tone-blue">
                  <CatIcon size={18} />
                </span>
                <StatusBadge status={proj.payload.status ?? 'New Order'} />
              </div>

              <h3>{proj.payload.name}</h3>
              <p>
                {proj.payload.client} · {proj.payload.category}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-[11px]">
                <div>
                  <span className="block text-[9.5px] text-[var(--muted-foreground)]">
                    Agreed / Received
                  </span>
                  <strong className="tabular-nums">
                    {formatMoney(fin.agreedRevenue)} / {formatMoney(fin.amountReceived)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[9.5px] text-[var(--muted-foreground)]">
                    Net profit
                  </span>
                  <strong
                    className={`tabular-nums ${
                      fin.netProfit < 0 ? 'text-[var(--destructive)]' : 'text-[var(--success)]'
                    }`}
                  >
                    {formatMoney(fin.netProfit)}
                  </strong>
                </div>
              </div>

              <div className="project-card-progress">
                <progress max={100} value={proj.payload.progress ?? 0} />
                <span>{proj.payload.progress ?? 0}%</span>
              </div>

              <div className="project-card-footer">
                <span>Due {proj.payload.deadline || 'Not set'}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpenProjectId(proj.id);
                    setEditing(false);
                    setConfirmDelete(false);
                  }}
                >
                  Open <ArrowRight size={13} />
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      {!filtered.length && (
        <EmptyState
          title={
            mode === 'all'
              ? 'No projects yet'
              : mode === 'quality'
                ? 'The review queue is clear'
                : 'No deliveries yet'
          }
          description={
            mode === 'all'
              ? 'Add a client and create your first project.'
              : 'Projects will appear here when they reach this stage.'
          }
        />
      )}

      <Dialog
        open={!!activeProject}
        onOpenChange={(v) => {
          if (!v) {
            setOpenProjectId(null);
            setConfirmDelete(false);
          }
        }}
        className="detail-dialog"
        title={activeProject?.payload.name}
        description={
          activeProject
            ? `${activeProject.payload.client} · ${activeProject.payload.category} · ${activeProject.id.slice(0, 8)}`
            : undefined
        }
      >
        {activeProject &&
          (editing ? (
            <RecordForm
              kind="project"
              record={activeProject}
              onClose={() => setEditing(false)}
            />
          ) : confirmDelete ? (
            <div className="flex flex-col gap-4 text-xs">
              <div className="rounded-lg border border-[var(--destructive)] bg-[var(--pink-soft)] p-4 text-[var(--destructive)]">
                <strong>Confirm project deletion</strong>
                <p className="mt-1">
                  Deleting <strong>{activeProject.payload.name}</strong> removes this project from
                  your active workspace. Linked financial transactions remain preserved in Finance.
                </p>
              </div>
              <div className="form-footer">
                <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => void handleDeleteProject(activeProject)}
                >
                  <Trash2 size={14} /> {deleting ? 'Deleting…' : 'Delete project'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="project-detail">
              <div className="detail-actions">
                <StatusBadge status={activeProject.payload.status ?? 'New Order'} />
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil size={13} /> Edit project
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-[var(--destructive)]"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={13} /> Delete
                  </Button>
                </div>
              </div>

              {/* Automatic Project Financial Calculations */}
              {activeProjectFin && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3.5">
                  <div className="flex items-center justify-between mb-2.5">
                    <h4>Automatic Project Financials</h4>
                    <span className="text-[10px] text-[var(--muted-foreground)]">
                      Computed from project &amp; linked entries
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Project Budget</small>
                      <strong className="block mt-1 text-sm tabular-nums">
                        {formatMoney(activeProjectFin.projectBudget)}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Agreed Revenue</small>
                      <strong className="block mt-1 text-sm tabular-nums">
                        {formatMoney(activeProjectFin.agreedRevenue)}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Amount Received</small>
                      <strong className="block mt-1 text-sm tabular-nums text-[var(--success)]">
                        {formatMoney(activeProjectFin.amountReceived)}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Remaining Receivable</small>
                      <strong className="block mt-1 text-sm tabular-nums text-[var(--orange)]">
                        {formatMoney(activeProjectFin.remainingReceivable)}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Total Expenses</small>
                      <strong className="block mt-1 text-sm tabular-nums">
                        {formatMoney(activeProjectFin.totalExpenses)}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Net Profit</small>
                      <strong
                        className={`block mt-1 text-sm tabular-nums ${
                          activeProjectFin.netProfit < 0
                            ? 'text-[var(--destructive)]'
                            : 'text-[var(--success)]'
                        }`}
                      >
                        {formatMoney(activeProjectFin.netProfit)}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Profit Margin</small>
                      <strong className="block mt-1 text-sm tabular-nums">
                        {activeProjectFin.profitMargin !== null
                          ? `${activeProjectFin.profitMargin.toFixed(1)}%`
                          : '—'}
                      </strong>
                    </div>
                    <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-2.5">
                      <small>Budget Remaining</small>
                      <strong
                        className={`block mt-1 text-sm tabular-nums ${
                          activeProjectFin.budgetRemaining < 0 ? 'text-[var(--destructive)]' : ''
                        }`}
                      >
                        {formatMoney(activeProjectFin.budgetRemaining)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="form-grid">
                <label>
                  Project status
                  <select
                    value={activeProject.payload.status ?? 'New Order'}
                    onChange={(e) => void updateStatus(activeProject, e.target.value)}
                  >
                    {PROJECT_STATUSES.map((st) => (
                      <option key={st}>{st}</option>
                    ))}
                  </select>
                </label>
                <div>
                  <small>Timeline</small>
                  <p className="mt-2 font-medium tabular-nums">
                    {activeProject.payload.startDate} → {activeProject.payload.deadline}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="mb-1.5">Project description &amp; instructions</h4>
                <p className="prewrap text-[var(--muted-foreground)]">
                  {activeProject.payload.notes || 'No instructions added.'}
                </p>
              </div>

              <div>
                <h4 className="mb-2">Assigned AI employees</h4>
                <div className="employee-chips">
                  {activeProject.payload.employees?.length ? (
                    activeProject.payload.employees.map((empId) => {
                      const staff = employees.find((e) => e.id === empId);
                      return (
                        <span key={empId}>
                          <Bot size={14} />
                          {staff ? `${staff.name} · ${staff.role}` : empId}
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-[var(--muted-foreground)]">
                      No AI staff assigned yet
                    </span>
                  )}
                </div>
              </div>

              {activeProjectTransactions.length > 0 && (
                <div>
                  <h4 className="mb-2">Linked financial entries</h4>
                  <div className="flex flex-col gap-1.5">
                    {activeProjectTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[11px]"
                      >
                        <div>
                          <strong>{tx.payload.name}</strong>
                          <small className="block text-[var(--muted-foreground)]">
                            {tx.payload.date} · {tx.payload.type} ·{' '}
                            {tx.payload.paymentMethod || tx.payload.category || tx.payload.status}
                          </small>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={tx.payload.status ?? 'Paid'} />
                          <strong className="tabular-nums">
                            {formatMoney(tx.payload.amount)}
                          </strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="mb-2">Project files</h4>
                {records
                  .filter(
                    (r) =>
                      r.kind === 'file' && r.payload.projectId === activeProject.id
                  )
                  .map((fileRec) => (
                    <div key={fileRec.id} className="file-row">
                      <FileText size={16} />
                      <span>
                        {fileRec.payload.name}
                        <small>{fileRec.payload.type}</small>
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Download ${fileRec.payload.name}`}
                        onClick={() => downloadProjectFile(fileRec)}
                      >
                        <Download size={15} />
                      </Button>
                    </div>
                  ))}

                <label className="upload-control mt-2">
                  <Upload size={15} />
                  <span>
                    Upload {mode === 'delivery' ? 'final output' : 'project file'}
                  </span>
                  <input
                    type="file"
                    disabled={uploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      try {
                        await uploadFile(file, activeProject.id, mode === 'delivery');
                        notify('File uploaded');
                      } catch (err) {
                        notify(
                          err instanceof Error ? err.message : 'Upload failed',
                          'error'
                        );
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
                {uploading && <p className="mt-2 text-xs">Uploading file…</p>}
              </div>

              {mode === 'quality' && (
                <div className="form-footer">
                  <Button
                    variant="outline"
                    onClick={() =>
                      void updateStatus(activeProject, 'Revision Required')
                    }
                  >
                    Request revision
                  </Button>
                  <Button
                    onClick={() => void updateStatus(activeProject, 'Approved')}
                  >
                    <CheckCircle2 size={15} /> Approve project
                  </Button>
                </div>
              )}

              {mode === 'delivery' && (
                <Button
                  onClick={() => {
                    const hasFinal = records.some(
                      (r) =>
                        r.kind === 'file' &&
                        r.payload.projectId === activeProject.id &&
                        r.payload.type === 'Final output'
                    );
                    if (!hasFinal) {
                      notify(
                        'Upload a final output before marking delivered',
                        'error'
                      );
                      return;
                    }
                    void updateStatus(activeProject, 'Delivered');
                  }}
                >
                  <PackageCheck size={15} /> Mark delivered
                </Button>
              )}
            </div>
          ))}
      </Dialog>
    </>
  );
}
