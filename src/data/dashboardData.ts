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
  fullAccountNumber: string; // Illustrative demo number
  routingNumber: string;
  balance: number; // Current balance (deposit balance, card balance, drawn principal, or remaining loan principal)
  available: number; // Available balance (or available credit for credit accounts, or equity/original info for loans)
  creditLimit?: number;
  originalPrincipal?: number;
  maturityDate?: string;
  openedDate?: string;
  apy?: number;
  apr?: number;
  status: "Active" | "Auto-Sweep On" | "Locked Rate" | "Current";
  entityName?: string;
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

export const INITIAL_ACCOUNTS: AccountRecord[] = [
  {
    id: "checking",
    group: "personal",
    kind: "deposit",
    name: "Essential Checking",
    shortName: "Personal Checking",
    subtitle: "Personal · $0 Monthly Fee · No Minimums",
    mask: "•••• 4821",
    fullAccountNumber: "0048 2190 4821",
    routingNumber: "122 238 200",
    balance: 18420.65,
    available: 17985.4,
    status: "Active",
    monthlyFee: "$0.00 / mo",
  },
  {
    id: "savings",
    group: "personal",
    kind: "deposit",
    name: "High-Yield Savings",
    shortName: "High-Yield Savings",
    subtitle: "Personal · 3.85% APY* Tiered Reserve",
    mask: "•••• 7104",
    fullAccountNumber: "0071 0432 7104",
    routingNumber: "122 238 200",
    balance: 64850.18,
    available: 64850.18,
    apy: 3.85,
    status: "Active",
    monthlyFee: "$0.00 / mo",
  },
  {
    id: "cd",
    group: "personal",
    kind: "deposit",
    name: "12-Month Certificate of Deposit",
    shortName: "12-Month CD",
    subtitle: "Personal · 4.10% APY* Fixed Term · Matures Aug 15, 2026",
    mask: "•••• 5509",
    fullAccountNumber: "0055 0918 5509",
    routingNumber: "122 238 200",
    balance: 51068.42,
    available: 51068.42,
    apy: 4.1,
    maturityDate: "Aug 15, 2026",
    status: "Locked Rate",
    monthlyFee: "$0.00 / mo",
  },
  {
    id: "mortgage",
    group: "personal",
    kind: "loan",
    name: "30-Year Fixed Home Mortgage",
    shortName: "Home Mortgage",
    subtitle: "Personal · 6.125% Fixed APR · 1842 Bayside Dr, Newport Beach",
    mask: "•••• 6612",
    fullAccountNumber: "MTG-2022-6612",
    routingNumber: "122 238 200",
    balance: 468240.0,
    available: 71760.0, // Principal Paid to Date
    originalPrincipal: 540000.0,
    apr: 6.125,
    maturityDate: "Oct 01, 2052",
    status: "Current",
    monthlyFee: "$3,250.00 / mo PITI",
  },
  {
    id: "business-checking",
    group: "business",
    kind: "deposit",
    name: "Business Advantage Checking",
    shortName: "Business Checking",
    subtitle: "Golden Coast Provisions LLC · Operating",
    mask: "•••• 9340",
    fullAccountNumber: "0093 4088 9340",
    routingNumber: "122 238 200",
    balance: 284910.42,
    available: 272410.42,
    status: "Active",
    entityName: "Golden Coast Provisions LLC",
    monthlyFee: "Waived (Avg Bal)",
  },
  {
    id: "business-savings",
    group: "business",
    kind: "deposit",
    name: "Commercial Money Market",
    shortName: "Business Reserve",
    subtitle: "Golden Coast Provisions LLC · 4.15% APY* Sweep",
    mask: "•••• 8815",
    fullAccountNumber: "0088 1590 8815",
    routingNumber: "122 238 200",
    balance: 412600.0,
    available: 412600.0,
    apy: 4.15,
    status: "Auto-Sweep On",
    entityName: "Golden Coast Provisions LLC",
    monthlyFee: "$0.00 / mo",
  },
  {
    id: "business-card",
    group: "business",
    kind: "credit",
    name: "BancEdge® Commercial Rewards Card",
    shortName: "BancEdge Card",
    subtitle: "Golden Coast Provisions LLC · 2% Unlimited Cash Back · 4 Cards",
    mask: "•••• 3091",
    fullAccountNumber: "4815 9200 1104 3091",
    routingNumber: "122 238 200",
    balance: 11480.25, // Statement / current balance owed
    available: 63519.75, // Available credit
    creditLimit: 75000.0,
    apr: 18.49,
    status: "Active",
    entityName: "Golden Coast Provisions LLC",
    monthlyFee: "$0 Annual Fee",
  },
  {
    id: "business-credit",
    group: "business",
    kind: "credit",
    name: "Commercial Line of Credit",
    shortName: "Business Credit Line",
    subtitle: "Golden Coast Provisions LLC · 7.25% Variable APR",
    mask: "•••• 2208",
    fullAccountNumber: "LOC-2026-2208",
    routingNumber: "122 238 200",
    balance: 64500.0, // Current Drawn Principal
    available: 185500.0, // Remaining Available Credit
    creditLimit: 250000.0,
    apr: 7.25,
    status: "Active",
    entityName: "Golden Coast Provisions LLC",
    monthlyFee: "0.25% Unused Fee",
  },
  {
    id: "commercial-loan",
    group: "business",
    kind: "loan",
    name: "Commercial Real Estate Term Loan",
    shortName: "CRE Warehouse Loan",
    subtitle: "Golden Coast Provisions LLC · 6.65% Fixed · SBA 504 Facility",
    mask: "•••• 7741",
    fullAccountNumber: "CRE-2023-7741",
    routingNumber: "122 238 200",
    balance: 782500.0,
    available: 167500.0, // Principal Repaid to Date
    originalPrincipal: 950000.0,
    apr: 6.65,
    maturityDate: "Jun 01, 2038",
    status: "Current",
    entityName: "Golden Coast Provisions LLC",
    monthlyFee: "$7,940.00 / mo P&I",
  },
];

