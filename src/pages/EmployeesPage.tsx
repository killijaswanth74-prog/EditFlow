import React, { useId, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardList,
  LoaderCircle,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { TASK_STATUSES } from '../data/defaults.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  Button,
  Dialog,
  PageHeading,
  StaffEditModal,
  StatusBadge,
} from '../components/ui.tsx';
import type { AIEmployee } from '../types/agency.ts';

const DEPARTMENTS = [
  'All employees',
  'Leadership',
  'Production',
  'Creative',
  'Design',
  'Client success',
  'Quality assurance',
  'Operations',
  'Finance',
];

function AIAvatarIcon() {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `ai-body-${uid}`;
  const accentGradId = `ai-accent-${uid}`;
  const eyeGradId = `ai-eye-${uid}`;

  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bodyGradId} x1="5" y1="8" x2="31" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id={accentGradId} x1="15" y1="2" x2="33" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="55%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <linearGradient id={eyeGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#67E8F9" />
        </linearGradient>
      </defs>

      {/* Neural antenna */}
      <path
        d="M18 7V11"
        stroke={`url(#${accentGradId})`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="18" cy="5" r="2.3" fill={`url(#${accentGradId})`} />

      {/* Sparkle accent */}
      <path
        d="M30.5 4.2L31.15 5.95L32.9 6.6L31.15 7.25L30.5 9L29.85 7.25L28.1 6.6L29.85 5.95Z"
        fill={`url(#${accentGradId})`}
      />

      {/* Side acoustic nodes */}
      <rect x="3.5" y="17" width="2.5" height="6.8" rx="1.25" fill="#06B6D4" />
      <rect x="30" y="17" width="2.5" height="6.8" rx="1.25" fill="#8B5CF6" />

      {/* AI assistant head */}
      <rect
        x="6.5"
        y="11"
        width="23"
        height="19.8"
        rx="7.5"
        fill={`url(#${bodyGradId})`}
        stroke="rgba(255, 255, 255, 0.28)"
        strokeWidth="0.75"
      />

      {/* Smart visor */}
      <rect
        x="9.75"
        y="15"
        width="16.5"
        height="11.2"
        rx="4.6"
        fill="#0B1120"
        stroke="rgba(103, 232, 249, 0.45)"
        strokeWidth="0.8"
      />

      {/* Expressive glowing AI eyes */}
      <rect x="13" y="17.6" width="2.6" height="4.2" rx="1.3" fill={`url(#${eyeGradId})`} />
      <rect x="20.4" y="17.6" width="2.6" height="4.2" rx="1.3" fill={`url(#${eyeGradId})`} />

      {/* Subtle status arc */}
      <path
        d="M15.8 23.4C16.5 24.05 17.2 24.35 18 24.35C18.8 24.35 19.5 24.05 20.2 23.4"
        stroke="#38BDF8"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EmployeesPage() {
  const { employees, records, saveRecord, runAiAssist, notify } = useWorkspace();
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [editingStaff, setEditingStaff] = useState<AIEmployee | null>(null);
  const [department, setDepartment] = useState('All employees');
  const [projectId, setProjectId] = useState('');
  const [instructions, setInstructions] = useState('');
  const [aiRunning, setAiRunning] = useState(false);
  const [aiOutput, setAiOutput] = useState('');

  const selectedEmp = employees.find((e) => e.id === selectedEmpId) ?? null;
  const filteredEmployees = employees.filter(
    (e) => department === 'All employees' || e.department === department
  );

  const selectedTasks = selectedEmp
    ? records.filter(
        (r) => r.kind === 'task' && r.payload.employee === selectedEmp.id
      )
    : [];

  async function handleAssignTask() {
    if (!selectedEmp || instructions.trim().length < 5) return;
    try {
      await saveRecord('task', {
        name: instructions.trim().slice(0, 70),
        notes: instructions.trim(),
        employee: selectedEmp.id,
        projectId,
        status: 'Available',
      });
      await saveRecord('activity', {
        name: `Assigned task to ${selectedEmp.name}: ${instructions.trim().slice(0, 42)}`,
        employee: selectedEmp.id,
        date: new Date().toISOString(),
      });
      notify(`Task assigned to ${selectedEmp.name}`);
      setInstructions('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not assign task', 'error');
    }
  }

  async function handleRunAi() {
    if (!selectedEmp || instructions.trim().length < 5) return;
    setAiRunning(true);
    try {
      const res = await runAiAssist({
        employeeId: selectedEmp.id,
        instructions: instructions.trim(),
        projectId: projectId || undefined,
      });
      setAiOutput(res.output);
      notify('Assistant result saved');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not run AI assistant', 'error');
    } finally {
      setAiRunning(false);
    }
  }

  return (
    <>
      <PageHeading
        title="AI employees"
        subtitle="Ten specialized minds. One shared creative vision."
      >
        <span className="subtle-chip">
          <Bot size={15} /> {employees.length} team members
        </span>
      </PageHeading>

      <div className="tabs-row">
        {DEPARTMENTS.map((dept) => (
          <Button
            key={dept}
            variant="ghost"
            className={department === dept ? 'tab-active' : ''}
            onClick={() => setDepartment(dept)}
          >
            {dept}
          </Button>
        ))}
      </div>

      <div className="employee-grid">
        {filteredEmployees.map((emp) => {
          const tasks = records.filter(
            (r) => r.kind === 'task' && r.payload.employee === emp.id
          );
          const completedCount = tasks.filter(
            (t) => t.payload.status === 'Completed'
          ).length;
          const pendingCount = tasks.filter(
            (t) => t.payload.status !== 'Completed'
          ).length;
          const activeTask = tasks.find((t) => t.payload.status !== 'Completed');
          const completionRate = tasks.length
            ? Math.round((100 * completedCount) / tasks.length)
            : 0;

          return (
            <article key={emp.id} className="panel employee-card">
              <div className="employee-card-top">
                <span className={`employee-portrait tone-${emp.tone}`}>
                  <AIAvatarIcon />
                </span>
                <StatusBadge status={activeTask?.payload.status ?? 'Available'} />
              </div>

              <h3>
                {emp.name}
                <span className="ai-tag">AI</span>
              </h3>
              <h4>{emp.role}</h4>
              <p>{emp.description}</p>

              <div className="employee-card-stats">
                <span>
                  <strong>{completedCount}</strong>Completed
                </span>
                <span>
                  <strong>{pendingCount}</strong>Pending
                </span>
                <span>
                  <strong>{completionRate}%</strong>Completion
                </span>
              </div>

              <div className="employee-card-actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedEmpId(emp.id);
                    setAiOutput('');
                    setInstructions('');
                  }}
                >
                  View employee <ArrowRight size={14} />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Edit Staff ${emp.name}`}
                  onClick={() => setEditingStaff(emp)}
                >
                  <Pencil size={13} />
                  Edit Staff
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <Dialog
        open={!!selectedEmp}
        onOpenChange={(open) => {
          if (!open) setSelectedEmpId(null);
        }}
        className="detail-dialog"
        title={
          selectedEmp ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                {selectedEmp.name} · {selectedEmp.role}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingStaff(selectedEmp)}
              >
                <Pencil size={12} /> Edit Staff
              </Button>
            </div>
          ) : undefined
        }
        description={
          selectedEmp
            ? `${selectedEmp.department} · ${selectedEmp.description}`
            : undefined
        }
      >
        {selectedEmp && (
          <div className="flex flex-col gap-4">
            <div className="employee-responsibilities">
              {selectedEmp.responsibilities.map((resp) => (
                <span key={resp}>
                  <CheckCircle2 size={14} />
                  {resp}
                </span>
              ))}
            </div>

            <label>
              Assign to project
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">General agency task</option>
                {records
                  .filter((r) => r.kind === 'project')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.payload.name}
                    </option>
                  ))}
              </select>
            </label>

            <label>
              Task instructions
              <textarea
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Describe the task or paste text to work on..."
              />
            </label>

            <p className="capability-note">
              AI assists with plans and text using your configured server-side Gemini API key.
              Changing an employee&apos;s name or job title preserves all task history and workflows.
            </p>

            <div className="form-footer">
              <Button
                variant="outline"
                disabled={aiRunning || instructions.trim().length < 5}
                onClick={() => void handleAssignTask()}
              >
                <ClipboardList size={14} /> Assign task
              </Button>
              <Button
                disabled={aiRunning || instructions.trim().length < 5}
                onClick={() => void handleRunAi()}
              >
                {aiRunning ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} />
                )}
                {aiRunning ? 'Working…' : 'Run AI assistant'}
              </Button>
            </div>

            {aiOutput && (
              <div className="ai-result">
                <h4>Assistant output</h4>
                <p className="prewrap">{aiOutput}</p>
              </div>
            )}

            <h4 className="mt-2">Task history</h4>
            {selectedTasks.map((task) => (
              <div key={task.id} className="task-row">
                <div>
                  <strong>{task.payload.name}</strong>
                  {task.payload.output && (
                    <details>
                      <summary>View assistant output</summary>
                      <p className="prewrap mt-2">{task.payload.output}</p>
                    </details>
                  )}
                </div>
                <select
                  aria-label={`Status for ${task.payload.name}`}
                  value={task.payload.status ?? 'Available'}
                  onChange={(e) =>
                    void saveRecord(
                      'task',
                      { ...task.payload, status: e.target.value },
                      task.id
                    ).catch((err) =>
                      notify(
                        err instanceof Error ? err.message : 'Update failed',
                        'error'
                      )
                    )
                  }
                >
                  {TASK_STATUSES.map((st) => (
                    <option key={st}>{st}</option>
                  ))}
                </select>
              </div>
            ))}
            {!selectedTasks.length && (
              <p className="text-xs text-[var(--muted-foreground)]">
                No tasks assigned yet.
              </p>
            )}
          </div>
        )}
      </Dialog>

      <StaffEditModal
        employee={editingStaff}
        onClose={() => setEditingStaff(null)}
      />
    </>
  );
}
