import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCheck,
  ChevronsUpDown,
  CircleDollarSign,
  Clock3,
  Ellipsis,
  FolderKanban,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { computeWorkspaceFinancials } from '../lib/finance.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Link } from '../components/Shell.tsx';
import {
  Button,
  CATEGORY_ICONS,
  EmptyState,
  NewRecordButton,
  PageHeading,
  StatusBadge,
} from '../components/ui.tsx';

export function DashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const {
    records,
    employees,
    settings,
    pendingApprovalsCount,
    formatMoney,
  } = useWorkspace();
  const [month, setMonth] = useState('2026-12');

  const projects = records
    .filter((r) => r.kind === 'project')
    .slice()
    .sort((a, b) => (a.payload.deadline ?? '').localeCompare(b.payload.deadline ?? ''));

  const summary = useMemo(
    () =>
      computeWorkspaceFinancials(records, {
        monthPrefix: month,
        yearPrefix: month.slice(0, 4),
      }),
    [records, month]
  );

  const activeCount = projects.filter((p) =>
    ['Assigned', 'In Progress', 'Quality Check', 'Revision Required'].includes(
      p.payload.status ?? ''
    )
  ).length;
  const completedCount = projects.filter((p) =>
    ['Completed', 'Delivered', 'Approved'].includes(p.payload.status ?? '')
  ).length;
  const pendingCount = projects.filter((p) =>
    ['New Order', 'Requirements Review'].includes(p.payload.status ?? '')
  ).length;
  const approvalsCount = projects.filter(
    (p) => p.payload.status === 'Quality Check'
  ).length;

  const metrics = [
    {
      label: 'Active projects',
      value: activeCount,
      icon: FolderKanban,
      tone: 'blue',
      note: `${completedCount} completed · ${pendingCount} new`,
    },
    {
      label: 'Monthly revenue',
      value: formatMoney(summary.monthlyRevenueUsd),
      icon: CircleDollarSign,
      tone: 'orange',
      note: `Expenses ${formatMoney(summary.monthlyExpensesUsd)} (${settings.currency})`,
    },
    {
      label: 'Monthly net profit',
      value: formatMoney(summary.monthlyNetProfitUsd),
      icon: TrendingUp,
      tone: 'green',
      note: `${formatMoney(summary.totalRemainingReceivablesUsd)} receivables`,
    },
    {
      label: 'AI employees',
      value: employees.length,
      icon: Bot,
      tone: 'purple',
      note: `${pendingApprovalsCount} pending CEO approvals`,
    },
  ];

  // Live weekly pipeline counts derived purely from project records (no fabricated fallback numbers)
  const countForWeek = (weekIdx: number, isCompleted: boolean) =>
    projects.filter((p) => {
      if (!p.payload.startDate?.startsWith(month)) return false;
      const day = Number(p.payload.startDate.slice(8, 10));
      const week = Math.min(3, Math.floor((day - 1) / 7));
      const matchesStatus = isCompleted
        ? ['Completed', 'Approved', 'Delivered'].includes(p.payload.status ?? '')
        : [
            'New Order',
            'Requirements Review',
            'Assigned',
            'In Progress',
            'Quality Check',
            'Revision Required',
          ].includes(p.payload.status ?? '');
      return week === weekIdx && matchesStatus;
    }).length;

  const weekCounts = [0, 1, 2, 3].map((idx) => ({
    label: `Week ${idx + 1}`,
    active: countForWeek(idx, false),
    done: countForWeek(idx, true),
  }));
  const maxWeekVal = Math.max(
    1,
    ...weekCounts.flatMap((w) => [w.active, w.done])
  );

  const featuredIds = ['director', 'video', 'photo', 'graphic', 'finance'];
  const featuredEmployees = featuredIds
    .map((id) => employees.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e))
    .slice(0, 4);

  const activities = records.filter((r) => r.kind === 'activity').slice(0, 4);
  const atlasName = employees.find((e) => e.id === 'director')?.name || 'Atlas';

  return (
    <>
      <PageHeading
        title="Overview"
        subtitle="A little clarity. A lot of creative potential."
      >
        <label className="date-select">
          <CalendarDays size={16} />
          <select
            aria-label="Dashboard month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            <option value="2026-12">December 2026</option>
            <option value="2026-11">November 2026</option>
            <option value="2026-10">October 2026</option>
          </select>
          <ChevronsUpDown size={14} />
        </label>
        <Link to="/atlas" onNavigate={onNavigate}>
          <Button variant="outline">
            <MessageSquareText size={14} /> Chat with {atlasName}
          </Button>
        </Link>
        <NewRecordButton kind="project" />
      </PageHeading>

      <section className="welcome-banner">
        <img
          src="/src/assets/images/editflow_studio_1796652341220.jpg"
          alt="Film clapperboard, headphones and creative editing tools"
          referrerPolicy="no-referrer"
        />
        <div className="welcome-copy">
          <span className="eyebrow">
            <Sparkles size={14} /> YOUR CREATIVE COMMAND CENTER
          </span>
          <h2>Great work starts with a great team.</h2>
          <p>Your vision. Ten AI minds. Endless possibilities.</p>
          <Link to="/atlas" onNavigate={onNavigate}>
            <Button variant="outline">
              Open {atlasName} CEO Chat <ArrowRight size={14} />
            </Button>
          </Link>
        </div>
      </section>

      <section className="metric-grid">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <article key={m.label} className="metric-card">
              <div className="metric-top">
                <span>{m.label}</span>
                <span className={`metric-icon tone-${m.tone}`}>
                  <Icon size={18} />
                </span>
              </div>
              <strong className="tabular-nums">{m.value}</strong>
              <div className="metric-note">
                <span className={`trend tone-${m.tone}`}>
                  <TrendingUp size={13} />
                </span>
                <span>{m.note}</span>
              </div>
            </article>
          );
        })}
      </section>

      <div className="dashboard-middle">
        <section className="panel project-chart">
          <div className="panel-heading">
            <div>
              <h3>Project overview</h3>
              <p>Live pipeline started in {month}</p>
            </div>
            <Link to="/reports" onNavigate={onNavigate}>
              <Button variant="outline" size="sm">
                Full reports <ChevronsUpDown size={13} />
              </Button>
            </Link>
          </div>
          <div className="chart-body">
            <div className="chart-legend">
              <span>
                <i className="legend-blue" /> Active ({weekCounts.reduce((s, w) => s + w.active, 0)})
              </span>
              <span>
                <i className="legend-purple" /> Completed ({weekCounts.reduce((s, w) => s + w.done, 0)})
              </span>
            </div>
            <div className="bar-chart">
              <div className="chart-grid">
                {[maxWeekVal, Math.ceil((maxWeekVal * 2) / 3), Math.ceil(maxWeekVal / 3), 0].map(
                  (tick, idx) => (
                    <div key={`${tick}-${idx}`}>
                      <span>{tick}</span>
                      <i />
                    </div>
                  )
                )}
              </div>
              <div className="bars">
                {weekCounts.map((wk) => {
                  const blueScale =
                    wk.active > 0
                      ? Math.min(8, Math.max(1, Math.round((wk.active / maxWeekVal) * 8)))
                      : 0;
                  const purpleScale =
                    wk.done > 0
                      ? Math.min(8, Math.max(1, Math.round((wk.done / maxWeekVal) * 8)))
                      : 0;

                  return (
                    <div key={wk.label} className="bar-group">
                      <div className="bar-pair">
                        <div
                          className={`bar bar-blue bar-height-${blueScale}`}
                          title={`${wk.active} active`}
                        />
                        <div
                          className={`bar bar-purple bar-height-${purpleScale}`}
                          title={`${wk.done} completed`}
                        />
                      </div>
                      <span>{wk.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <span className="chart-sample">
              Calculated automatically from your workspace projects ({projects.length} total)
            </span>
          </div>
        </section>

        <section className="panel team-panel">
          <div className="panel-heading">
            <div>
              <h3>AI team activity</h3>
              <p>Your people, powered by AI</p>
            </div>
            <Link to="/employees" onNavigate={onNavigate}>
              <Button variant="link" size="sm">
                View all <TrendingUp size={13} />
              </Button>
            </Link>
          </div>
          <div className="team-list">
            {featuredEmployees.map((emp) => {
              const activeTask = records
                .filter(
                  (r) =>
                    r.kind === 'task' &&
                    r.payload.employee === emp.id &&
                    !['Completed', 'Failed'].includes(r.payload.status ?? '')
                )
                .at(0);
              const latestCompleted = records
                .filter((r) => r.kind === 'task' && r.payload.employee === emp.id)
                .at(0);
              const displayTask = activeTask ?? latestCompleted;

              return (
                <div key={emp.id} className="team-row">
                  <span className={`bot-avatar tone-${emp.tone}`}>
                    <Bot size={20} />
                    <i />
                  </span>
                  <div>
                    <strong>
                      {emp.name}
                      <span>{emp.role}</span>
                    </strong>
                    <p>
                      {displayTask?.payload.name ??
                        emp.responsibilities[0] ??
                        'Ready for assignment'}
                    </p>
                  </div>
                  <StatusBadge status={displayTask?.payload.status ?? 'Available'} />
                </div>
              );
            })}
          </div>
          <div className="team-footer">
            <span className="online-dot" />
            <span>Delegate via Chat with {atlasName}</span>
            <span>{employees.length} employees</span>
          </div>
        </section>
      </div>

      <section className="panel recent-projects">
        <div className="panel-heading">
          <div>
            <h3>
              Recent projects <span className="count-chip">{projects.length}</span>
            </h3>
            <p>Keep every project moving forward</p>
          </div>
          <Link to="/projects" onNavigate={onNavigate}>
            <Button variant="outline" size="sm">
              View all projects <TrendingUp size={13} />
            </Button>
          </Link>
        </div>

        {projects.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Project name</th>
                  <th>Client</th>
                  <th>Status</th>
                  <th>AI team</th>
                  <th>Deadline</th>
                  <th>Progress</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {projects.slice(0, 5).map((proj) => {
                  const CatIcon =
                    CATEGORY_ICONS[proj.payload.category ?? ''] ?? FolderKanban;
                  const catTone =
                    proj.payload.category === 'Photo editing'
                      ? 'green'
                      : proj.payload.category === 'Graphic design'
                        ? 'purple'
                        : 'blue';

                  return (
                    <tr key={proj.id}>
                      <td>
                        <Link
                          to="/projects"
                          onNavigate={onNavigate}
                          className="project-name"
                        >
                          <span className={`category-icon tone-${catTone}`}>
                            <CatIcon size={17} />
                          </span>
                          <span>
                            <strong>{proj.payload.name}</strong>
                            <small>{proj.payload.category}</small>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className="client-dot">
                          {proj.payload.client?.slice(0, 1) || 'C'}
                        </span>
                        {proj.payload.client}
                      </td>
                      <td>
                        <StatusBadge status={proj.payload.status ?? 'New Order'} />
                      </td>
                      <td>
                        <div className="avatar-stack">
                          {proj.payload.employees?.slice(0, 3).map((empId) => {
                            const staff = employees.find((e) => e.id === empId);
                            return (
                              <span
                                key={empId}
                                className={`tone-${staff?.tone ?? 'blue'}`}
                                title={staff ? `${staff.name} · ${staff.role}` : empId}
                              >
                                <Bot size={13} />
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="deadline-cell tabular-nums">
                        <CalendarDays size={13} />
                        {proj.payload.deadline
                          ? new Date(proj.payload.deadline + 'T12:00:00').toLocaleDateString(
                              'en-US',
                              { month: 'short', day: 'numeric' }
                            )
                          : '—'}
                      </td>
                      <td>
                        <div className="progress-cell">
                          <progress max={100} value={proj.payload.progress ?? 0} />
                          <span>{proj.payload.progress ?? 0}%</span>
                        </div>
                      </td>
                      <td>
                        <Link
                          to="/projects"
                          onNavigate={onNavigate}
                          aria-label={`View ${proj.payload.name}`}
                        >
                          <Button variant="ghost" size="icon">
                            <Ellipsis size={15} />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Your first project starts here"
            description="Add a client, then create a project for your team."
          />
        )}
      </section>

      <div className="dashboard-bottom">
        <section className="panel activity-panel">
          <div className="panel-heading">
            <h3>Recent activity</h3>
            <Clock3 size={16} className="text-[var(--muted-foreground)]" />
          </div>
          {activities.map((act) => {
            const staff = employees.find((e) => e.id === act.payload.employee);
            return (
              <div key={act.id} className="activity-row">
                <span className="activity-icon">
                  <CheckCheck size={14} />
                </span>
                <div>
                  <strong>{act.payload.name}</strong>
                  <p>
                    {staff?.name ?? 'Agency'} ·{' '}
                    {act.payload.date
                      ? new Date(act.payload.date).toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                        })
                      : 'Recently'}
                  </p>
                </div>
              </div>
            );
          })}
          {!activities.length && (
            <p className="activity-empty">
              Your latest agency updates will appear here.
            </p>
          )}
        </section>

        <section className="approval-band">
          <span className="approval-icon">
            <ShieldCheck size={24} />
          </span>
          <div>
            <h3>Your final say makes the difference.</h3>
            <p>
              {pendingApprovalsCount} CEO approval{pendingApprovalsCount === 1 ? '' : 's'} &amp;{' '}
              {approvalsCount} project{approvalsCount === 1 ? '' : 's'} waiting for review.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to="/atlas" onNavigate={onNavigate}>
                <Button variant="outline">
                  CEO Approvals ({pendingApprovalsCount}) <ArrowRight size={14} />
                </Button>
              </Link>
              <Link to="/quality" onNavigate={onNavigate}>
                <Button variant="outline">
                  Quality Review ({approvalsCount})
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