export const INITIAL_TRANSACTIONS: TransactionItem[] = [
  // Personal Checking
  {
    id: "tx-p1",
    accountId: "checking",
    date: "Feb 26, 2026",
    merchant: "Trader Joe's #142 — Irvine",
    category: "Groceries",
    method: "Debit Card",
    amount: -148.35,
    status: "Pending",
    reference: "POS-882910",
    memo: "Contactless Apple Pay",
  },
  {
    id: "tx-p2",
    accountId: "checking",
    date: "Feb 25, 2026",
    merchant: "Golden Coast Provisions — Owner Draw",
    category: "Income",
    method: "ACH",
    amount: 6400.0,
    status: "Posted",
    reference: "ACH-492018",
    memo: "Bi-weekly distribution",
  },
  {
    id: "tx-p3",
    accountId: "checking",
    date: "Feb 24, 2026",
    merchant: "Zelle® to Elena Alvarez",
    category: "Transfers",
    method: "Zelle®",
    amount: -286.9,
    status: "Pending",
    reference: "ZEL-901233",
    memo: "Dinner split — Laguna",
  },
  {
    id: "tx-p4",
    accountId: "checking",
    date: "Feb 22, 2026",
    merchant: "Southern California Edison",
    category: "Utilities",
    method: "ACH",
    amount: -214.6,
    status: "Posted",
    reference: "BILL-771204",
    memo: "AutoPay Electric",
  },
  {
    id: "tx-p5",
    accountId: "checking",
    date: "Feb 20, 2026",
    merchant: "Pacific Coast Mortgage Servicing",
    category: "Housing",
    method: "ACH",
    amount: -3250.0,
    status: "Posted",
    reference: "ACH-339102",
    memo: "Monthly mortgage autopay",
  },
  {
    id: "tx-p6",
    accountId: "checking",
    date: "Feb 18, 2026",
    merchant: "Mobile Check Deposit #1084",
    category: "Deposit",
    method: "Mobile Deposit",
    amount: 1250.0,
    status: "Cleared",
    reference: "MCD-445198",
    checkNumber: "1084",
    memo: "Consulting reimbursement",
  },
  {
    id: "tx-p7",
    accountId: "checking",
    date: "Feb 15, 2026",
    merchant: "Blue Bottle Coffee — Newport",
    category: "Dining",
    method: "Debit Card",
    amount: -18.75,
    status: "Posted",
    reference: "POS-552109",
  },
  {
    id: "tx-p8",
    accountId: "checking",
    date: "Feb 11, 2026",
    merchant: "Transfer to High-Yield Savings •••• 7104",
    category: "Savings",
    method: "Transfer",
    amount: -1500.0,
    status: "Posted",
    reference: "INT-884012",
    memo: "Monthly Auto-Save",
  },

  // High-Yield Savings
  {
    id: "tx-s1",
    accountId: "savings",
    date: "Feb 24, 2026",
    merchant: "Monthly Interest Dividend (3.85% APY)",
    category: "Interest",
    method: "Interest",
    amount: 204.62,
    status: "Posted",
    reference: "DIV-2026-02",
    memo: "Average daily balance yield",
  },
  {
    id: "tx-s2",
    accountId: "savings",
    date: "Feb 11, 2026",
    merchant: "Transfer from Essential Checking •••• 4821",
    category: "Savings",
    method: "Transfer",
    amount: 1500.0,
    status: "Posted",
    reference: "INT-884012",
    memo: "Monthly Auto-Save",
  },
  {
    id: "tx-s3",
    accountId: "savings",
    date: "Jan 25, 2026",
    merchant: "Monthly Interest Dividend (3.85% APY)",
    category: "Interest",
    method: "Interest",
    amount: 198.41,
    status: "Posted",
    reference: "DIV-2026-01",
  },
  {
    id: "tx-s4",
    accountId: "savings",
    date: "Jan 11, 2026",
    merchant: "Transfer from Essential Checking •••• 4821",
    category: "Savings",
    method: "Transfer",
    amount: 1500.0,
    status: "Posted",
    reference: "INT-773190",
    memo: "Monthly Auto-Save",
  },
  {
    id: "tx-s5",
    accountId: "savings",
    date: "Dec 28, 2025",
    merchant: "Year-End Bonus Reserve Allocation",
    category: "Deposit",
    method: "Transfer",
    amount: 8500.0,
    status: "Posted",
    reference: "INT-612090",
  },

  // Business Checking
  {
    id: "tx-b1",
    accountId: "business-checking",
    date: "Feb 26, 2026",
    merchant: "Whole Foods Regional Distribution — Settlement",
    category: "Accounts Receivable",
    method: "ACH",
    amount: 48620.0,
    status: "Posted",
    reference: "ACH-992104",
    memo: "Invoice #INV-2026-0891",
  },
  {
    id: "tx-b2",
    accountId: "business-checking",
    date: "Feb 26, 2026",
    merchant: "Outbound Wire — Pacific Cold Storage Logistics",
    category: "Supply Chain",
    method: "Wire",
    amount: -12500.0,
    status: "Pending",
    reference: "FED-20260226-441",
    memo: "Q1 refrigerated freight retainer",
  },
  {
    id: "tx-b3",
    accountId: "business-checking",
    date: "Feb 25, 2026",
    merchant: "ADP Bi-Weekly Payroll — 34 Employees",
    category: "Payroll",
    method: "ACH",
    amount: -38450.25,
    status: "Posted",
    reference: "PRL-2026-04",
    memo: "Approved via Dual Control",
  },
  {
    id: "tx-b4",
    accountId: "business-checking",
    date: "Feb 24, 2026",
    merchant: "BancEdge Merchant Card Settlement",
    category: "Merchant Sales",
    method: "ACH",
    amount: 19340.8,
    status: "Posted",
    reference: "MRCH-81203",
    memo: "Daily POS batch settlement",
  },
  {
    id: "tx-b5",
    accountId: "business-checking",
    date: "Feb 22, 2026",
    merchant: "Check #4182 — Santa Ana Packaging Supply Co.",
    category: "Inventory",
    method: "Check",
    amount: -6840.0,
    status: "Cleared",
    reference: "CHK-4182",
    checkNumber: "4182",
    memo: "Positive Pay Verified",
  },
  {
    id: "tx-b6",
    accountId: "business-checking",
    date: "Feb 20, 2026",
    merchant: "Irvine Industrial Park — Warehouse Lease",
    category: "Facilities",
    method: "ACH",
    amount: -14200.0,
    status: "Posted",
    reference: "ACH-674210",
    memo: "Unit 4B Monthly Lease",
  },
  {
    id: "tx-b7",
    accountId: "business-checking",
    date: "Feb 18, 2026",
    merchant: "Inbound Wire — Erewhon Wholesale Partner",
    category: "Accounts Receivable",
    method: "Wire",
    amount: 34150.0,
    status: "Posted",
    reference: "FED-20260218-119",
    memo: "Feb produce fulfillment",
  },

  // Business Money Market
  {
    id: "tx-bm1",
    accountId: "business-savings",
    date: "Feb 25, 2026",
    merchant: "Treasury Automated Excess Cash Sweep",
    category: "Treasury Sweep",
    method: "Transfer",
    amount: 25000.0,
    status: "Posted",
    reference: "SWP-990412",
    memo: "Target peg above $250k operating floor",
  },
  {
    id: "tx-bm2",
    accountId: "business-savings",
    date: "Feb 24, 2026",
    merchant: "Commercial Money Market Yield (4.15% APY)",
    category: "Interest",
    method: "Interest",
    amount: 1412.88,
    status: "Posted",
    reference: "DIV-CMM-02",
  },
  {
    id: "tx-bm3",
    accountId: "business-savings",
    date: "Jan 31, 2026",
    merchant: "Q4 Federal & CA Franchise Tax Reserve",
    category: "Tax Reserve",
    method: "Transfer",
    amount: 40000.0,
    status: "Posted",
    reference: "SWP-883104",
  },
  {
    id: "tx-bm4",
    accountId: "business-savings",
    date: "Jan 25, 2026",
    merchant: "Commercial Money Market Yield (4.15% APY)",
    category: "Interest",
    method: "Interest",
    amount: 1320.54,
    status: "Posted",
    reference: "DIV-CMM-01",
  },

  // Business Credit Line
  {
    id: "tx-bc1",
    accountId: "business-credit",
    date: "Feb 15, 2026",
    merchant: "Monthly Interest Payment — Auto Debit",
    category: "Interest Payment",
    method: "Payment",
    amount: -389.68,
    status: "Posted",
    reference: "LOC-INT-0226",
    memo: "7.25% Variable APR (Prime + 0.50%)",
  },
  {
    id: "tx-bc2",
    accountId: "business-credit",
    date: "Feb 04, 2026",
    merchant: "Principal Repayment from Business Checking •••• 9340",
    category: "Principal Paydown",
    method: "Payment",
    amount: 15500.0,
    status: "Posted",
    reference: "LOC-PAY-104",
    memo: "Reduces drawn balance",
  },
  {
    id: "tx-bc3",
    accountId: "business-credit",
    date: "Jan 18, 2026",
    merchant: "Working Capital Draw to Business Checking •••• 9340",
    category: "Credit Draw",
    method: "Credit Draw",
    amount: -45000.0,
    status: "Posted",
    reference: "LOC-DRW-088",
    memo: "Spring seasonal inventory expansion",
  },
  {
    id: "tx-bc4",
    accountId: "business-credit",
    date: "Dec 12, 2025",
    merchant: "Working Capital Draw to Business Checking •••• 9340",
    category: "Credit Draw",
    method: "Credit Draw",
    amount: -35000.0,
    status: "Posted",
    reference: "LOC-DRW-079",
    memo: "Cold-chain packaging purchase",
  },

  // 12-Month CD
  {
    id: "tx-cd1",
    accountId: "cd",
    date: "Feb 15, 2026",
    merchant: "Quarterly Interest Accrual Credit (4.10% APY)",
    category: "Interest",
    method: "Interest",
    amount: 539.18,
    status: "Posted",
    reference: "CD-INT-2026Q1",
    memo: "Compounded to CD principal",
  },
  {
    id: "tx-cd2",
    accountId: "cd",
    date: "Nov 15, 2025",
    merchant: "Quarterly Interest Accrual Credit (4.10% APY)",
    category: "Interest",
    method: "Interest",
    amount: 529.24,
    status: "Posted",
    reference: "CD-INT-2025Q4",
    memo: "Compounded to CD principal",
  },
  {
    id: "tx-cd3",
    accountId: "cd",
    date: "Aug 15, 2025",
    merchant: "Opening Funding Transfer from High-Yield Savings •••• 7104",
    category: "Opening Deposit",
    method: "Transfer",
    amount: 50000.0,
    status: "Posted",
    reference: "CD-OPEN-5509",
    memo: "12-Month Term Locked at 4.10% APY",
  },

  // Home Mortgage
  {
    id: "tx-m1",
    accountId: "mortgage",
    date: "Feb 20, 2026",
    merchant: "Monthly Mortgage Payment (Principal + Interest + Escrow)",
    category: "Mortgage Payment",
    method: "ACH",
    amount: 3250.0,
    status: "Posted",
    reference: "MTG-2026-02",
    memo: "Principal $860.02 · Interest $2,389.98 + Escrow Reserve",
  },
  {
    id: "tx-m2",
    accountId: "mortgage",
    date: "Jan 20, 2026",
    merchant: "Monthly Mortgage Payment (Principal + Interest + Escrow)",
    category: "Mortgage Payment",
    method: "ACH",
    amount: 3250.0,
    status: "Posted",
    reference: "MTG-2026-01",
    memo: "Principal $855.65 · Interest $2,394.35 + Escrow Reserve",
  },
  {
    id: "tx-m3",
    accountId: "mortgage",
    date: "Dec 20, 2025",
    merchant: "Monthly Mortgage Payment (Principal + Interest + Escrow)",
    category: "Mortgage Payment",
    method: "ACH",
    amount: 3250.0,
    status: "Posted",
    reference: "MTG-2025-12",
    memo: "Principal $851.31 · Interest $2,398.69 + Escrow Reserve",
  },
  {
    id: "tx-m4",
    accountId: "mortgage",
    date: "Dec 05, 2025",
    merchant: "Escrow Disbursement — Orange County Property Tax",
    category: "Escrow Tax",
    method: "ACH",
    amount: -3840.0,
    status: "Posted",
    reference: "ESC-OC-2025H2",
    memo: "Installment #1 Paid from Escrow",
  },

  // BancEdge Business Credit Card
  {
    id: "tx-cc1",
    accountId: "business-card",
    date: "Feb 26, 2026",
    merchant: "Amazon Web Services — Cloud Hosting",
    category: "Software & SaaS",
    method: "Credit Card",
    amount: -1842.5,
    status: "Pending",
    reference: "BE-90211",
    cardholder: "David Chen (•••• 4108)",
    memo: "2% Cash Back Eligible",
  },
  {
    id: "tx-cc2",
    accountId: "business-card",
    date: "Feb 25, 2026",
    merchant: "Delta Air Lines — LAX to SFO Client Summit",
    category: "Business Travel",
    method: "Credit Card",
    amount: -1294.0,
    status: "Posted",
    reference: "BE-88412",
    cardholder: "Marina Solano (•••• 3091)",
    memo: "3x Travel Partner Points",
  },
  {
    id: "tx-cc3",
    accountId: "business-card",
    date: "Feb 23, 2026",
    merchant: "Chevron Commercial Fleet — Orange County",
    category: "Fleet & Fuel",
    method: "Credit Card",
    amount: -2418.75,
    status: "Posted",
    reference: "BE-87301",
    cardholder: "Logistics Fleet (•••• 7732)",
    memo: "Refrigerated delivery vans",
  },
  {
    id: "tx-cc4",
    accountId: "business-card",
    date: "Feb 21, 2026",
    merchant: "Uline Packaging & Warehouse Supplies",
    category: "Supplies",
    method: "Credit Card",
    amount: -3925.0,
    status: "Posted",
    reference: "BE-86119",
    cardholder: "Rachel Kim (•••• 5540)",
    memo: "Thermal shipping liners",
  },
  {
    id: "tx-cc5",
    accountId: "business-card",
    date: "Feb 16, 2026",
    merchant: "Meta & Google Digital Ad Spend",
    category: "Marketing",
    method: "Credit Card",
    amount: -2000.0,
    status: "Posted",
    reference: "BE-84002",
    cardholder: "Marina Solano (•••• 3091)",
  },
  {
    id: "tx-cc6",
    accountId: "business-card",
    date: "Feb 10, 2026",
    merchant: "AutoPay Payment from Business Checking •••• 9340",
    category: "Card Payment",
    method: "Payment",
    amount: 14210.6,
    status: "Posted",
    reference: "BE-PAY-0210",
    memo: "Full statement balance paid",
  },

  // Commercial Real Estate Term Loan
  {
    id: "tx-cre1",
    accountId: "commercial-loan",
    date: "Feb 01, 2026",
    merchant: "Monthly CRE Loan Payment (SBA 504 Principal & Interest)",
    category: "Loan Payment",
    method: "ACH",
    amount: 7940.0,
    status: "Posted",
    reference: "CRE-2026-02",
    memo: "Principal $3,603.65 · Interest $4,336.35",
  },
  {
    id: "tx-cre2",
    accountId: "commercial-loan",
    date: "Jan 01, 2026",
    merchant: "Monthly CRE Loan Payment (SBA 504 Principal & Interest)",
    category: "Loan Payment",
    method: "ACH",
    amount: 7940.0,
    status: "Posted",
    reference: "CRE-2026-01",
    memo: "Principal $3,583.79 · Interest $4,356.21",
  },
  {
    id: "tx-cre3",
    accountId: "commercial-loan",
    date: "Dec 01, 2025",
    merchant: "Monthly CRE Loan Payment (SBA 504 Principal & Interest)",
    category: "Loan Payment",
    method: "ACH",
    amount: 7940.0,
    status: "Posted",
    reference: "CRE-2025-12",
    memo: "Principal $3,564.04 · Interest $4,375.96",
  },
];

