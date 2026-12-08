import React from 'react';
import { Download } from 'lucide-react';
import { PROJECT_STATUSES } from '../data/defaults.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, PageHeading } from '../components/ui.tsx';

export function ReportsPage() {
  const { records, employees, settings, financialSummary, formatMoney } = useWorkspace();
  const projects = records.filter((r) => r.kind === 'project');

  function exportCsv() {
    const rows = [
      [
        'Project',
        'Client',
        'Category',
        'Status',
        'Deadline',
        'Budget (USD)',
        'Agreed Revenue (USD)',
        'Received (USD)',
        'Expenses (USD)',
        'Net Profit (USD)',
      ],
      ...financialSummary.projectFinancials.map((pf) => {
        const proj = projects.find((p) => p.id === pf.projectId);
        return [
          pf.projectName,
          pf.clientName,
          proj?.payload.category ?? '',
          pf.status,
          proj?.payload.deadline ?? '',
          pf.projectBudget.toFixed(2),
          pf.agreedRevenue.toFixed(2),
          pf.amountReceived.toFixed(2),
          pf.totalExpenses.toFixed(2),
          pf.netProfit.toFixed(2),
        ];
      }),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replace(/"/g, '""').replace(/^[=+\-@]/, "'")}"`)
          .join(',')
      )
      .join('\n');

    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'editflow-project-financial-report.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <PageHeading
        title="Reports"
        subtitle="Turn your agency’s live projects and transactions into actionable perspective."
      >
        <Button variant="outline" onClick={exportCsv}>
          <Download size={15} /> Export project report
        </Button>
      </PageHeading>

      <section className="panel report-panel">
        <div className="flex items-center justify-between mb-4">
          <h3 className="!mb-0">Financial summary ({settings.currency})</h3>
          <span className="text-xs text-[var(--muted-foreground)]">
            Computed automatically from source records
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-4">
            <span className="text-xs text-[var(--muted-foreground)]">Total agreed revenue</span>
            <strong className="mt-1 block text-xl font-semibold tabular-nums">
              {formatMoney(financialSummary.totalAgreedRevenueUsd)}
            </strong>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-4">
            <span className="text-xs text-[var(--muted-foreground)]">Received revenue (Cash)</span>
            <strong className="mt-1 block text-xl font-semibold tabular-nums text-[var(--success)]">
              {formatMoney(financialSummary.receivedRevenueUsd)}
            </strong>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-4">
            <span className="text-xs text-[var(--muted-foreground)]">Total expenses</span>
            <strong className="mt-1 block text-xl font-semibold tabular-nums">
              {formatMoney(financialSummary.totalExpensesUsd)}
            </strong>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-4">
            <span className="text-xs text-[var(--muted-foreground)]">Net profit</span>
            <strong
              className={`mt-1 block text-xl font-semibold tabular-nums ${
                financialSummary.netProfitUsd < 0
                  ? 'text-[var(--destructive)]'
                  : 'text-[var(--success)]'
              }`}
            >
              {formatMoney(financialSummary.netProfitUsd)}
            </strong>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3.5 text-xs">
            <span className="text-[var(--muted-foreground)]">Remaining receivables</span>
            <strong className="block text-base mt-1 tabular-nums text-[var(--orange)]">
              {formatMoney(financialSummary.totalRemainingReceivablesUsd)}
            </strong>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3.5 text-xs">
            <span className="text-[var(--muted-foreground)]">2026 yearly revenue</span>
            <strong className="block text-base mt-1 tabular-nums">
              {formatMoney(financialSummary.yearlyRevenueUsd)}
            </strong>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3.5 text-xs">
            <span className="text-[var(--muted-foreground)]">2026 yearly expenses</span>
            <strong className="block text-base mt-1 tabular-nums">
              {formatMoney(financialSummary.yearlyExpensesUsd)}
            </strong>
          </div>
        </div>
      </section>

      <section className="panel report-panel">
        <h3>Monthly cashflow trend ({settings.currency})</h3>
        {financialSummary.monthlySeries.length ? (
          <div className="flex flex-col gap-3">
            {financialSummary.monthlySeries.map((pt) => {
              const maxVal = Math.max(
                1,
                ...financialSummary.monthlySeries.map((m) =>
                  Math.max(m.receivedRevenueUsd, m.expensesUsd)
                )
              );
              return (
                <div key={pt.month} className="grid grid-cols-1 sm:grid-cols-[90px_1fr_140px] gap-3 items-center text-xs">
                  <strong className="tabular-nums">{pt.label}</strong>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-16 text-[10px] text-[var(--muted-foreground)]">Revenue</span>
                      <progress max={maxVal} value={pt.receivedRevenueUsd} className="flex-1" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-16 text-[10px] text-[var(--muted-foreground)]">Expenses</span>
                      <progress max={maxVal} value={pt.expensesUsd} className="flex-1" />
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block font-semibold text-[var(--success)]">
                      {formatMoney(pt.receivedRevenueUsd)}
                    </span>
                    <span className="text-[10px] text-[var(--muted-foreground)]">
                      Net: {formatMoney(pt.netProfitUsd)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[var(--muted-foreground)]">No monthly transactions yet.</p>
        )}
      </section>

      <section className="panel report-panel">
        <h3>Project financial performance ({settings.currency})</h3>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Project</th>
                <th>Client</th>
                <th>Budget</th>
                <th>Agreed Revenue</th>
                <th>Received</th>
                <th>Receivable</th>
                <th>Expenses</th>
                <th>Net Profit</th>
                <th>Margin</th>
              </tr>
            </thead>
            <tbody>
              {financialSummary.projectFinancials.map((pf) => (
                <tr key={pf.projectId}>
                  <td>
                    <strong>{pf.projectName}</strong>
                  </td>
                  <td>{pf.clientName}</td>
                  <td className="tabular-nums">{formatMoney(pf.projectBudget)}</td>
                  <td className="tabular-nums">{formatMoney(pf.agreedRevenue)}</td>
                  <td className="tabular-nums text-[var(--success)] font-medium">
                    {formatMoney(pf.amountReceived)}
                  </td>
                  <td className="tabular-nums text-[var(--orange)]">
                    {formatMoney(pf.remainingReceivable)}
                  </td>
                  <td className="tabular-nums">{formatMoney(pf.totalExpenses)}</td>
                  <td
                    className={`tabular-nums font-semibold ${
                      pf.netProfit < 0 ? 'text-[var(--destructive)]' : 'text-[var(--success)]'
                    }`}
                  >
                    {formatMoney(pf.netProfit)}
                  </td>
                  <td className="tabular-nums">
                    {pf.profitMargin !== null ? `${pf.profitMargin.toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel report-panel">
        <h3>Production pipeline</h3>
        {PROJECT_STATUSES.map((status) => {
          const count = projects.filter(
            (p) => p.payload.status === status
          ).length;
          return (
            <div key={status} className="report-row">
              <span>{status}</span>
              <progress max={Math.max(1, projects.length)} value={count} />
              <strong>{count}</strong>
            </div>
          );
        })}
      </section>

      <section className="panel report-panel">
        <h3>Team performance</h3>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department</th>
                <th>Assigned tasks</th>
                <th>Completed tasks</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => {
                const tasks = records.filter(
                  (r) => r.kind === 'task' && r.payload.employee === emp.id
                );
                const done = tasks.filter(
                  (t) => t.payload.status === 'Completed'
                ).length;
                return (
                  <tr key={emp.id}>
                    <td>
                      <strong>{emp.name}</strong> · {emp.role}
                    </td>
                    <td>{emp.department}</td>
                    <td className="tabular-nums">{tasks.length}</td>
                    <td className="tabular-nums">{done}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
