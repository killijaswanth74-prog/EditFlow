import React, { useMemo, useState } from 'react';
import { Download, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { computeWorkspaceFinancials } from '../lib/finance.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Link } from '../components/Shell.tsx';
import {
  Button,
  Dialog,
  EmptyState,
  NewRecordButton,
  PageHeading,
  RecordForm,
  StatusBadge,
} from '../components/ui.tsx';
import type { AgencyRecord } from '../types/agency.ts';

type FinanceTab = 'all' | 'revenue' | 'expenses' | 'adjustments';
type PeriodMode = 'month' | 'year' | 'all';

export function FinancePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const {
    records,
    settings,
    effectiveInrRate,
    exchangeRate,
    refreshExchangeRate,
    setCurrency,
    deleteRecord,
    saveRecord,
    formatMoney,
    formatOriginalMoney,
    notify,
  } = useWorkspace();

  const [editingTx, setEditingTx] = useState<AgencyRecord | null>(null);
  const [deletingTx, setDeletingTx] = useState<AgencyRecord | null>(null);
  const [month, setMonth] = useState('2026-12');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [activeTab, setActiveTab] = useState<FinanceTab>('all');

  const summary = useMemo(
    () =>
      computeWorkspaceFinancials(records, {
        monthPrefix: month,
        yearPrefix: month.slice(0, 4),
      }),
    [records, month]
  );

  const periodTransactions = useMemo(() => {
    const allTx = records.filter((r) => r.kind === 'transaction');
    return allTx.filter((t) => {
      if (periodMode === 'month' && !t.payload.date?.startsWith(month)) return false;
      if (periodMode === 'year' && !t.payload.date?.startsWith(month.slice(0, 4))) return false;
      if (activeTab === 'revenue') return t.payload.type === 'Income';
      if (activeTab === 'expenses') return t.payload.type === 'Expense';
      if (activeTab === 'adjustments') return t.payload.type === 'Adjustment';
      return true;
    });
  }, [records, month, periodMode, activeTab]);

  const displayRevenue =
    periodMode === 'month'
      ? summary.monthlyRevenueUsd
      : periodMode === 'year'
        ? summary.yearlyRevenueUsd
        : summary.receivedRevenueUsd;

  const displayExpenses =
    periodMode === 'month'
      ? summary.monthlyExpensesUsd
      : periodMode === 'year'
        ? summary.yearlyExpensesUsd
        : summary.totalExpensesUsd;

  const displayNetProfit =
    periodMode === 'month'
      ? summary.monthlyNetProfitUsd
      : periodMode === 'year'
        ? summary.yearlyNetProfitUsd
        : summary.netProfitUsd;

  const displayReceivables =
    periodMode === 'month'
      ? summary.monthlyPendingInvoicesUsd
      : summary.totalRemainingReceivablesUsd;

  function downloadInvoice(tx: AgencyRecord) {
    const formattedAmount = formatMoney(tx.payload.amount ?? 0);
    const content = [
      settings.workspaceName.toUpperCase(),
      `ENTRY ${tx.id.slice(0, 8).toUpperCase()} (${tx.payload.type ?? 'Income'})`,
      `Date: ${tx.payload.date ?? ''}`,
      tx.payload.projectName ? `Project: ${tx.payload.projectName}` : '',
      `Client: ${tx.payload.client || 'Internal'}`,
      `Description: ${tx.payload.name}`,
      tx.payload.paymentMethod ? `Method: ${tx.payload.paymentMethod}` : '',
      tx.payload.category ? `Category: ${tx.payload.category}` : '',
      `Display Amount (${settings.currency}): ${formattedAmount}`,
      tx.payload.originalCurrency && tx.payload.originalAmount !== undefined
        ? `Original Recorded Entry: ${formatOriginalMoney(tx.payload.originalAmount, tx.payload.originalCurrency)} ${tx.payload.originalCurrency}`
        : '',
      `Normalized Base Amount (USD): $${(tx.payload.amount ?? 0).toFixed(2)}`,
      `Status: ${tx.payload.status ?? 'Paid'}`,
      tx.payload.notes ? `Notes: ${tx.payload.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    a.download = `invoice-${tx.id.slice(0, 8)}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <PageHeading
        title="Finance"
        subtitle="Automatic revenue, expenses, receivables, and project profitability from source records."
      >
        <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--card)] p-0.5">
          <button
            type="button"
            onClick={() => void setCurrency('USD')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              settings.currency === 'USD'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            USD ($)
          </button>
          <button
            type="button"
            onClick={() => void setCurrency('INR')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              settings.currency === 'INR'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            INR (₹)
          </button>
        </div>

        <select
          aria-label="Financial period scope"
          value={periodMode}
          onChange={(e) => setPeriodMode(e.target.value as PeriodMode)}
        >
          <option value="month">Monthly ({month})</option>
          <option value="year">Yearly ({month.slice(0, 4)})</option>
          <option value="all">All Time</option>
        </select>

        {periodMode !== 'all' && (
          <input
            aria-label="Finance month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        )}

        <NewRecordButton
          kind="transaction"
          label="Adjustment"
          defaultTransactionType="Adjustment"
          variant="outline"
        />
        <NewRecordButton kind="transaction" label="Add entry" />
      </PageHeading>

      {settings.currency === 'INR' && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-xs">
          <div>
            {effectiveInrRate ? (
              <span>
                Converting from base <strong>USD</strong> at{' '}
                <strong className="tabular-nums">
                  1 USD = ₹{effectiveInrRate.toFixed(2)}
                </strong>{' '}
                <span className="text-[var(--muted-foreground)]">
                  (
                  {settings.useCustomRate
                    ? 'Custom configured rate'
                    : exchangeRate.source === 'unavailable'
                      ? 'Fallback configured rate'
                      : `${exchangeRate.source} market rate`}
                  )
                </span>
              </span>
            ) : (
              <span className="text-[var(--destructive)]">
                Live exchange-rate API unavailable and no custom rate is configured. Set a custom USD → INR rate in Settings to display converted INR values.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshExchangeRate(true)}
            >
              <RefreshCw size={13} /> Refresh rate
            </Button>
            <Link to="/settings" onNavigate={onNavigate}>
              <Button variant="outline" size="sm">
                Currency settings
              </Button>
            </Link>
          </div>
        </div>
      )}

      <div className="finance-metrics">
        <article className="metric-card">
          <p>Received Revenue (Cash)</p>
          <strong className="tabular-nums">{formatMoney(displayRevenue)}</strong>
          <small>
            Agreed total: {formatMoney(summary.totalAgreedRevenueUsd)}
          </small>
        </article>
        <article className="metric-card">
          <p>Total Expenses</p>
          <strong className="tabular-nums">{formatMoney(displayExpenses)}</strong>
          <small>
            {settings.currency} · {periodMode === 'all' ? 'All time' : periodMode === 'year' ? month.slice(0, 4) : month}
          </small>
        </article>
        <article className="metric-card">
          <p>Net Profit</p>
          <strong
            className={`tabular-nums ${
              displayNetProfit < 0 ? 'text-[var(--destructive)]' : 'text-[var(--success)]'
            }`}
          >
            {formatMoney(displayNetProfit)}
          </strong>
          <small>
            Margin:{' '}
            {displayRevenue > 0
              ? `${((displayNetProfit / displayRevenue) * 100).toFixed(1)}%`
              : '—'}
          </small>
        </article>
        <article className="metric-card">
          <p>{periodMode === 'month' ? 'Pending Invoices' : 'Pending Receivables'}</p>
          <strong className="tabular-nums text-[var(--orange)]">
            {formatMoney(displayReceivables)}
          </strong>
          <small>
            Unpaid balances &amp; pending invoices
          </small>
        </article>
      </div>

      {/* Category & Project Rollups */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <section className="panel p-4">
          <h4 className="mb-3">Revenue by Project</h4>
          <div className="flex flex-col gap-2 text-xs">
            {summary.revenueByProject.slice(0, 5).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="truncate text-[var(--muted-foreground)]">{item.label}</span>
                <strong className="tabular-nums">{formatMoney(item.amountUsd)}</strong>
              </div>
            ))}
            {!summary.revenueByProject.length && (
              <span className="text-[var(--muted-foreground)]">No collected revenue yet.</span>
            )}
          </div>
        </section>

        <section className="panel p-4">
          <h4 className="mb-3">Revenue by Client</h4>
          <div className="flex flex-col gap-2 text-xs">
            {summary.revenueByClient.slice(0, 5).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="truncate text-[var(--muted-foreground)]">{item.label}</span>
                <strong className="tabular-nums">{formatMoney(item.amountUsd)}</strong>
              </div>
            ))}
            {!summary.revenueByClient.length && (
              <span className="text-[var(--muted-foreground)]">No client payments yet.</span>
            )}
          </div>
        </section>

        <section className="panel p-4">
          <h4 className="mb-3">Expenses by Project</h4>
          <div className="flex flex-col gap-2 text-xs">
            {summary.expensesByProject.slice(0, 5).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="truncate text-[var(--muted-foreground)]">{item.label}</span>
                <strong className="tabular-nums">{formatMoney(item.amountUsd)}</strong>
              </div>
            ))}
            {!summary.expensesByProject.length && (
              <span className="text-[var(--muted-foreground)]">No project expenses yet.</span>
            )}
          </div>
        </section>

        <section className="panel p-4">
          <h4 className="mb-3">Expenses by Category</h4>
          <div className="flex flex-col gap-2 text-xs">
            {summary.expensesByCategory.slice(0, 5).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="truncate text-[var(--muted-foreground)]">{item.label}</span>
                <strong className="tabular-nums">{formatMoney(item.amountUsd)}</strong>
              </div>
            ))}
            {!summary.expensesByCategory.length && (
              <span className="text-[var(--muted-foreground)]">No expenses categorized yet.</span>
            )}
          </div>
        </section>
      </div>

      <div className="tabs-row">
        {[
          ['all', 'All entries'],
          ['revenue', 'Revenue'],
          ['expenses', 'Expenses'],
          ['adjustments', 'Adjustments'],
        ].map(([id, label]) => (
          <Button
            key={id}
            variant="ghost"
            className={activeTab === id ? 'tab-active' : ''}
            onClick={() => setActiveTab(id as FinanceTab)}
          >
            {label}
          </Button>
        ))}
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Financial Ledger</h3>
            <p>
              Derived totals are calculated from these source entries. Use Adjustments for explicit manual corrections.
            </p>
          </div>
          <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
            {periodTransactions.length} entries
          </span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th>Project</th>
                <th>Client</th>
                <th>Date</th>
                <th>Type / Method</th>
                <th>Original</th>
                <th>Converted ({settings.currency})</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {periodTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td>
                    <strong>{tx.payload.name}</strong>
                    {tx.payload.notes && (
                      <small className="block text-[var(--muted-foreground)]">
                        {tx.payload.notes}
                      </small>
                    )}
                  </td>
                  <td>{tx.payload.projectName || 'General agency'}</td>
                  <td>{tx.payload.client || '—'}</td>
                  <td className="tabular-nums">{tx.payload.date}</td>
                  <td>
                    <span>{tx.payload.type}</span>
                    {(tx.payload.paymentMethod || tx.payload.category) && (
                      <small className="block text-[var(--muted-foreground)]">
                        {tx.payload.paymentMethod || tx.payload.category}
                      </small>
                    )}
                  </td>
                  <td className="tabular-nums text-[var(--muted-foreground)]">
                    {tx.payload.originalAmount !== undefined && tx.payload.originalCurrency
                      ? `${formatOriginalMoney(tx.payload.originalAmount, tx.payload.originalCurrency)} ${tx.payload.originalCurrency}`
                      : formatOriginalMoney(tx.payload.amount, 'USD')}
                  </td>
                  <td className="tabular-nums font-medium">
                    {formatMoney(tx.payload.amount)}
                  </td>
                  <td>
                    <StatusBadge status={tx.payload.status ?? 'Paid'} />
                  </td>
                  <td>
                    <div className="flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${tx.payload.name}`}
                        onClick={() => setEditingTx(tx)}
                      >
                        <Pencil size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Download invoice ${tx.payload.name}`}
                        onClick={() => downloadInvoice(tx)}
                      >
                        <Download size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${tx.payload.name}`}
                        onClick={() => setDeletingTx(tx)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!periodTransactions.length && (
          <EmptyState
            title="No matching financial entries"
            description="Record revenue, expenses, or manual adjustments to track your agency finances."
          />
        )}
      </section>

      <Dialog
        open={!!editingTx}
        onOpenChange={(v) => {
          if (!v) setEditingTx(null);
        }}
        title="Edit financial entry"
        description="Update the project link, amount, currency, or payment status."
      >
        {editingTx && (
          <RecordForm
            kind="transaction"
            record={editingTx}
            onClose={() => setEditingTx(null)}
          />
        )}
      </Dialog>

      <Dialog
        open={!!deletingTx}
        onOpenChange={(v) => {
          if (!v) setDeletingTx(null);
        }}
        title={`Delete "${deletingTx?.payload.name ?? ''}"?`}
        description="This permanently removes the transaction and recalculates project and dashboard totals automatically."
      >
        <div className="form-footer">
          <Button variant="outline" onClick={() => setDeletingTx(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              if (!deletingTx) return;
              try {
                await deleteRecord(deletingTx.id);
                await saveRecord('activity', {
                  name: `Deleted financial entry: ${deletingTx.payload.name}`,
                  employee: 'finance',
                  date: new Date().toISOString(),
                });
                setDeletingTx(null);
                notify('Transaction deleted');
              } catch (err) {
                notify(
                  err instanceof Error ? err.message : 'Could not delete entry',
                  'error'
                );
              }
            }}
          >
            <Trash2 size={14} /> Delete entry
          </Button>
        </div>
      </Dialog>
    </>
  );
}
