import type { AgencyRecord } from '../types/agency.ts';

export interface ProjectFinancialMetrics {
  projectId: string;
  projectName: string;
  clientName: string;
  status: string;
  projectBudget: number;
  agreedRevenue: number;
  amountReceived: number;
  pendingInvoices: number;
  remainingReceivable: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number | null;
  budgetRemaining: number;
}

export interface CategoryBreakdown {
  key: string;
  label: string;
  amountUsd: number;
  count: number;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  label: string;
  receivedRevenueUsd: number;
  expensesUsd: number;
  netProfitUsd: number;
}

export interface WorkspaceFinancialSummary {
  totalAgreedRevenueUsd: number;
  receivedRevenueUsd: number;
  pendingInvoicesUsd: number;
  totalRemainingReceivablesUsd: number;
  totalExpensesUsd: number;
  netProfitUsd: number;
  profitMargin: number | null;
  monthlyRevenueUsd: number;
  monthlyExpensesUsd: number;
  monthlyNetProfitUsd: number;
  monthlyPendingInvoicesUsd: number;
  yearlyRevenueUsd: number;
  yearlyExpensesUsd: number;
  yearlyNetProfitUsd: number;
  revenueByProject: CategoryBreakdown[];
  revenueByClient: CategoryBreakdown[];
  expensesByProject: CategoryBreakdown[];
  expensesByCategory: CategoryBreakdown[];
  projectFinancials: ProjectFinancialMetrics[];
  monthlySeries: MonthlyTrendPoint[];
}