export const INITIAL_EMPLOYEE_CARDS: EmployeeCard[] = [
  {
    id: "ec-1",
    holder: "Marina Solano",
    role: "Managing Owner (Primary)",
    last4: "3091",
    monthlyLimit: 30000,
    monthSpend: 3294.0,
    frozen: false,
  },
  {
    id: "ec-2",
    holder: "David Chen",
    role: "Controller · Cloud & Tech",
    last4: "4108",
    monthlyLimit: 15000,
    monthSpend: 1842.5,
    frozen: false,
  },
  {
    id: "ec-3",
    holder: "Rachel Kim",
    role: "Accounts Payable · Supplies",
    last4: "5540",
    monthlyLimit: 20000,
    monthSpend: 3925.0,
    frozen: false,
  },
  {
    id: "ec-4",
    holder: "Logistics Fleet Card",
    role: "Delivery Vans · Fuel Only",
    last4: "7732",
    monthlyLimit: 10000,
    monthSpend: 2418.75,
    frozen: false,
  },
];

export const MORTGAGE_ESCROW_ITEMS = [
  { label: "Current Escrow Reserve Balance", value: "$6,420.15", note: "Sufficient for upcoming tax installment" },
  { label: "Orange County Property Tax (Semi-Annual)", value: "$3,840.00", note: "Next disbursement Apr 10, 2026" },
  { label: "California Homeowners Hazard Insurance", value: "$2,180.00 / yr", note: "Policy renewed Oct 2025" },
];

