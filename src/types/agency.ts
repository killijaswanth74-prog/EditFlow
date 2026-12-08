export type ThemeMode = 'light' | 'dark' | 'system';
export type CurrencyCode = 'USD' | 'INR';

export type Tone = 'blue' | 'purple' | 'green' | 'orange' | 'pink' | 'neutral';

export type EditingCategory =
  | 'Video editing'
  | 'Photo editing'
  | 'Graphic design'
  | 'Audio editing'
  | 'Document editing';

export type ProjectStatus =
  | 'New Order'
  | 'Requirements Review'
  | 'Assigned'
  | 'In Progress'
  | 'Quality Check'
  | 'Revision Required'
  | 'Approved'
  | 'Delivered'
  | 'Completed';

export type TaskStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Failed'
  | 'Awaiting Approval'
  | 'Available'
  | 'Working'
  | 'Waiting for approval'
  | 'Error'
  | 'Offline';

export type ExpenseCategory =
  | 'Software & Tools'
  | 'Contractors & Freelancers'
  | 'Hardware & Studio'
  | 'Marketing & Ads'
  | 'Operations'
  | 'Other';

export type PaymentMethod =
  | 'Bank Transfer'
  | 'Card'
  | 'UPI'
  | 'Wire'
  | 'PayPal'
  | 'Cash';

export interface AIEmployee {
  id: string;
  name: string;
  role: string;
  defaultName: string;
  defaultRole: string;
  department: string;
  description: string;
  responsibilities: string[];
  tone: Tone;
}

export type RecordKind =
  | 'client'
  | 'project'
  | 'transaction'
  | 'task'
  | 'activity'
  | 'file';

export interface AgencyRecordPayload {
  name: string;
  client?: string;
  clientId?: string;
  company?: string;
  email?: string;
  phone?: string;
  notes?: string;
  category?: EditingCategory | ExpenseCategory | string;
  status?: string;
  deadline?: string;
  startDate?: string;
  employees?: string[];
  employee?: string;
  progress?: number;
  // Project financials (base USD)
  budget?: number;
  agreedRevenue?: number;
  budgetCurrency?: CurrencyCode;
  budgetOriginalAmount?: number;
  agreedRevenueCurrency?: CurrencyCode;
  agreedRevenueOriginalAmount?: number;
  // Transactions & adjustments
  amount?: number; // Always stored in base USD
  originalAmount?: number;
  originalCurrency?: CurrencyCode;
  exchangeRateAtEntry?: number | null;
  type?: 'Income' | 'Expense' | 'Adjustment' | string;
  adjustmentTarget?: 'revenue' | 'expense';
  paymentMethod?: PaymentMethod | string;
  projectName?: string;
  date?: string;
  updatedAt?: string;
  // Tasks & files
  assignedBy?: string;
  output?: string;
  error?: string;
  path?: string;
  projectId?: string;
  mime?: string;
  size?: number;
  dataUrl?: string;
}

export interface AgencyRecord {
  id: string;
  kind: RecordKind;
  payload: AgencyRecordPayload;
  created_at: string;
}

export type ApprovalActionType =
  | 'delete_project'
  | 'delete_record'
  | 'external_communication'
  | 'financial_commitment'
  | 'irreversible_action'
  | 'other';

export interface ApprovalRequest {
  id: string;
  title: string;
  description: string;
  actionType: ApprovalActionType;
  targetId?: string;
  targetKind?: RecordKind;
  requestedByEmployeeId: string;
  conversationId?: string;
  taskId?: string;
  status: 'Awaiting Approval' | 'Approved' | 'Rejected';
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface ChatMessage {
  id: string;
  role: 'ceo' | 'atlas';
  content: string;
  createdAt: string;
  delegatedTaskIds?: string[];
  approvalIds?: string[];
  toolActions?: string[];
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface WorkspaceSettings {
  workspaceName: string;
  billingEmail: string;
  ownerName: string;
  ownerTitle: string;
  theme: ThemeMode;
  currency: CurrencyCode;
  customExchangeRate: number | null;
  useCustomRate: boolean;
}

export interface ExchangeRateInfo {
  base: 'USD';
  target: 'INR';
  rate: number | null;
  source: 'live' | 'cached' | 'unavailable';
  updatedAt: string | null;
}

export interface WorkspaceState {
  settings: WorkspaceSettings;
  employees: AIEmployee[];
  records: AgencyRecord[];
  conversations: Conversation[];
  approvals: ApprovalRequest[];
}