export function roundUsd(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeProjectFinancials(
  project: AgencyRecord,
  allRecords: AgencyRecord[]
): ProjectFinancialMetrics {
  const transactions = allRecords.filter((r) => r.kind === 'transaction');
  const linked = transactions.filter((tx) => tx.payload.projectId === project.id);

  const amountReceived = roundUsd(
    linked.reduce((sum, tx) => {
      if (tx.payload.type === 'Income' && tx.payload.status === 'Paid') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      if (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'revenue') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      return sum;
    }, 0)
  );

  const pendingInvoices = roundUsd(
    linked
      .filter((tx) => tx.payload.type === 'Income' && tx.payload.status === 'Pending')
      .reduce((sum, tx) => sum + Number(tx.payload.amount ?? 0), 0)
  );

  const totalExpenses = roundUsd(
    linked.reduce((sum, tx) => {
      if (tx.payload.type === 'Expense') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      if (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'expense') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      return sum;
    }, 0)
  );

  const projectBudget = roundUsd(Number(project.payload.budget ?? 0));
  const agreedRevenue = roundUsd(Number(project.payload.agreedRevenue ?? 0));
  const remainingReceivable = roundUsd(agreedRevenue - amountReceived);
  const netProfit = roundUsd(amountReceived - totalExpenses);
  const profitMargin =
    amountReceived > 0 ? roundUsd((netProfit / amountReceived) * 100) : null;
  const budgetRemaining = roundUsd(projectBudget - totalExpenses);

  return {
    projectId: project.id,
    projectName: project.payload.name,
    clientName: project.payload.client || 'Unassigned',
    status: project.payload.status || 'New Order',
    projectBudget,
    agreedRevenue,
    amountReceived,
    pendingInvoices,
    remainingReceivable,
    totalExpenses,
    netProfit,
    profitMargin,
    budgetRemaining,
  };
}

export function computeWorkspaceFinancials(
  records: AgencyRecord[],
  options?: { monthPrefix?: string; yearPrefix?: string }
): WorkspaceFinancialSummary {
  const monthPrefix = options?.monthPrefix || '2026-12';
  const yearPrefix = options?.yearPrefix || monthPrefix.slice(0, 4);

  const projects = records.filter((r) => r.kind === 'project');
  const transactions = records.filter((r) => r.kind === 'transaction');

  const projectFinancials = projects.map((p) => computeProjectFinancials(p, records));

  const receivedRevenueUsd = roundUsd(
    transactions.reduce((sum, tx) => {
      if (tx.payload.type === 'Income' && tx.payload.status === 'Paid') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      if (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'revenue') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      return sum;
    }, 0)
  );

  const pendingInvoicesUsd = roundUsd(
    transactions
      .filter((tx) => tx.payload.type === 'Income' && tx.payload.status === 'Pending')
      .reduce((sum, tx) => sum + Number(tx.payload.amount ?? 0), 0)
  );

  const totalExpensesUsd = roundUsd(
    transactions.reduce((sum, tx) => {
      if (tx.payload.type === 'Expense') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      if (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'expense') {
        return sum + Number(tx.payload.amount ?? 0);
      }
      return sum;
    }, 0)
  );

  const netProfitUsd = roundUsd(receivedRevenueUsd - totalExpensesUsd);
  const profitMargin =
    receivedRevenueUsd > 0 ? roundUsd((netProfitUsd / receivedRevenueUsd) * 100) : null;

  // Agreed revenue across projects + any unlinked standalone Income transactions
  const projectAgreedSum = projectFinancials.reduce((s, p) => s + p.agreedRevenue, 0);
  const standaloneIncome = transactions
    .filter((tx) => tx.payload.type === 'Income' && !tx.payload.projectId)
    .reduce((s, tx) => s + Number(tx.payload.amount ?? 0), 0);
  const totalAgreedRevenueUsd = roundUsd(projectAgreedSum + standaloneIncome);

  // Remaining receivables: project balances (clamped >= 0 per project) + unlinked pending invoices
  const projectReceivableSum = projectFinancials.reduce(
    (s, p) => s + Math.max(0, p.remainingReceivable),
    0
  );
  const standalonePending = transactions
    .filter(
      (tx) =>
        tx.payload.type === 'Income' &&
        tx.payload.status === 'Pending' &&
        !tx.payload.projectId
    )
    .reduce((s, tx) => s + Number(tx.payload.amount ?? 0), 0);
  const totalRemainingReceivablesUsd = roundUsd(
    projectReceivableSum + standalonePending
  );

  // Period filters (Monthly & Yearly)
  const inMonth = (tx: AgencyRecord) => Boolean(tx.payload.date?.startsWith(monthPrefix));
  const inYear = (tx: AgencyRecord) => Boolean(tx.payload.date?.startsWith(yearPrefix));

  const sumReceived = (list: AgencyRecord[]) =>
    roundUsd(
      list.reduce((sum, tx) => {
        if (tx.payload.type === 'Income' && tx.payload.status === 'Paid') {
          return sum + Number(tx.payload.amount ?? 0);
        }
        if (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'revenue') {
          return sum + Number(tx.payload.amount ?? 0);
        }
        return sum;
      }, 0)
    );

  const sumExpenses = (list: AgencyRecord[]) =>
    roundUsd(
      list.reduce((sum, tx) => {
        if (tx.payload.type === 'Expense') {
          return sum + Number(tx.payload.amount ?? 0);
        }
        if (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'expense') {
          return sum + Number(tx.payload.amount ?? 0);
        }
        return sum;
      }, 0)
    );

  const monthList = transactions.filter(inMonth);
  const yearList = transactions.filter(inYear);

  const monthlyRevenueUsd = sumReceived(monthList);
  const monthlyExpensesUsd = sumExpenses(monthList);
  const monthlyNetProfitUsd = roundUsd(monthlyRevenueUsd - monthlyExpensesUsd);
  const monthlyPendingInvoicesUsd = roundUsd(
    monthList
      .filter((tx) => tx.payload.type === 'Income' && tx.payload.status === 'Pending')
      .reduce((sum, tx) => sum + Number(tx.payload.amount ?? 0), 0)
  );

  const yearlyRevenueUsd = sumReceived(yearList);
  const yearlyExpensesUsd = sumExpenses(yearList);
  const yearlyNetProfitUsd = roundUsd(yearlyRevenueUsd - yearlyExpensesUsd);

  // Breakdowns
  const revByProjMap = new Map<string, CategoryBreakdown>();
  const revByClientMap = new Map<string, CategoryBreakdown>();
  const expByProjMap = new Map<string, CategoryBreakdown>();
  const expByCatMap = new Map<string, CategoryBreakdown>();

  for (const tx of transactions) {
    const amt = Number(tx.payload.amount ?? 0);
    const proj = projects.find((p) => p.id === tx.payload.projectId);
    const projKey = proj?.id || tx.payload.projectName || 'unassigned';
    const projLabel = proj?.payload.name || tx.payload.projectName || 'General agency';
    const clientLabel = tx.payload.client || proj?.payload.client || 'Unassigned';

    if (
      (tx.payload.type === 'Income' && tx.payload.status === 'Paid') ||
      (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'revenue')
    ) {
      const pEntry = revByProjMap.get(projKey) ?? {
        key: projKey,
        label: projLabel,
        amountUsd: 0,
        count: 0,
      };
      pEntry.amountUsd = roundUsd(pEntry.amountUsd + amt);
      pEntry.count += 1;
      revByProjMap.set(projKey, pEntry);

      const cEntry = revByClientMap.get(clientLabel) ?? {
        key: clientLabel,
        label: clientLabel,
        amountUsd: 0,
        count: 0,
      };
      cEntry.amountUsd = roundUsd(cEntry.amountUsd + amt);
      cEntry.count += 1;
      revByClientMap.set(clientLabel, cEntry);
    }

    if (
      tx.payload.type === 'Expense' ||
      (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'expense')
    ) {
      const pEntry = expByProjMap.get(projKey) ?? {
        key: projKey,
        label: projLabel,
        amountUsd: 0,
        count: 0,
      };
      pEntry.amountUsd = roundUsd(pEntry.amountUsd + amt);
      pEntry.count += 1;
      expByProjMap.set(projKey, pEntry);

      const catLabel = tx.payload.category || 'Operations';
      const catEntry = expByCatMap.get(catLabel) ?? {
        key: catLabel,
        label: catLabel,
        amountUsd: 0,
        count: 0,
      };
      catEntry.amountUsd = roundUsd(catEntry.amountUsd + amt);
      catEntry.count += 1;
      expByCatMap.set(catLabel, catEntry);
    }
  }

  // Monthly series from all distinct YYYY-MM present in transactions
  const monthBuckets = new Map<string, { rev: number; exp: number }>();
  for (const tx of transactions) {
    const m = tx.payload.date?.slice(0, 7);
    if (!m || !/^\d{4}-\d{2}$/.test(m)) continue;
    const bucket = monthBuckets.get(m) ?? { rev: 0, exp: 0 };
    const amt = Number(tx.payload.amount ?? 0);
    if (
      (tx.payload.type === 'Income' && tx.payload.status === 'Paid') ||
      (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'revenue')
    ) {
      bucket.rev = roundUsd(bucket.rev + amt);
    } else if (
      tx.payload.type === 'Expense' ||
      (tx.payload.type === 'Adjustment' && tx.payload.adjustmentTarget === 'expense')
    ) {
      bucket.exp = roundUsd(bucket.exp + amt);
    }
    monthBuckets.set(m, bucket);
  }

  const monthlySeries: MonthlyTrendPoint[] = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([m, vals]) => {
      const dt = new Date(`${m}-15T12:00:00Z`);
      const label = Number.isNaN(dt.getTime())
        ? m
        : dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      return {
        month: m,
        label,
        receivedRevenueUsd: vals.rev,
        expensesUsd: vals.exp,
        netProfitUsd: roundUsd(vals.rev - vals.exp),
      };
    });

  const sortDesc = (list: CategoryBreakdown[]) =>
    list.sort((a, b) => b.amountUsd - a.amountUsd);

  return {
    totalAgreedRevenueUsd,
    receivedRevenueUsd,
    pendingInvoicesUsd,
    totalRemainingReceivablesUsd,
    totalExpensesUsd,
    netProfitUsd,
    profitMargin,
    monthlyRevenueUsd,
    monthlyExpensesUsd,
    monthlyNetProfitUsd,
    monthlyPendingInvoicesUsd,
    yearlyRevenueUsd,
    yearlyExpensesUsd,
    yearlyNetProfitUsd,
    revenueByProject: sortDesc(Array.from(revByProjMap.values())),
    revenueByClient: sortDesc(Array.from(revByClientMap.values())),
    expensesByProject: sortDesc(Array.from(expByProjMap.values())),
    expensesByCategory: sortDesc(Array.from(expByCatMap.values())),
    projectFinancials,
    monthlySeries,
  };
}