export const INITIAL_SAVINGS_GOALS: SavingsGoal[] = [
  {
    id: "g-1",
    name: "6-Month Emergency Reserve",
    target: 35000,
    saved: 31200,
    targetDate: "Jun 2026",
    monthlyAuto: 750,
  },
  {
    id: "g-2",
    name: "Coastal Home Renovation",
    target: 45000,
    saved: 24650,
    targetDate: "Dec 2026",
    monthlyAuto: 500,
  },
  {
    id: "g-3",
    name: "Annual Travel & Sabbatical",
    target: 12000,
    saved: 9000,
    targetDate: "Aug 2026",
    monthlyAuto: 250,
  },
];

export const INITIAL_POSITIVE_PAY: PositivePayException[] = [
  {
    id: "pp-1",
    checkNumber: "4199",
    payee: "Pacific Freight Systems Inc.",
    amount: 4820.0,
    presentedDate: "Today · 8:14 AM PT",
    reason: "Check amount differs from issued register ($4,280.00 issued)",
    decision: "pending",
  },
  {
    id: "pp-2",
    checkNumber: "4204",
    payee: "Unknown Payee — Paper Presentment",
    amount: 1950.0,
    presentedDate: "Today · 7:42 AM PT",
    reason: "Check number not found in issued check file",
    decision: "pending",
  },
];

