import type { AccountId } from "../lib/router";

export type AccountGroup = "personal" | "business";
export type AccountKind = "deposit" | "credit" | "loan";

export type AccountRecord = {
  id: AccountId;
  group: AccountGroup;
  kind: AccountKind;
  name: string;
  shortName: string;
  subtitle: string;
  mask: string;
  fullAccountNumber: string;
  routingNumber: string;
  balance: number; // Current balance (deposit balance, card balance, drawn principal, or remaining loan principal)
  available: number; // Available balance (or available credit for credit accounts, or equity/original info for loans)
  creditLimit?: number;
  originalPrincipal?: number;
  maturityDate?: string;
  openedDate?: string;
  apy?: number;
  apr?: number;
  status: "Active" | "Auto-Sweep On" | "Locked Rate" | "Current" | "Frozen";
  entityName?: string;
  customerId?: string;
  ownerEmail?: string;
  monthlyFee: string;
};

export type TransactionItem = {
  id: string;
  accountId: AccountId;
  date: string;
  merchant: string;
  category: string;
  method:
    | "ACH"
    | "Wire"
    | "Debit Card"
    | "Credit Card"
    | "Zelle®"
    | "Check"
    | "Mobile Deposit"
    | "Transfer"
    | "Interest"
    | "Credit Draw"
    | "Payment"
    | "Reward Credit";
  amount: number; // positive = credit/inflow/paydown, negative = debit/outflow/charge
  status: "Posted" | "Pending" | "Cleared";
  reference: string;
  checkNumber?: string;
  memo?: string;
  cardholder?: string;
};

export type EmployeeCard = {
  id: string;
  holder: string;
  role: string;
  last4: string;
  monthlyLimit: number;
  monthSpend: number;
  frozen: boolean;
  customerId?: string;
};

export type SavingsGoal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  targetDate: string;
  monthlyAuto: number;
};

export type PositivePayException = {
  id: string;
  checkNumber: string;
  payee: string;
  amount: number;
  presentedDate: string;
  reason: string;
  decision: "pending" | "approved" | "returned";
};

export type PendingBusinessApproval = {
  id: string;
  type: "Wire" | "ACH Batch" | "Vendor Bill";
  title: string;
  initiatedBy: string;
  amount: number;
  dueDate: string;
  status: "pending" | "approved" | "rejected";
};

export type CashFlowMonth = {
  month: string;
  inflow: number;
  outflow: number;
};

export const INITIAL_ACCOUNTS: AccountRecord[] = [];

export const INITIAL_TRANSACTIONS: TransactionItem[] = [];

export const INITIAL_EMPLOYEE_CARDS: EmployeeCard[] = [];

export const MORTGAGE_ESCROW_ITEMS: { label: string; value: string; note: string }[] = [];

export const INITIAL_SAVINGS_GOALS: SavingsGoal[] = [];

export const INITIAL_POSITIVE_PAY: PositivePayException[] = [];

export const INITIAL_BUSINESS_APPROVALS: PendingBusinessApproval[] = [];

export const TEAM_SIGNERS: { name: string; role: string; access: string; wireLimit: string; active: boolean }[] = [];

export const PERSONAL_CASHFLOW: CashFlowMonth[] = [];

export const BUSINESS_CASHFLOW: CashFlowMonth[] = [];

export const STATEMENTS_LIST: { period: string; status: string; date: string }[] = [];

export function formatCurrency(amount: number, showSign = false): string {
  const abs = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (amount < 0) return `-$${abs}`;
  if (showSign && amount > 0) return `+$${abs}`;
  return `$${abs}`;
}