export const INITIAL_BUSINESS_APPROVALS: PendingBusinessApproval[] = [
  {
    id: "ap-1",
    type: "Wire",
    title: "Domestic Wire — Central Valley Growers Co-op",
    initiatedBy: "David Chen (Controller)",
    amount: 28400.0,
    dueDate: "Cutoff Today 2:00 PM PT",
    status: "pending",
  },
  {
    id: "ap-2",
    type: "ACH Batch",
    title: "Vendor ACH Batch (11 California Suppliers)",
    initiatedBy: "Rachel Kim (AP Lead)",
    amount: 16890.5,
    dueDate: "Scheduled Feb 28, 2026",
    status: "pending",
  },
];

export const TEAM_SIGNERS = [
  { name: "Marina Solano", role: "Managing Owner", access: "Full Admin & Dual Approver", wireLimit: "$250,000", active: true },
  { name: "David Chen", role: "Controller", access: "Initiate Wire / ACH · Positive Pay", wireLimit: "$50,000 (Dual)", active: true },
  { name: "Rachel Kim", role: "Accounts Payable", access: "Draft ACH & View Statements", wireLimit: "View Only", active: true },
];

export const PERSONAL_CASHFLOW: CashFlowMonth[] = [
  { month: "Sep", inflow: 11800, outflow: 8420 },
  { month: "Oct", inflow: 12400, outflow: 9150 },
  { month: "Nov", inflow: 12800, outflow: 9890 },
  { month: "Dec", inflow: 16200, outflow: 11400 },
  { month: "Jan", inflow: 12800, outflow: 8210 },
  { month: "Feb", inflow: 14050, outflow: 8690 },
];

export const BUSINESS_CASHFLOW: CashFlowMonth[] = [
  { month: "Sep", inflow: 164000, outflow: 128000 },
  { month: "Oct", inflow: 182500, outflow: 139200 },
  { month: "Nov", inflow: 215000, outflow: 158400 },
  { month: "Dec", inflow: 248000, outflow: 171900 },
  { month: "Jan", inflow: 191200, outflow: 146800 },
  { month: "Feb", inflow: 218400, outflow: 154600 },
];

export const STATEMENTS_LIST = [
  { period: "February 2026 (Current Cycle)", status: "In Progress", date: "Closes Feb 28, 2026" },
  { period: "January 2026 Statement", status: "PDF Ready", date: "Jan 31, 2026" },
  { period: "December 2025 Statement", status: "PDF Ready", date: "Dec 31, 2025" },
  { period: "2025 Year-End Tax Summary (1099-INT)", status: "PDF Ready", date: "Jan 15, 2026" },
];

export const RELATIONSHIP_BANKERS = {
  business: {
    name: "Elena Morales",
    title: "VP, Commercial Relationship Manager",
    office: "Santa Ana · Orange County Commercial Center",
    phone: "(949) 555-0194",
    email: "e.morales@example.bancofcal.demo",
    initials: "EM",
  },
  credit: {
    name: "Marcus Holloway",
    title: "SVP, Middle Market Credit & Lending",
    office: "Los Angeles · Downtown Financial District",
    phone: "(213) 555-0178",
    email: "m.holloway@example.bancofcal.demo",
    initials: "MH",
  },
  cre: {
    name: "Victoria Chang",
    title: "Managing Director, Commercial Real Estate",
    office: "Irvine Spectrum · CRE & SBA 504 Division",
    phone: "(949) 555-0162",
    email: "v.chang@example.bancofcal.demo",
    initials: "VC",
  },
};

export function formatCurrency(amount: number, showSign = false): string {
  const abs = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (amount < 0) return `-$${abs}`;
  if (showSign && amount > 0) return `+$${abs}`;
  return `$${abs}`;
}
