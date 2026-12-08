import { useEffect, useMemo, useState } from "react";
import { DemoBanner } from "../components/auth/AuthChrome";
import {
  AlertTriangleIcon,
  AwardIcon,
  BellRingIcon,
  FileTextIcon,
  GridIcon,
  LandmarkIcon,
  LogOutIcon,
  SlidersIcon,
  SnowflakeIcon,
  TransferIcon,
  TrendingUpIcon,
  UsersIcon,
} from "../components/dashboard/DashboardIcons";
import { CloseIcon, EqualHousingMark, SearchIcon, ShieldIcon } from "../components/icons";
import {
  AdminToast,
  AreaChart,
  Badge,
  SectionHeader,
  StatCard,
  Toggle,
  VolumeBars,
} from "../components/admin/AdminWidgets";
import {
  formatCurrency,
  type AccountRecord,
  type EmployeeCard,
  type PendingBusinessApproval,
  type PositivePayException,
  type TransactionItem,
} from "../data/dashboardData";
import {
  ADMIN_CUSTOMERS,
  SEED_AUDIT,
  SYSTEM_STATUS,
  type AdminCustomer,
  type AdminStaff,
  type AuditEntry,
} from "../data/adminData";
import {
  MIN_PASSWORD_LENGTH,
  findCustomerRecord,
  hasHiddenWhitespace,
  localIsoDate,
  normalizePassword,
  parseLedgerTimestamp,
} from "../lib/activeCustomer";
import {
  describeRemoval,
  planCustomerRemoval,
  removeCustomer,
  type CustomerRemovalPlan,
} from "../lib/customerRemoval";
import {
  bootstrapAdminPassword,
  endAdminSession,
  needsAdminBootstrap,
  readStaffDirectory,
  writeStaffDirectory,
  setStaffPassword,
  startAdminSession,
  verifyAdminCredentials,
} from "../lib/adminAuth";
import {
  DEFAULT_TRANSFER_RESTRICTION_MESSAGE,
  applyTransferRestriction,
  readCustomerDirectory,
} from "../lib/accessRestrictions";
import { adminHref, navigate, type AdminSection } from "../lib/router";
import {
  clearDatabaseState,
  getCachedStateValue,
  hasHydrationAttempted,
  hydrateFromDatabase,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../lib/dbSync";
import {
  loadSecureMessages,
  SECURE_MESSAGES_KEY,
  type SecureMessage,
} from "../components/dashboard/MessagesDrawer";
import {
  addLinkedExternalAccount,
  EXTERNAL_ACCOUNTS_KEY,
  getLinkedExternalAccounts,
  removeLinkedExternalAccount,
  revokeLinkedExternalAccount,
  verifyLinkedExternalAccount,
  type LinkedExternalAccount,
} from "../lib/externalAccounts";

type AccountTemplate = {
  key: string;
  name: string;
  group: AccountRecord["group"];
  kind: AccountRecord["kind"];
  defaultBalance: number;
};

const ACCOUNT_TEMPLATES: AccountTemplate[] = [
  { key: "personal-checking", name: "Personal Checking", group: "personal", kind: "deposit", defaultBalance: 0 },
  { key: "personal-savings", name: "High-Yield Savings", group: "personal", kind: "deposit", defaultBalance: 0 },
  { key: "personal-cd", name: "12-Month CD", group: "personal", kind: "deposit", defaultBalance: 0 },
  { key: "personal-mortgage", name: "Home Mortgage", group: "personal", kind: "loan", defaultBalance: 0 },
  { key: "business-checking", name: "Business Checking", group: "business", kind: "deposit", defaultBalance: 0 },
  { key: "business-mm", name: "Business Money Market", group: "business", kind: "deposit", defaultBalance: 0 },
  { key: "business-card", name: "BancEdge® Corporate Card", group: "business", kind: "credit", defaultBalance: 0 },
  { key: "business-loc", name: "Business Line of Credit", group: "business", kind: "credit", defaultBalance: 0 },
  { key: "commercial-loan", name: "Commercial Term Loan", group: "business", kind: "loan", defaultBalance: 0 },
];

const DEFAULT_TEMPLATES_BY_SEGMENT: Record<AdminCustomer["segment"], string[]> = {
  Personal: ["personal-checking", "personal-savings"],
  Business: ["business-checking", "business-mm", "business-card"],
  Private: ["personal-checking", "personal-savings", "personal-cd", "business-checking"],
};

const LIMITED_ADMIN_PERMISSIONS: { id: AdminSection; label: string }[] = [
  { id: "customers", label: "Customers & KYC" },
  { id: "accounts", label: "Accounts & Ledger" },
  { id: "approvals", label: "Approvals & Positive Pay" },
  { id: "cards", label: "Card Programs" },
  { id: "rates", label: "Rates & Fees" },
  { id: "staff", label: "Staff & Admins" },
  { id: "audit", label: "Audit Log" },
];

const DEFAULT_PERMS_BY_ROLE: Record<Exclude<AdminStaff["role"], "System Admin">, AdminSection[]> = {
  "Operations Manager": ["customers", "accounts", "approvals", "cards", "audit"],
  "Compliance Officer": ["customers", "approvals", "audit"],
  "Branch Manager": ["customers", "accounts", "cards"],
  "Support Specialist": ["customers", "cards"],
};

const NAV_ITEMS: { id: AdminSection; label: string; icon: typeof GridIcon }[] = [
  { id: "overview", label: "Overview", icon: GridIcon },
  { id: "customers", label: "Customers", icon: UsersIcon },
  { id: "accounts", label: "Accounts", icon: LandmarkIcon },
  { id: "external-accounts", label: "External Links", icon: TransferIcon },
  { id: "approvals", label: "Approvals", icon: AlertTriangleIcon },
  { id: "cards", label: "Cards", icon: AwardIcon },
  { id: "rates", label: "Rates & Fees", icon: SlidersIcon },
  { id: "staff", label: "Staff", icon: ShieldIcon },
  { id: "audit", label: "Audit Log", icon: FileTextIcon },
];

const SECTION_META: Record<AdminSection, { title: string; sub: string }> = {
  overview: {
    title: "Operations Overview",
    sub: `Bank-wide snapshot · ${new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    })}`,
  },
  customers: { title: "Customer Management", sub: "Search, review, and manage customer relationships" },
  accounts: { title: "Account Administration", sub: "All deposit, credit, and loan accounts on the core" },
  "external-accounts": { title: "Linked External Accounts", sub: "Super Admin control · inspect routing/account details, approve or revoke external ACH links" },
  approvals: { title: "Approvals Queue", sub: "Dual-control wires, ACH batches, and Positive Pay exceptions" },
  cards: { title: "Card Programs", sub: "BancEdge® commercial cards and employee card controls" },
  rates: { title: "Rates & Fees", sub: "Published deposit rates, loan pricing, and platform features" },
  staff: { title: "Staff Administration", sub: "Manage roles, assignments, access, and availability" },
  audit: { title: "Audit Log", sub: "Administrative and system events for compliance review" },
};

function initials(name: string) {
  return name
    .replace(/[^a-zA-Z ]/g, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const SHARED_ACCOUNTS_KEY = "boc-accounts-v2";
const SHARED_TRANSACTIONS_KEY = "boc-transactions-v2";

function readSharedState<T>(key: string, fallback: T): T {
  const parsed = getCachedStateValue<T>(key, fallback);
  return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
}

function writeSharedState<T>(key: string, value: T) {
  try {
    if (
      hasHydrationAttempted() ||
      (Array.isArray(value) ? value.length > 0 : Boolean(value)) ||
      window.localStorage.getItem(key) !== null
    ) {
      setCachedStateValue(key, value);
    }
  } catch {
    setCachedStateValue(key, value);
  }
  syncKeyToDatabase(key, value);
}

function readDemoState<T>(key: string, fallback: T): T {
  return getCachedStateValue<T>(`banc-admin:${key}`, fallback);
}

function writeDemoState<T>(key: string, value: T) {
  const storageKey = `banc-admin:${key}`;
  try {
    if (
      hasHydrationAttempted() ||
      (Array.isArray(value) ? value.length > 0 : true) ||
      window.localStorage.getItem(storageKey) !== null
    ) {
      setCachedStateValue(storageKey, value);
    }
  } catch {
    setCachedStateValue(storageKey, value);
  }
  syncKeyToDatabase(storageKey, value);
}

export function AdminConsole({ section }: { section: AdminSection }) {
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<AdminCustomer[]>(() => readDemoState("customers-v2", []));
  const [approvals, setApprovals] = useState<PendingBusinessApproval[]>(() => readDemoState("approvals-v2", []));
  const [exceptions, setExceptions] = useState<PositivePayException[]>(() => readDemoState("exceptions-v2", []));
  const [cards, setCards] = useState<EmployeeCard[]>(() => readDemoState("cards-v2", []));
  const [audit, setAudit] = useState<AuditEntry[]>(() => readDemoState("audit-v2", SEED_AUDIT));
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [staff, setStaff] = useState(() => readStaffDirectory());
  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomer | null>(null);
  const [restrictionTarget, setRestrictionTarget] = useState<AdminCustomer | null>(null);
  const [restrictionReason, setRestrictionReason] = useState("");
  const [restrictionError, setRestrictionError] = useState("");
  const [customerPassword, setCustomerPassword] = useState("");
  const [confirmCustomerPassword, setConfirmCustomerPassword] = useState("");
  const [customerPasswordError, setCustomerPasswordError] = useState("");
  const [segmentFilter, setSegmentFilter] = useState<"All" | "Personal" | "Business" | "Private">("All");
  const [accountKindFilter, setAccountKindFilter] = useState<"all" | "deposit" | "credit" | "loan">("all");
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<"all" | AuditEntry["severity"]>("all");
  const [ledgerAccountFilter, setLedgerAccountFilter] = useState<string>("all");

  const [rates, setRates] = useState(() => readDemoState("draft-rates", { savings: 3.85, cd: 4.1, moneyMarket: 4.15, loc: 7.25, card: 18.49 }));
  const [publishedRates, setPublishedRates] = useState(() => readDemoState("rates", { savings: 3.85, cd: 4.1, moneyMarket: 4.15, loc: 7.25, card: 18.49 }));
  const [features, setFeatures] = useState(() => readDemoState("features", { zelle: true, positivePay: true, autoSweep: true, dualControl: true }));

  const [adminAccounts, setAdminAccounts] = useState<AccountRecord[]>(() => readSharedState(SHARED_ACCOUNTS_KEY, []));
  const [adminTransactions, setAdminTransactions] = useState<TransactionItem[]>(() => readSharedState(SHARED_TRANSACTIONS_KEY, []));
  const [externalLinks, setExternalLinks] = useState<LinkedExternalAccount[]>(() =>
    getLinkedExternalAccounts({ all: true }),
  );
  const [externalStatusFilter, setExternalStatusFilter] = useState<"all" | "Active" | "Revoked">("all");
  const [selectedExternalLink, setSelectedExternalLink] = useState<LinkedExternalAccount | null>(null);
  const [revokingExternalLink, setRevokingExternalLink] = useState<LinkedExternalAccount | null>(null);
  const [revokeReasonInput, setRevokeReasonInput] = useState("");
  const [showAddExternalLink, setShowAddExternalLink] = useState(false);
  const [newExternalLink, setNewExternalLink] = useState({
    customerId: "",
    bank: "",
    accountHolder: "",
    routingNumber: "",
    accountNumber: "",
    accountType: "Checking" as "Checking" | "Savings",
    nickname: "",
  });
  const [showCreateAccount, setShowCreateAccount] = useState(false);
  const [newAccount, setNewAccount] = useState({ name: "", kind: "deposit" as AccountRecord["kind"], balance: "", openedDate: localIsoDate(), owner: "" });
  const [adjustingAccount, setAdjustingAccount] = useState<AccountRecord | null>(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustDirection, setAdjustDirection] = useState<"credit" | "debit">("credit");
  const [adjustMemo, setAdjustMemo] = useState("");
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);
  const [adminMessages, setAdminMessages] = useState<SecureMessage[]>(() =>
    loadSecureMessages({ all: true }),
  );
  const [adminReplyDraft, setAdminReplyDraft] = useState("");
  const [adminThreadKey, setAdminThreadKey] = useState<string>("");
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCustomer | null>(null);
  const [deletePlan, setDeletePlan] = useState<CustomerRemovalPlan | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const [historyStart, setHistoryStart] = useState(() => {
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() - 1);
    return localIsoDate(d);
  });
  const [historyEnd, setHistoryEnd] = useState(() => localIsoDate());
  const [historyCadence, setHistoryCadence] = useState<"daily" | "weekly" | "monthly" | "yearly">("daily");
  const [historyPerPeriod, setHistoryPerPeriod] = useState(1);
  const [historyTargetCustomer, setHistoryTargetCustomer] = useState<string>("all");
  const [historyTargetAccount, setHistoryTargetAccount] = useState<string>("all");
  const [historyConfirmed, setHistoryConfirmed] = useState(false);
  const [historyWireAmount, setHistoryWireAmount] = useState("");
  const [historyWireDate, setHistoryWireDate] = useState("");
  const [historyTargetBalance, setHistoryTargetBalance] = useState("");
  const [historyReplaceExisting, setHistoryReplaceExisting] = useState(true);

  const [showCreateCustomer, setShowCreateCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: "",
    email: "",
    username: "",
    password: "",
    phone: "",
    city: "",
    segment: "Personal" as AdminCustomer["segment"],
    openedDate: localIsoDate(),
    historyCadence: "none" as "none" | "daily" | "weekly" | "monthly",
  });
  const [selectedNewAccountKeys, setSelectedNewAccountKeys] = useState<string[]>(DEFAULT_TEMPLATES_BY_SEGMENT.Personal);

  const [showIssueCard, setShowIssueCard] = useState(false);
  const [newCard, setNewCard] = useState({ holder: "", role: "", monthlyLimit: "5000", customerId: "" });
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editingCardLimit, setEditingCardLimit] = useState("");

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newStaff, setNewStaff] = useState<{
    name: string;
    email: string;
    username: string;
    password: string;
    role: Exclude<AdminStaff["role"], "System Admin">;
    branch: string;
    permissions: AdminSection[];
  }>({
    name: "",
    email: "",
    username: "",
    password: "",
    role: "Operations Manager",
    branch: "Los Angeles HQ",
    permissions: DEFAULT_PERMS_BY_ROLE["Operations Manager"],
  });
  const [activeAdminId, setActiveAdminId] = useState<string>(() => readDemoState("active-admin-id", "STF-01"));
  const [adminAuthed, setAdminAuthed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("banc-admin:authed") === "true";
    } catch {
      return false;
    }
  });
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [confirmLoginPass, setConfirmLoginPass] = useState("");
  // No administrator password exists yet on this install → offer "set up access" instead of a
  // password prompt, so a fresh deployment is not protected by a guessable default.
  const [bootstrapMode, setBootstrapMode] = useState<boolean>(() => needsAdminBootstrap());
  const [loginError, setLoginError] = useState<string | null>(null);

  const activeAdmin = staff.find((s) => s.id === activeAdminId) ?? staff[0];
  const isSuperAdmin = activeAdmin?.role === "System Admin";
  const canAccess = (sec: AdminSection): boolean => {
    if (sec === "external-accounts") return isSuperAdmin;
    if (sec === "overview" || isSuperAdmin) return true;
    const perms =
      activeAdmin?.permissions ??
      (activeAdmin?.role && activeAdmin.role !== "System Admin"
        ? DEFAULT_PERMS_BY_ROLE[activeAdmin.role]
        : []);
    return perms.includes(sec);
  };

  useEffect(() => {
    setCustomerPassword("");
    setConfirmCustomerPassword("");
    setCustomerPasswordError("");
  }, [selectedCustomer?.id]);

  // Nav links are filtered by permission, but a typed URL (#/admin/staff) reached the section
  // anyway. Bounce it back to the overview and say why.
  useEffect(() => {
    if (!adminAuthed || !activeAdmin) return;
    if (canAccess(section)) return;
    notify(`${activeAdmin.role} does not have access to that section — showing Overview.`);
    navigate(adminHref("overview"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, adminAuthed, activeAdmin, activeAdminId, staff]);

  const pendingCount =
    approvals.filter((a) => a.status === "pending").length +
    exceptions.filter((e) => e.decision === "pending").length;

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const notify = (text: string) => setToast({ id: Date.now(), text });

  const pushAudit = (action: string, detail: string, severity: AuditEntry["severity"] = "info") =>
    setAudit((prev) => [
      {
        id: `AUD-${9100 + prev.length}`,
        time: "Just now",
        actor: activeAdmin?.name ?? "System Administrator",
        action,
        detail,
        severity,
      },
      ...prev,
    ]);

  /* ------------------------------ actions ------------------------------ */

  const decideApproval = (id: string, decision: "approved" | "rejected") => {
    const item = approvals.find((a) => a.id === id);
    if (!item || item.status !== "pending") return;
    // Dual control: whoever initiated the payment must not be the one who releases it.
    const actor = activeAdmin?.name?.trim().toLowerCase();
    if (decision === "approved" && actor && item.initiatedBy.trim().toLowerCase().startsWith(actor)) {
      notify("Dual control: a payment cannot be approved by the administrator who initiated it.");
      return;
    }
    setApprovals((prev) => prev.map((a) => (a.id === id ? { ...a, status: decision } : a)));
    pushAudit(
      decision === "approved" ? "Payment approved" : "Payment rejected",
      `${item.type} · ${item.title} · ${formatCurrency(item.amount)} initiated by ${item.initiatedBy}.`,
      decision === "approved" ? "info" : "warning",
    );
    notify(
      decision === "approved"
        ? `Approved · ${item.type} of ${formatCurrency(item.amount)} released for processing.`
        : `Rejected · ${item.type} returned to ${item.initiatedBy.split(" (")[0]}.`,
    );
  };

  const decideException = (id: string, decision: "approved" | "returned") => {
    const item = exceptions.find((e) => e.id === id);
    if (!item || item.decision !== "pending") return;
    setExceptions((prev) => prev.map((e) => (e.id === id ? { ...e, decision } : e)));
    pushAudit(
      decision === "approved" ? "Positive Pay check paid" : "Positive Pay check returned",
      `Check #${item.checkNumber} · ${item.payee} · ${formatCurrency(item.amount)}. ${item.reason}`,
      decision === "approved" ? "warning" : "critical",
    );
    notify(
      decision === "approved"
        ? `Check #${item.checkNumber} authorized for payment.`
        : `Check #${item.checkNumber} marked return — funds protected.`,
    );
  };

  const changeCustomerPassword = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!adminAuthed || !isSuperAdmin || !selectedCustomer) return;
    const nextPassword = normalizePassword(customerPassword);
    if (nextPassword.length < MIN_PASSWORD_LENGTH) {
      setCustomerPasswordError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (hasHiddenWhitespace(customerPassword)) {
      setCustomerPasswordError("Password cannot start or end with a space.");
      return;
    }
    if (nextPassword !== normalizePassword(confirmCustomerPassword)) {
      setCustomerPasswordError("Passwords do not match.");
      return;
    }
    const customer = customers.find((c) => c.id === selectedCustomer.id);
    if (!customer) {
      setCustomerPasswordError("Customer not found. Close and reopen the customer details.");
      return;
    }
    // If another record also claims this email/username, signing in by email resolves to
    // that record — warn so the customer is told to use their User ID.
    const lookupKey = customer.email?.trim() || customer.username?.trim() || customer.id;
    const { ambiguous } = findCustomerRecord(customers, lookupKey, { preferUsable: false });
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customer.id
          ? { ...c, password: nextPassword, email: c.email?.trim(), username: c.username?.trim() }
          : c,
      ),
    );
    setCustomerPassword("");
    setConfirmCustomerPassword("");
    setCustomerPasswordError("");
    pushAudit("Customer password changed", `${customer.name} (${customer.id}) password changed by an administrator.`, "warning");
    notify(
      ambiguous
        ? `Password updated for ${customer.name}. Another profile shares this email/username, so the customer should sign in with User ID ${customer.id}.`
        : `Password updated for ${customer.name}.`,
    );
  };

  const toggleCustomerStatus = (id: string) => {
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    const next = c.status === "Active" ? "Restricted" : "Active";
    setCustomers((prev) => prev.map((x) => (x.id === id ? { ...x, status: next } : x)));
    if (selectedCustomer?.id === id) setSelectedCustomer({ ...c, status: next });
    pushAudit(
      next === "Restricted" ? "Customer restricted" : "Customer restored",
      `${c.name} (${c.id}) account access set to ${next.toLowerCase()} from the admin console.`,
      next === "Restricted" ? "warning" : "info",
    );
    notify(
      next === "Restricted"
        ? `${c.name} can no longer sign in. Their stored balances stay intact.`
        : `${c.name} can sign in again.`,
    );
  };

  /**
   * Transfer holds leave the account usable, so the administrator has to write the reason
   * the customer will read. Restoring clears it.
   */
  const openTransferRestriction = (customer: AdminCustomer) => {
    setRestrictionTarget(customer);
    setRestrictionReason(customer.transferRestrictionReason ?? DEFAULT_TRANSFER_RESTRICTION_MESSAGE);
    setRestrictionError("");
  };

  const saveTransferRestriction = (restricted: boolean) => {
    if (!restrictionTarget) return;
    const customer = restrictionTarget;
    if (restricted && !restrictionReason.trim()) {
      setRestrictionError("Enter the message the customer should see when they try to transfer.");
      return;
    }
    const admin = activeAdmin?.name ?? "Super Admin";
    const result = applyTransferRestriction(customer.id, restricted, restrictionReason, admin);
    if (!result.ok) {
      setRestrictionError(result.error ?? "Could not update transfer access.");
      return;
    }

    // The console keeps its own copy of the directory, so mirror the write back into state
    // or the next render would overwrite the hold we just stored.
    const refreshed = readCustomerDirectory() as AdminCustomer[];
    setCustomers((prev) =>
      refreshed.length > 0
        ? refreshed
        : prev.map((c) =>
            c.id === customer.id
              ? {
                  ...c,
                  transferStatus: restricted ? "Restricted" : "Active",
                  transferRestrictionReason: restricted ? restrictionReason.trim() : undefined,
                  transferRestrictedAt: restricted ? new Date().toISOString().slice(0, 10) : undefined,
                  transferRestrictedBy: restricted ? admin : undefined,
                }
              : c,
          ),
    );
    const nextSelected = refreshed.find((c) => c.id === customer.id);
    if (nextSelected) setSelectedCustomer(nextSelected);

    pushAudit(
      restricted ? "Transfer access restricted" : "Transfer access restored",
      restricted
        ? `${customer.name} (${customer.id}) outgoing transfers paused by ${admin}. Customer message: "${restrictionReason.trim()}"`
        : `${customer.name} (${customer.id}) outgoing transfers resumed by ${admin}.`,
      restricted ? "warning" : "info",
    );
    notify(
      restricted
        ? `Transfers paused for ${customer.name}. They will see your message on their next transfer.`
        : `Transfers resumed for ${customer.name}.`,
    );
    setRestrictionTarget(null);
    setRestrictionReason("");
    setRestrictionError("");
  };

  const openCustomerDeletion = (customer: AdminCustomer) => {
    setDeleteTarget(customer);
    setDeletePlan(planCustomerRemoval(customer));
    setDeleteConfirmText("");
    setDeleteError("");
  };

  const confirmCustomerDeletion = () => {
    if (!deleteTarget) return;
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setDeleteError('Type DELETE to confirm. This cannot be undone.');
      return;
    }
    const plan = removeCustomer(deleteTarget);
    setCustomers(readDemoState("customers-v2", []));
    setAdminAccounts(readSharedState(SHARED_ACCOUNTS_KEY, []));
    setAdminTransactions(readSharedState(SHARED_TRANSACTIONS_KEY, []));
    setCards(readDemoState("cards-v2", []));
    setExternalLinks(getLinkedExternalAccounts({ all: true }));
    setSelectedCustomer(null);
    setDeleteTarget(null);
    setDeletePlan(null);
    setDeleteConfirmText("");
    pushAudit(
      "Customer deleted",
      `${plan.name} (${plan.customerId}) and everything attached removed by ${activeAdmin?.name ?? "Super Admin"}: ${describeRemoval(plan)}.`,
      "critical",
    );
    notify(`${plan.name} deleted — ${describeRemoval(plan)} removed.`);
  };

  const approveExternalAccountAdmin = (ext: LinkedExternalAccount) => {
    if (!isSuperAdmin) return;
    const updated = verifyLinkedExternalAccount(ext.id, activeAdmin?.name ?? "Super Admin");
    setExternalLinks(updated);
    if (selectedExternalLink?.id === ext.id) {
      const refreshed = updated.find((x) => x.id === ext.id) ?? null;
      setSelectedExternalLink(refreshed);
    }
    pushAudit(
      "External linked account approved",
      `${ext.bank} (${ext.accountType} •••• ${ext.last4} · ABA ${ext.routingNumber}) for ${ext.customerName || ext.accountHolder} manually approved & activated by ${activeAdmin?.name ?? "Super Admin"}.`,
      "info",
    );
    notify(`${ext.bank} •••• ${ext.last4} approved and active for transfers.`);
  };

  const confirmRevokeExternalAccountAdmin = () => {
    if (!isSuperAdmin || !revokingExternalLink) return;
    const target = revokingExternalLink;
    const reason = revokeReasonInput.trim() || "Manually revoked by Super Admin";
    const updated = revokeLinkedExternalAccount(target.id, {
      reviewedBy: activeAdmin?.name ?? "Super Admin",
      reason,
    });
    setExternalLinks(updated);
    if (selectedExternalLink?.id === target.id) {
      const refreshed = updated.find((x) => x.id === target.id) ?? null;
      setSelectedExternalLink(refreshed);
    }
    pushAudit(
      "External linked account revoked",
      `${target.bank} (${target.accountType} •••• ${target.last4} · ABA ${target.routingNumber}) for ${target.customerName || target.accountHolder} revoked by ${activeAdmin?.name ?? "Super Admin"} · Reason: ${reason}.`,
      "warning",
    );
    notify(`${target.bank} •••• ${target.last4} revoked — ACH transfers disabled.`);
    setRevokingExternalLink(null);
    setRevokeReasonInput("");
  };

  const deleteExternalAccountAdmin = (ext: LinkedExternalAccount) => {
    if (!isSuperAdmin) return;
    const updated = removeLinkedExternalAccount(ext.id, { all: true });
    setExternalLinks(updated);
    if (selectedExternalLink?.id === ext.id) setSelectedExternalLink(null);
    if (revokingExternalLink?.id === ext.id) setRevokingExternalLink(null);
    pushAudit(
      "External linked account removed",
      `${ext.bank} (${ext.accountType} •••• ${ext.last4} · ABA ${ext.routingNumber}) for ${ext.customerName || ext.accountHolder} permanently unlinked by ${activeAdmin?.name ?? "Super Admin"}.`,
      "warning",
    );
    notify(`${ext.bank} •••• ${ext.last4} permanently removed.`);
  };

  const createExternalAccountAdmin = () => {
    if (!isSuperAdmin) return;
    const matchedCustomer = customers.find((c) => c.id === newExternalLink.customerId);
    if (!matchedCustomer) {
      notify(
        customers.length === 0
          ? "Create a customer profile first — an external account must be linked to a customer."
          : "Choose the customer this external account belongs to.",
      );
      return;
    }
    const holder =
      newExternalLink.accountHolder.trim() || matchedCustomer?.name || "";
    const result = addLinkedExternalAccount({
      bank: newExternalLink.bank,
      accountHolder: holder,
      routingNumber: newExternalLink.routingNumber,
      accountNumber: newExternalLink.accountNumber,
      confirmAccountNumber: newExternalLink.accountNumber,
      accountType: newExternalLink.accountType,
      nickname: newExternalLink.nickname,
      customerId: matchedCustomer.id,
      customerName: matchedCustomer.name || holder,
      customerEmail: matchedCustomer.email,
      customerUsername: matchedCustomer.username,
    });
    if (!result.ok) {
      notify(result.error);
      return;
    }
    setExternalLinks(result.accounts);
    const created = result.accounts[0];
    pushAudit(
      "External linked account provisioned",
      `${created.bank} (${created.accountType} •••• ${created.last4} · ABA ${created.routingNumber}) linked & approved for ${created.customerName || created.accountHolder} by ${activeAdmin?.name ?? "Super Admin"}.`,
      "info",
    );
    notify(`Linked & approved ${created.bank} •••• ${created.last4} for ${created.customerName || created.accountHolder}.`);
    setNewExternalLink({
      customerId: "",
      bank: "",
      accountHolder: "",
      routingNumber: "",
      accountNumber: "",
      accountType: "Checking",
      nickname: "",
    });
    setShowAddExternalLink(false);
  };

  const toggleCardFrozen = (id: string) => {
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, frozen: !c.frozen } : c)));
    pushAudit(
      card.frozen ? "Employee card unfrozen" : "Employee card frozen",
      `${card.holder} · card ending ${card.last4} (${card.role}).`,
      card.frozen ? "info" : "warning",
    );
    notify(`Card ending ${card.last4} ${card.frozen ? "unfrozen and active" : "frozen"}.`);
  };

  const publishRates = () => {
    setPublishedRates({ ...rates });
    pushAudit(
      `Rate sheet published by ${activeAdmin?.name ?? "Super Admin"}`,
      `Savings ${rates.savings.toFixed(2)}% APY · CD ${rates.cd.toFixed(2)}% APY · Money Market ${rates.moneyMarket.toFixed(2)}% APY · LOC ${rates.loc.toFixed(2)}% APR · Card ${rates.card.toFixed(2)}% APR.`,
    );
    notify(
      `Published: Savings ${rates.savings.toFixed(2)}% APY · CD ${rates.cd.toFixed(2)}% APY · Money Market ${rates.moneyMarket.toFixed(2)}% APY. Customer dashboards and Open Account show these now.`,
    );
  };

  const ratesDirty = JSON.stringify(rates) !== JSON.stringify(publishedRates);

  const createCustomer = () => {
    if (!newCustomer.name.trim() || !newCustomer.email.trim()) {
      notify("Enter a customer name and email.");
      return;
    }
    const newCustomerEmail = newCustomer.email.trim().toLowerCase();
    if (customers.some((c) => c.email?.trim().toLowerCase() === newCustomerEmail)) {
      // One profile per email: a duplicate lets one record shadow the other's password
      // at sign-in, which looks like "the password I set did not work".
      notify("A customer profile already uses that email address. Use a unique email.");
      return;
    }
    const typedNewPassword = normalizePassword(newCustomer.password);
    if (typedNewPassword.length < MIN_PASSWORD_LENGTH) {
      notify(`Enter a login password of at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (hasHiddenWhitespace(newCustomer.password)) {
      notify("The login password cannot start or end with a space.");
      return;
    }
    const openedDate = newCustomer.openedDate;
    const opened = new Date(`${openedDate}T12:00:00Z`);
    const now = new Date();
    const tenYearsAgo = new Date(now);
    tenYearsAgo.setUTCFullYear(now.getUTCFullYear() - 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(openedDate) || Number.isNaN(+opened) || opened > now || opened < tenYearsAgo) {
      notify("Choose a valid opening date within the past 10 years.");
      return;
    }

    const usedIds = new Set(customers.map((c) => c.id));
    let nextIdNumber = 1000 + customers.length + 1;
    while (usedIds.has(`CUS-${nextIdNumber}`)) nextIdNumber += 1;
    const id = `CUS-${nextIdNumber}`;
    const chosenTemplates = ACCOUNT_TEMPLATES.filter((t) => selectedNewAccountKeys.includes(t.key));
    const provisionedAccounts: AccountRecord[] = chosenTemplates.map((tpl, idx) => ({
      // The customer id is part of the account id: account ids are global keys in the ledger and
      // the customer dashboard routes by id, so two customers sharing "admin-<ts>-0" would show
      // each other's activity.
      id: `admin-${id.toLowerCase()}-${idx}-${Date.now()}` as AccountRecord["id"],
      group: tpl.group,
      kind: tpl.kind,
      name: tpl.name,
      shortName: tpl.name,
      subtitle: `${newCustomer.name.trim()} · Banc of California`,
      mask: `•••• ${String(Math.floor(1000 + Math.random() * 9000))}`,
      fullAccountNumber: `4028${Math.floor(100000 + Math.random() * 900000)}`,
      routingNumber: "122238200",
      balance: 0,
      available: tpl.kind === "credit" ? 25000 : 0,
      creditLimit: tpl.kind === "credit" ? 25000 : undefined,
      status: "Active",
      entityName: newCustomer.name.trim(),
      customerId: id,
      ownerEmail: newCustomer.email.trim(),
      openedDate,
      monthlyFee: "$0.00 / mo",
    }));

    // Build transaction history starting EXACTLY on openedDate (no hardcoded opening balance)
    const initialTransactions: TransactionItem[] = [];

    if (newCustomer.historyCadence !== "none" && provisionedAccounts.length > 0) {
      const stepDays =
        newCustomer.historyCadence === "daily" ? 1 : newCustomer.historyCadence === "weekly" ? 7 : 30;
      const depositMerchants = [
        { merchant: "Direct Deposit · Payroll", category: "Payroll", method: "ACH" as const, memo: "ACH Direct Deposit" },
        { merchant: "Zelle Payment Received", category: "Transfers", method: "Zelle®" as const, memo: "Instant P2P Credit" },
        { merchant: "ACH Credit · Client Settlement", category: "Deposits", method: "ACH" as const, memo: "Electronic Settlement" },
        { merchant: "Merchant Refund · Credit", category: "Refunds", method: "Debit Card" as const, memo: "Card Merchant Refund" },
      ];
      const purchaseMerchants = [
        { merchant: "Grocery Market Purchase", category: "Groceries", method: "Debit Card" as const, memo: "POS Debit Card Purchase" },
        { merchant: "Coffee Shop Purchase", category: "Dining", method: "Debit Card" as const, memo: "POS Debit Card Purchase" },
        { merchant: "Fuel & Transit Station", category: "Fuel & Transit", method: "Debit Card" as const, memo: "POS Debit Card Purchase" },
        { merchant: "Municipal Utility Service", category: "Utilities", method: "ACH" as const, memo: "Recurring Utility Payment" },
        { merchant: "Online Retail Purchase", category: "Retail", method: "Debit Card" as const, memo: "Online Debit Purchase" },
        { merchant: "Neighborhood Market", category: "Groceries", method: "Debit Card" as const, memo: "POS Debit Card Purchase" },
        { merchant: "Wireless Telecom Autopay", category: "Telecom", method: "ACH" as const, memo: "Monthly Autopay" },
        { merchant: "General Merchandise Store", category: "Retail", method: "Debit Card" as const, memo: "POS Debit Card Purchase" },
      ];
      const perAccountCount: Record<string, number> = {};
      const cursor = new Date(opened);
      for (let eventIndex = 0; cursor <= now && initialTransactions.length < 5000; cursor.setUTCDate(cursor.getUTCDate() + stepDays), eventIndex++) {
        for (const account of provisionedAccounts) {
          if (initialTransactions.length >= 5000) break;
          const accIdx = perAccountCount[account.id] ?? 0;
          perAccountCount[account.id] = accIdx + 1;
          const purchase = Math.round((9.5 + ((accIdx * 31 + eventIndex * 17) % 165) + (accIdx % 4) * 0.25) * 100) / 100;
          // Start each account with a deposit on openedDate (accIdx === 0), then ~1 deposit (+) for every 2 debits (-)
          const isDeposit = accIdx % 3 === 0;
          const tpl = isDeposit
            ? depositMerchants[accIdx % depositMerchants.length]
            : purchaseMerchants[accIdx % purchaseMerchants.length];
          initialTransactions.push({
            id: `tx-cust-${Date.now()}-${eventIndex}-${accIdx}-${account.id}`,
            accountId: account.id,
            date: cursor.toISOString().slice(0, 10),
            merchant: tpl.merchant,
            category: tpl.category,
            method: tpl.method,
            amount: isDeposit ? Math.round(purchase * 6 * 100) / 100 : -purchase,
            status: "Posted",
            reference: `BOC-${Math.floor(100000 + Math.random() * 900000)}`,
            memo: tpl.memo,
          });
        }
      }
      initialTransactions.sort((a, b) => b.date.localeCompare(a.date));
    }

    // Calculate every account's balance directly from its transaction history
    const calculatedAccounts: AccountRecord[] = provisionedAccounts.map((acc) => {
      const txSum = Math.round(
        initialTransactions
          .filter((t) => t.accountId === acc.id)
          .reduce((sum, t) => sum + t.amount, 0) * 100,
      ) / 100;
      return {
        ...acc,
        balance: txSum,
        available: acc.kind === "credit" ? Math.max(0, (acc.creditLimit ?? 25000) - Math.max(0, txSum)) : txSum,
      };
    });

    const totalDepositBalance = calculatedAccounts
      .filter((a) => a.kind === "deposit")
      .reduce((sum, a) => sum + a.balance, 0);

    const sinceLabel = opened.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    const customer: AdminCustomer = {
      id,
      name: newCustomer.name.trim(),
      segment: newCustomer.segment,
      email: newCustomer.email.trim(),
      username: newCustomer.username.trim() || newCustomer.email.trim().split("@")[0],
      password: typedNewPassword,
      phone: newCustomer.phone.trim() || "Not provided",
      city: newCustomer.city.trim() || "Not provided",
      since: sinceLabel,
      accounts: provisionedAccounts.length,
      balance: totalDepositBalance,
      kyc: "Pending",
      status: "Active",
    };
    setCustomers((prev) => [customer, ...prev]);
    if (calculatedAccounts.length > 0) {
      setAdminAccounts((prev) => [...calculatedAccounts, ...prev]);
    }
    if (initialTransactions.length > 0) {
      initialTransactions.sort((a, b) => (a.date < b.date ? 1 : -1));
      setAdminTransactions((prev) => [...initialTransactions, ...prev]);
    }
    setNewCustomer({
      name: "",
      email: "",
      username: "",
      password: "",
      phone: "",
      city: "",
      segment: "Personal",
      openedDate: localIsoDate(),
      historyCadence: "none",
    });
    setSelectedNewAccountKeys(DEFAULT_TEMPLATES_BY_SEGMENT.Personal);
    setShowCreateCustomer(false);
    pushAudit(
      "Customer created",
      `${customer.name} (${customer.id}) opened ${openedDate} with ${provisionedAccounts.length} account(s) and ${initialTransactions.length} transaction(s) starting ${openedDate}.`,
    );
    notify(`${customer.name} created (opened ${openedDate}) with ${initialTransactions.length} transaction(s).`);
  };

  const toggleStaffStatus = (id: string) => {
    const member = staff.find((s) => s.id === id);
    if (!member) return;
    const nextStatus = member.status === "Offline" ? "Online" : "Offline";
    setStaff((prev) => prev.map((s) => (s.id === id ? { ...s, status: nextStatus, lastActive: nextStatus === "Online" ? "Now" : "Disabled" } : s)));
    pushAudit(nextStatus === "Offline" ? "Staff access disabled" : "Staff access enabled", `${member.name} (${member.role}) access set to ${nextStatus.toLowerCase()}.`, nextStatus === "Offline" ? "warning" : "info");
    notify(`${member.name} access ${nextStatus === "Offline" ? "disabled" : "enabled"}.`);
  };

  const createBackdatedAccount = () => {
    const balance = Number(newAccount.balance);
    const opened = new Date(`${newAccount.openedDate}T12:00:00Z`);
    const now = new Date();
    const tenYearsAgo = new Date(now);
    tenYearsAgo.setUTCFullYear(now.getUTCFullYear() - 10);
    if (
      !newAccount.name.trim() ||
      !Number.isFinite(balance) ||
      balance < 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(newAccount.openedDate) ||
      Number.isNaN(+opened) ||
      opened > now ||
      opened < tenYearsAgo
    ) {
      notify("Enter a valid name, balance, and opening date within the past 10 years.");
      return;
    }
    const ownerTrimmed = newAccount.owner.trim();
    const matchedCust = customers.find(
      (c) =>
        c.name.trim().toLowerCase() === ownerTrimmed.toLowerCase() ||
        c.email.trim().toLowerCase() === ownerTrimmed.toLowerCase() ||
        c.id.toLowerCase() === ownerTrimmed.toLowerCase(),
    );
    // Owner id in the account id keeps account keys unique across customers (see createCustomer).
    const id = `admin-${(matchedCust?.id ?? "unassigned").toLowerCase()}-${Date.now()}`;
    const account: AccountRecord = {
      id: id as AccountRecord["id"],
      group: newAccount.kind === "loan" ? "business" : "personal",
      kind: newAccount.kind,
      name: newAccount.name.trim(),
      shortName: newAccount.name.trim(),
      subtitle: `${matchedCust?.name ?? ownerTrimmed} · Banc of California`,
      mask: `•••• ${String(Math.floor(1000 + Math.random() * 9000))}`,
      fullAccountNumber: `4028${Math.floor(100000 + Math.random() * 900000)}`,
      routingNumber: "122238200",
      balance,
      available: balance,
      originalPrincipal: newAccount.kind === "loan" || newAccount.name.toLowerCase().includes("cd") ? balance : undefined,
      status: "Active",
      entityName: matchedCust?.name ?? ownerTrimmed,
      customerId: matchedCust?.id,
      ownerEmail: matchedCust?.email,
      openedDate: newAccount.openedDate,
      monthlyFee: "$0.00 / mo",
    };
    setAdminAccounts((prev) => [account, ...prev]);
    pushAudit("Account opened with backdate", `${account.name} (${account.mask}) opened ${newAccount.openedDate} for ${newAccount.owner} with ${formatCurrency(balance)}.`);
    setShowCreateAccount(false);
    setNewAccount({ name: "", kind: "deposit", balance: "", openedDate: localIsoDate(), owner: "" });
    notify("Backdated account created.");
  };

  const applyHistoryPreset = (years: number) => {
    const end = new Date();
    const start = new Date(end);
    if (years === 0) {
      start.setUTCDate(start.getUTCDate() - 30);
    } else {
      start.setUTCFullYear(start.getUTCFullYear() - years);
    }
    setHistoryStart(start.toISOString().slice(0, 10));
    setHistoryEnd(end.toISOString().slice(0, 10));
  };

  const generateBackdatedHistory = () => {
    if (!isSuperAdmin) {
      notify("Only Super Admin can inject multi-year ledger history.");
      return;
    }
    const start = new Date(`${historyStart}T12:00:00Z`);
    const end = new Date(`${historyEnd}T12:00:00Z`);
    const now = new Date();
    const rangeDays = Math.round((+end - +start) / (1000 * 60 * 60 * 24));
    // Compare by calendar day: "today" is a valid end date all day, but the date is parsed at
    // noon UTC, which is still in the future for the first 12 hours of the UTC day.
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (
      Number.isNaN(+start) ||
      Number.isNaN(+end) ||
      start > end ||
      Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) > todayUtc
    ) {
      notify("Choose a valid date range ending today or earlier.");
      return;
    }
    if (rangeDays > 1830) {
      notify("Maximum ledger injection range is 5 years (1,830 days).");
      return;
    }
    // This rewrites ledger entries for real customers. Make the blast radius explicit and
    // require a second click, since there is no undo in the console.
    if (!historyConfirmed) {
      const scope =
        historyTargetCustomer === "all"
          ? `EVERY customer's accounts (${adminAccounts.length} account${adminAccounts.length === 1 ? "" : "s"})`
          : (() => {
              const owner = customers.find((c) => c.id === historyTargetCustomer);
              return owner ? `${owner.name}'s accounts` : "the selected accounts";
            })();
      setHistoryConfirmed(true);
      notify(
        `Confirm: this will ${historyReplaceExisting ? "replace existing entries and " : "add "}generate transactions for ${scope} from ${historyStart} to ${historyEnd}. Click Generate again to proceed.`,
      );
      return;
    }
    setHistoryConfirmed(false);
    // Scope to one relationship unless "all" was chosen explicitly — otherwise a Super Admin
    // generating history for one customer rewrites every other customer's ledger too.
    const customerScoped =
      historyTargetCustomer === "all"
        ? adminAccounts
        : adminAccounts.filter((a) => {
            const owner = customers.find((c) => c.id === historyTargetCustomer);
            if (!owner) return false;
            if (a.customerId) return a.customerId === owner.id;
            if (a.ownerEmail) return a.ownerEmail.trim().toLowerCase() === owner.email.trim().toLowerCase();
            return a.entityName?.trim().toLowerCase() === owner.name.trim().toLowerCase();
          });
    const pool =
      historyTargetAccount === "all"
        ? customerScoped
        : customerScoped.filter((a) => a.id === historyTargetAccount);
    const eligible = pool.filter((a) => !a.openedDate || new Date(`${a.openedDate}T12:00:00Z`) <= end);
    if (eligible.length === 0) {
      notify("No eligible account was open on or before the selected end date.");
      return;
    }
    const depositMerchants = [
      { merchant: "Direct Deposit · Payroll", category: "Payroll", memo: "ACH Direct Deposit" },
      { merchant: "ACH Credit · Client Settlement", category: "Deposits", memo: "Electronic Settlement" },
      { merchant: "Merchant Services Settlement", category: "Deposits", memo: "Daily Batch Settlement" },
    ];
    const purchaseMerchants = [
      { merchant: "Grocery Market Purchase", category: "Groceries", memo: "POS Debit Card Purchase" },
      { merchant: "Fuel & Transit Station", category: "Fuel & Transit", memo: "POS Debit Card Purchase" },
      { merchant: "Coffee & Dining Purchase", category: "Dining", memo: "POS Card Purchase" },
      { merchant: "Municipal Utility Service", category: "Utilities", memo: "Recurring Utility Payment" },
      { merchant: "Online Retail Purchase", category: "Retail", memo: "Online Debit Purchase" },
      { merchant: "Neighborhood Market", category: "Groceries", memo: "POS Debit Card Purchase" },
    ];
    const stepDays = historyCadence === "daily" ? 1 : historyCadence === "weekly" ? 7 : historyCadence === "monthly" ? 30 : 365;
    const maxEvents = 10000;
    const generated: TransactionItem[] = [];
    const perAccountCount: Record<string, number> = {};
    for (let cursor = new Date(start), eventIndex = 0; cursor <= end && generated.length < maxEvents; cursor.setUTCDate(cursor.getUTCDate() + stepDays), eventIndex++) {
      for (const account of eligible) {
        const opening = account.openedDate ? new Date(`${account.openedDate}T12:00:00Z`) : null;
        if (opening && cursor < opening) continue;
        for (let slot = 0; slot < historyPerPeriod && generated.length < maxEvents; slot++) {
          const accIdx = perAccountCount[account.id] ?? 0;
          perAccountCount[account.id] = accIdx + 1;
          const purchase = Math.round((12 + ((accIdx * 37 + slot * 19 + eventIndex * 11) % 174) + (slot % 4) * 0.25) * 100) / 100;
          // Every account gets a realistic everyday mix: ~1 deposit (+) for every 2 debits (-)
          const isDeposit = accIdx % 3 === 1;
          const amount = isDeposit ? Math.round(purchase * 6 * 100) / 100 : -purchase;
          const template = isDeposit
            ? depositMerchants[accIdx % depositMerchants.length]
            : purchaseMerchants[accIdx % purchaseMerchants.length];
          generated.push({
            id: `tx-hist-${Date.now()}-${eventIndex}-${accIdx}-${slot}-${account.id}`,
            accountId: account.id,
            date: cursor.toISOString().slice(0, 10),
            merchant: template.merchant,
            category: template.category,
            method: isDeposit ? "ACH" : "Debit Card",
            amount,
            status: "Posted",
            reference: `BOC-${Math.floor(100000 + Math.random() * 900000)}`,
            memo: template.memo,
          });
        }
      }
    }
    const primaryAcc = eligible[0];
    const parsedWire = Number.parseFloat(historyWireAmount.replace(/,/g, ""));
    if (primaryAcc && !Number.isNaN(parsedWire) && parsedWire > 0 && historyWireDate) {
      generated.push({
        id: `tx-wire-${Date.now()}`,
        accountId: primaryAcc.id,
        date: historyWireDate,
        merchant: "Incoming Wire Transfer · Federal Reserve",
        category: "Wire Transfer",
        method: "Wire",
        amount: Math.round(parsedWire * 100) / 100,
        status: "Posted",
        reference: `FED-${Math.floor(10000000 + Math.random() * 90000000)}`,
        memo: "Fedwire Domestic Credit",
      });
    }

    const affectedIds = new Set(eligible.map((a) => a.id));
    const baseExisting = historyReplaceExisting
      ? adminTransactions.filter((t) => !affectedIds.has(t.accountId))
      : adminTransactions;

    const parsedTarget = Number.parseFloat(historyTargetBalance.replace(/,/g, ""));
    if (primaryAcc && !Number.isNaN(parsedTarget)) {
      const currentTotal = [...generated, ...baseExisting]
        .filter((t) => affectedIds.has(t.accountId))
        .reduce((sum, t) => sum + t.amount, 0);
      const diff = Math.round((parsedTarget - currentTotal) * 100) / 100;
      if (Math.abs(diff) >= 0.01) {
        generated.push({
          id: `tx-bal-${Date.now()}`,
          accountId: primaryAcc.id,
          date: primaryAcc.openedDate ?? historyStart,
          merchant: diff > 0 ? "Initial Wire Settlement · Account Funding" : "Treasury Outbound Transfer",
          category: diff > 0 ? "Deposits" : "Transfers",
          method: "Wire",
          amount: diff,
          status: "Posted",
          reference: `BOC-${Math.floor(100000 + Math.random() * 900000)}`,
          memo: "Account funding settlement",
        });
      }
    }

    generated.sort((a, b) => b.date.localeCompare(a.date));
    const nextTransactions = [...generated, ...baseExisting];
    setAdminTransactions(nextTransactions);
    const updatedAccounts = adminAccounts.map((acc) => {
      if (!affectedIds.has(acc.id)) return acc;
      const txSum = Math.round(
        nextTransactions
          .filter((t) => t.accountId === acc.id)
          .reduce((sum, t) => sum + t.amount, 0) * 100,
      ) / 100;
      return {
        ...acc,
        balance: txSum,
        available: acc.kind === "credit" ? Math.max(0, (acc.creditLimit ?? 25000) - Math.max(0, txSum)) : txSum,
      };
    });
    setAdminAccounts(updatedAccounts);
    setCustomers((prev) =>
      prev.map((c) => {
        const owned = updatedAccounts.filter(
          (a) => a.entityName?.toLowerCase() === c.name.toLowerCase() && a.kind === "deposit",
        );
        if (owned.length === 0) return c;
        const totalBal = Math.round(owned.reduce((sum, a) => sum + a.balance, 0) * 100) / 100;
        return { ...c, balance: totalBal };
      }),
    );
    pushAudit("Ledger history injected", `${generated.length} backdated transaction(s) generated from ${historyStart} through ${historyEnd} at ${historyCadence} cadence.`);
    notify(`${generated.length} ledger transactions generated.`);
  };

  const updateCustomerKyc = (id: string, kyc: AdminCustomer["kyc"]) => {
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    setCustomers((prev) => prev.map((x) => (x.id === id ? { ...x, kyc } : x)));
    if (selectedCustomer?.id === id) setSelectedCustomer({ ...c, kyc });
    pushAudit(
      kyc === "Verified" ? "KYC verified" : "KYC flagged for review",
      `${c.name} (${c.id}) KYC status updated to ${kyc}.`,
      kyc === "Review" ? "warning" : "info",
    );
    notify(`${c.name} KYC set to ${kyc}.`);
  };

  const toggleAccountStatus = (id: AccountRecord["id"]) => {
    const acc = adminAccounts.find((a) => a.id === id);
    if (!acc) return;
    const nextStatus = acc.status === "Active" ? "Frozen" : "Active";
    setAdminAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)));
    pushAudit(
      nextStatus === "Frozen" ? "Account frozen" : "Account reopened",
      `${acc.name} (${acc.mask}) status changed to ${nextStatus}.`,
      nextStatus === "Frozen" ? "warning" : "info",
    );
    notify(`${acc.name} is now ${nextStatus}.`);
  };

  const submitBalanceAdjustment = () => {
    if (!adjustingAccount) return;
    const amt = Number(adjustAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify("Enter a valid positive adjustment amount.");
      return;
    }
    const signed = adjustDirection === "credit" ? amt : -amt;
    if (signed < 0 && adjustingAccount.kind === "deposit" && amt > adjustingAccount.balance) {
      notify(
        `A debit of ${formatCurrency(amt)} would overdraw ${adjustingAccount.name} (balance ${formatCurrency(adjustingAccount.balance)}). Reduce the amount.`,
      );
      return;
    }
    const memo = adjustMemo.trim() || (adjustDirection === "credit" ? "Account credit posting" : "Account debit posting");
    setAdminAccounts((prev) =>
      prev.map((a) =>
        a.id === adjustingAccount.id
          ? {
              ...a,
              balance: a.balance + signed,
              available: a.kind === "deposit" ? Math.max(0, a.available + signed) : a.available + signed,
            }
          : a,
      ),
    );
    const tx: TransactionItem = {
      id: `tx-adj-${Date.now()}`,
      accountId: adjustingAccount.id,
      date: localIsoDate(),
      merchant: adjustDirection === "credit" ? "Account Credit Adjustment" : "Account Debit Adjustment",
      category: "Adjustment",
      method: "ACH",
      amount: signed,
      status: "Posted",
      reference: `BOC-${Math.floor(100000 + Math.random() * 900000)}`,
      memo,
    };
    setAdminTransactions((prev) => [tx, ...prev]);
    pushAudit(
      `Account ${adjustDirection} posted`,
      `${adjustingAccount.name} (${adjustingAccount.mask}) ${adjustDirection === "credit" ? "+" : "-"}${formatCurrency(amt)} · ${memo}`,
      adjustDirection === "debit" ? "warning" : "info",
    );
    notify(`${adjustDirection === "credit" ? "Credited" : "Debited"} ${formatCurrency(amt)} on ${adjustingAccount.name}.`);
    setAdjustingAccount(null);
    setAdjustAmount("");
    setAdjustMemo("");
  };

  const saveEditedTransaction = () => {
    if (!isSuperAdmin || !editingTx) return;
    if (!editingTx.merchant.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(editingTx.date) || !Number.isFinite(editingTx.amount)) {
      notify("Enter a valid date, merchant, and amount.");
      return;
    }
    const existing = adminTransactions.find((t) => t.id === editingTx.id);
    const delta = existing ? editingTx.amount - existing.amount : 0;
    setAdminTransactions((prev) => prev.map((t) => (t.id === editingTx.id ? editingTx : t)));
    if (delta !== 0) {
      setAdminAccounts((prev) =>
        prev.map((a) =>
          a.id === editingTx.accountId
            ? {
                ...a,
                balance: Math.round((a.balance + delta) * 100) / 100,
                available: Math.round((a.available + delta) * 100) / 100,
              }
            : a,
        ),
      );
    }
    pushAudit(
      "Transaction edited",
      `${editingTx.reference} · ${editingTx.merchant} (${editingTx.date}) updated to ${formatCurrency(editingTx.amount)}${delta !== 0 ? ` (account balance adjusted by ${delta >= 0 ? "+" : ""}${formatCurrency(delta)})` : ""}.`,
      "warning",
    );
    notify(`Transaction ${editingTx.reference} updated and account balance synced.`);
    setEditingTx(null);
  };

  const deleteTransaction = (tx: TransactionItem) => {
    if (!isSuperAdmin) return;
    setAdminTransactions((prev) => prev.filter((t) => t.id !== tx.id));
    setAdminAccounts((prev) =>
      prev.map((a) =>
        a.id === tx.accountId
          ? {
              ...a,
              balance: Math.max(0, Math.round((a.balance - tx.amount) * 100) / 100),
              available: Math.max(0, Math.round((a.available - tx.amount) * 100) / 100),
            }
          : a,
      ),
    );
    if (editingTx?.id === tx.id) setEditingTx(null);
    pushAudit(
      "Transaction deleted",
      `${tx.reference} · ${tx.merchant} (${tx.date}, ${formatCurrency(tx.amount)}) removed by Super Admin and account balance adjusted.`,
      "warning",
    );
    notify(`Transaction ${tx.reference} deleted and account balance synced.`);
  };

  const assignCardOwner = (id: string, customerId: string) => {
    if (!customerId) return;
    const card = cards.find((c) => c.id === id);
    const owner = customers.find((c) => c.id === customerId);
    if (!card || !owner) return;
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, customerId: owner.id } : c)));
    pushAudit(
      "Card owner assigned",
      `•••• ${card.last4} (${card.holder}) assigned to ${owner.name} (${owner.id})${card.customerId ? `, previously ${card.customerId}` : ""}.`,
      "warning",
    );
    notify(`•••• ${card.last4} now appears in ${owner.name}'s dashboard.`);
  };

  const saveCardLimit = (id: string) => {
    const limit = Number(editingCardLimit);
    if (!Number.isFinite(limit) || limit < 500) {
      notify("Enter a monthly cap of at least $500.");
      return;
    }
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, monthlyLimit: limit } : c)));
    pushAudit("Card spend cap updated", `${card.holder} (•••• ${card.last4}) monthly cap changed from ${formatCurrency(card.monthlyLimit)} to ${formatCurrency(limit)}.`);
    notify(`Updated ${card.holder}'s cap to ${formatCurrency(limit)}.`);
    setEditingCardId(null);
    setEditingCardLimit("");
  };

  const issueEmployeeCard = () => {
    const limit = Number(newCard.monthlyLimit);
    if (!newCard.holder.trim() || !newCard.role.trim() || !Number.isFinite(limit) || limit < 500) {
      notify("Enter holder name, role, and a cap of at least $500.");
      return;
    }
    // Never default to "the first customer": with more than one profile that hands the card to
    // the wrong person and drops it off the intended customer's dashboard.
    const matchedCust = customers.find((c) => c.id === newCard.customerId);
    if (!matchedCust) {
      notify(
        customers.length === 0
          ? "Create a customer profile first — an employee card must belong to a customer."
          : "Choose the customer this card belongs to.",
      );
      return;
    }
    const last4 = String(Math.floor(1000 + Math.random() * 9000));
    const card: EmployeeCard = {
      id: `ec-${Date.now()}`,
      holder: newCard.holder.trim(),
      role: newCard.role.trim(),
      last4,
      monthlyLimit: limit,
      monthSpend: 0,
      frozen: false,
      // Without an owner tag the card is filtered out of every customer's dashboard.
      customerId: matchedCust.id,
    };
    setCards((prev) => [card, ...prev]);
    pushAudit("Employee card issued", `${card.holder} (${card.role}) issued BancEdge® card •••• ${last4} with ${formatCurrency(limit)} monthly cap for ${matchedCust.name} (${matchedCust.id}).`);
    notify(`Issued card •••• ${last4} for ${card.holder} · ${matchedCust.name}.`);
    setNewCard({ holder: "", role: "", monthlyLimit: "5000", customerId: "" });
    setShowIssueCard(false);
  };

  const addStaffMember = () => {
    if (!newStaff.name.trim() || !newStaff.email.trim()) {
      notify("Enter staff name and email.");
      return;
    }
    const provisionedPassword = newStaff.password;
    if (provisionedPassword) {
      if (normalizePassword(provisionedPassword).length < MIN_PASSWORD_LENGTH) {
        notify(`The administrator password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
        return;
      }
      if (hasHiddenWhitespace(provisionedPassword)) {
        notify("The administrator password cannot start or end with a space.");
        return;
      }
    }
    const member: AdminStaff = {
      id: `STF-${100 + staff.length + 1}`,
      name: newStaff.name.trim(),
      email: newStaff.email.trim(),
      username: newStaff.username.trim() || newStaff.email.trim().split("@")[0],
      // No fallback credential: every Limited Admin must get their own password, either here
      // or via "Set password" before they can sign in.
      password: newStaff.password.trim() || undefined,
      role: newStaff.role,
      branch: newStaff.branch.trim() || "Los Angeles HQ",
      status: "Online",
      lastActive: "Just now",
      permissions: newStaff.permissions,
    };
    setStaff((prev) => [member, ...prev]);
    pushAudit(
      "Limited admin created",
      `${member.name} (${member.role} · @${member.username}) provisioned with access to: ${newStaff.permissions.join(", ") || "overview only"}. ${provisionedPassword ? "Password set by provisioning admin." : "No password yet — must be set before first sign-in."}`,
    );
    notify(`Limited admin ${member.name} (@${member.username}) created.`);
    setNewStaff({
      name: "",
      email: "",
      username: "",
      password: "",
      role: "Operations Manager",
      branch: "Los Angeles HQ",
      permissions: DEFAULT_PERMS_BY_ROLE["Operations Manager"],
    });
    setShowAddStaff(false);
  };

  const updateStaffRole = (id: string, role: AdminStaff["role"]) => {
    const member = staff.find((s) => s.id === id);
    if (!member || member.role === role) return;
    if (member.id === activeAdmin?.id) {
      notify("You cannot change your own role. Ask another Super Admin.");
      return;
    }
    if (member.role === "System Admin" && role !== "System Admin") {
      notify("Super Admin access cannot be downgraded from the console.");
      return;
    }
    // A role change must not silently widen access: keep the sections this admin was
    // provisioned with and only fall back to the role template when they had none.
    const nextPermissions = member.permissions?.length
      ? member.permissions
      : DEFAULT_PERMS_BY_ROLE[role as Exclude<AdminStaff["role"], "System Admin">] ?? [];
    setStaff((prev) =>
      prev.map((s) => (s.id === id ? { ...s, role, permissions: nextPermissions } : s)),
    );
    pushAudit(
      "Staff role changed",
      `${member.name} role updated from ${member.role} to ${role}. Sections: ${nextPermissions.join(", ") || "overview only"}.`,
    );
    notify(`${member.name} is now ${role}.`);
  };

  const toggleStaffPermission = (id: string, permission: AdminSection) => {
    const member = staff.find((s) => s.id === id);
    if (!member || member.role === "System Admin") return;
    if (member.id === activeAdmin?.id) {
      notify("You cannot change your own permissions.");
      return;
    }
    const current =
      member.permissions ??
      DEFAULT_PERMS_BY_ROLE[member.role as Exclude<AdminStaff["role"], "System Admin">] ??
      [];
    const nextPermissions = current.includes(permission)
      ? current.filter((p) => p !== permission)
      : [...current, permission];
    setStaff((prev) => prev.map((s) => (s.id === id ? { ...s, permissions: nextPermissions } : s)));
    pushAudit(
      "Staff permissions changed",
      `${member.name} ${current.includes(permission) ? "lost" : "gained"} access to ${permission}. Now: ${nextPermissions.join(", ") || "overview only"}.`,
      "warning",
    );
    notify(`${member.name} can ${current.includes(permission) ? "no longer" : "now"} open ${permission}.`);
  };

  const exportAuditCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ["ID", "Time", "Actor", "Action", "Detail", "Severity"].join(","),
      ...filteredAudit.map((e) => [e.id, e.time, e.actor, e.action, e.detail, e.severity].map(esc).join(",")),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "banc-of-california-audit-log.csv";
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${filteredAudit.length} audit entries to CSV.`);
  };

  const resetAdminDemo = () => {
    try {
      const keys = [
        "customers",
        "customers-v2",
        "approvals",
        "approvals-v2",
        "exceptions",
        "exceptions-v2",
        "cards",
        "cards-v2",
        "audit",
        "audit-v2",
        "staff",
        "staff-v2",
        "draft-rates",
        "rates",
        "features",
      ];
      keys.forEach((k) => window.localStorage.removeItem(`banc-admin:${k}`));
      window.localStorage.removeItem(SHARED_ACCOUNTS_KEY);
      window.localStorage.removeItem(SHARED_TRANSACTIONS_KEY);
      window.localStorage.removeItem("boc-active-customer");
    } catch {
      /* ignore */
    }
    clearDatabaseState();
    setCustomers(ADMIN_CUSTOMERS);
    setApprovals([]);
    setExceptions([]);
    setCards([]);
    setAudit(SEED_AUDIT);
    setStaff(readStaffDirectory());
    setRates({ savings: 3.85, cd: 4.1, moneyMarket: 4.15, loc: 7.25, card: 18.49 });
    setPublishedRates({ savings: 3.85, cd: 4.1, moneyMarket: 4.15, loc: 7.25, card: 18.49 });
    setFeatures({ zelle: true, positivePay: true, autoSweep: true, dualControl: true });
    setAdminAccounts([]);
    setAdminTransactions([]);
    setSelectedCustomer(null);
    notify("Account and operations data reset to defaults.");
  };

  /* ------------------------------ derived ------------------------------ */

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (segmentFilter !== "All" && c.segment !== segmentFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.email} ${c.id} ${c.city}`.toLowerCase().includes(q);
    });
  }, [customers, query, segmentFilter]);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return adminAccounts.filter((a) => {
      if (accountKindFilter !== "all" && a.kind !== accountKindFilter) return false;
      if (!q) return true;
      return `${a.name} ${a.mask} ${a.entityName ?? ""}`.toLowerCase().includes(q);
    });
  }, [adminAccounts, query, accountKindFilter]);

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const parseTime = (dateStr: string): number => {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr;
      const ts = Date.parse(iso);
      return Number.isNaN(ts) ? 0 : ts;
    };
    const matched = adminTransactions.filter((t) => {
      if (ledgerAccountFilter !== "all" && t.accountId !== ledgerAccountFilter) return false;
      if (!q) return true;
      return `${t.merchant} ${t.category} ${t.method} ${t.reference} ${t.memo ?? ""} ${t.date}`.toLowerCase().includes(q);
    });
    return [...matched].sort((a, b) => {
      if (a.status === "Pending" && b.status !== "Pending") return -1;
      if (a.status !== "Pending" && b.status === "Pending") return 1;
      const diff = parseTime(b.date) - parseTime(a.date);
      return diff !== 0 ? diff : b.date.localeCompare(a.date);
    });
  }, [adminTransactions, query, ledgerAccountFilter]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter((c) => `${c.holder} ${c.role} ${c.last4}`.toLowerCase().includes(q));
  }, [cards, query]);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((s) => `${s.name} ${s.email} ${s.role} ${s.branch}`.toLowerCase().includes(q));
  }, [staff, query]);

  const filteredAudit = useMemo(() => {
    const q = query.trim().toLowerCase();
    return audit.filter((e) => {
      if (auditSeverityFilter !== "all" && e.severity !== auditSeverityFilter) return false;
      if (!q) return true;
      return `${e.action} ${e.detail} ${e.actor} ${e.time} ${e.severity}`.toLowerCase().includes(q);
    });
  }, [audit, query, auditSeverityFilter]);

  const filteredExternalLinks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return externalLinks.filter((ext) => {
      if (externalStatusFilter !== "all" && ext.status !== externalStatusFilter) return false;
      if (!q) return true;
      return `${ext.bank} ${ext.accountHolder} ${ext.routingNumber} ${ext.last4} ${ext.accountNumber ?? ""} ${ext.nickname ?? ""} ${ext.customerName ?? ""} ${ext.customerEmail ?? ""} ${ext.customerId ?? ""}`.toLowerCase().includes(q);
    });
  }, [externalLinks, query, externalStatusFilter]);

  type SupportThread = {
    key: string;
    name: string;
    customerId?: string;
    customerEmail?: string;
    customerName?: string;
    messages: SecureMessage[];
    lastMessage: SecureMessage;
    unanswered: number;
  };

  // Group the flat message log into one thread per customer. Older messages carry only the
  // email key (`email:<addr>`) or a display name, so the key is normalised the same way the
  // customer-side filter reads them.
  const adminThreads = useMemo<SupportThread[]>(() => {
    const byKey = new Map<string, SupportThread>();
    for (const msg of adminMessages) {
      const rawId = msg.customerId?.trim().toLowerCase() ?? "";
      const emailFromKey = rawId.startsWith("email:") ? rawId.slice(6) : "";
      const person =
        customers.find((c) => c.id && c.id.trim().toLowerCase() === rawId) ??
        customers.find((c) => c.email && emailFromKey && c.email.trim().toLowerCase() === emailFromKey) ??
        customers.find(
          (c) =>
            msg.customerName &&
            c.name.trim().toLowerCase() === msg.customerName.trim().toLowerCase(),
        );
      const key = rawId || `name:${(msg.customerName ?? "unlinked").trim().toLowerCase()}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.messages.push(msg);
        existing.lastMessage = msg;
      } else {
        byKey.set(key, {
          key,
          name: person?.name ?? msg.customerName ?? "Unknown customer",
          customerId: msg.customerId,
          customerEmail: person?.email ?? (emailFromKey || undefined),
          customerName: msg.customerName ?? person?.name,
          messages: [msg],
          lastMessage: msg,
          unanswered: 0,
        });
      }
    }
    const threads = Array.from(byKey.values());
    for (const thread of threads) {
      // Count customer messages that arrived after our last reply.
      const lastTeamIdx = thread.messages.map((m) => m.from).lastIndexOf("team");
      thread.unanswered = thread.messages
        .slice(lastTeamIdx + 1)
        .filter((m) => m.from === "you").length;
    }
    return threads.sort((a, b) => a.name.localeCompare(b.name));
  }, [adminMessages, customers]);

  useEffect(() => {
    if (adminThreads.length === 0) {
      if (adminThreadKey) setAdminThreadKey("");
      return;
    }
    if (!adminThreads.some((t) => t.key === adminThreadKey)) {
      setAdminThreadKey(adminThreads[0].key);
    }
  }, [adminThreads, adminThreadKey]);

  const totalDeposits = useMemo(
    () => adminAccounts.filter((a) => a.kind === "deposit").reduce((s, a) => s + a.balance, 0),
    [adminAccounts]
  );
  const totalCredit = useMemo(
    () => adminAccounts.filter((a) => a.kind === "credit").reduce((s, a) => s + a.balance, 0),
    [adminAccounts]
  );
  const totalLoans = useMemo(
    () => adminAccounts.filter((a) => a.kind === "loan").reduce((s, a) => s + a.balance, 0),
    [adminAccounts]
  );

  /* ------------------------------ effects ------------------------------ */

  useEffect(() => writeDemoState("customers-v2", customers), [customers]);
  useEffect(() => writeDemoState("approvals-v2", approvals), [approvals]);
  useEffect(() => writeDemoState("exceptions-v2", exceptions), [exceptions]);
  useEffect(() => writeDemoState("cards-v2", cards), [cards]);
  useEffect(() => writeDemoState("audit-v2", audit), [audit]);
  // The staff directory is owned by lib/adminAuth so a password set during bootstrap is never
  // clobbered by an empty in-memory copy on first render.
  useEffect(() => {
    if (!hasHydrationAttempted() && staff.length === 0) return;
    writeStaffDirectory(staff);
  }, [staff]);
  useEffect(() => writeDemoState("active-admin-id", activeAdminId), [activeAdminId]);
  useEffect(() => writeDemoState("draft-rates", rates), [rates]);
  useEffect(() => writeDemoState("rates", publishedRates), [publishedRates]);
  useEffect(() => writeDemoState("features", features), [features]);
  useEffect(() => writeSharedState(SHARED_ACCOUNTS_KEY, adminAccounts), [adminAccounts]);
  useEffect(() => writeSharedState(SHARED_TRANSACTIONS_KEY, adminTransactions), [adminTransactions]);

  useEffect(() => {
    const onHydrated = () => {
      setCustomers(readDemoState("customers-v2", ADMIN_CUSTOMERS));
      setApprovals(readDemoState("approvals-v2", []));
      setExceptions(readDemoState("exceptions-v2", []));
      setCards(readDemoState("cards-v2", []));
      setStaff(readStaffDirectory());
      setAdminAccounts(readSharedState(SHARED_ACCOUNTS_KEY, []));
      setAdminTransactions(readSharedState(SHARED_TRANSACTIONS_KEY, []));
      setExternalLinks(getLinkedExternalAccounts({ all: true }));
      setAdminMessages(loadSecureMessages({ all: true }));
      setAudit(readDemoState("audit-v2", SEED_AUDIT));
    };
    const onExternalUpdated = () => {
      setExternalLinks(getLinkedExternalAccounts({ all: true }));
    };
    const onMessagesUpdated = () => {
      setAdminMessages(loadSecureMessages({ all: true }));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === EXTERNAL_ACCOUNTS_KEY) {
        setExternalLinks(getLinkedExternalAccounts({ all: true }));
      }
      if (event.key === SECURE_MESSAGES_KEY) {
        setAdminMessages(loadSecureMessages({ all: true }));
      }
    };
    window.addEventListener("boc-db-hydrated", onHydrated);
    window.addEventListener("boc-external-accounts-updated", onExternalUpdated);
    window.addEventListener("boc-messages-updated", onMessagesUpdated);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("boc-db-hydrated", onHydrated);
      window.removeEventListener("boc-external-accounts-updated", onExternalUpdated);
      window.removeEventListener("boc-messages-updated", onMessagesUpdated);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (revokingExternalLink) setRevokingExternalLink(null);
      else if (selectedExternalLink) setSelectedExternalLink(null);
      else if (selectedCustomer) setSelectedCustomer(null);
      else if (adjustingAccount) setAdjustingAccount(null);
      else if (showCreateAccount) setShowCreateAccount(false);
      else if (showCreateCustomer) setShowCreateCustomer(false);
      else if (showIssueCard) setShowIssueCard(false);
      else if (showAddStaff) setShowAddStaff(false);
      else if (showAddExternalLink) setShowAddExternalLink(false);
      else if (editingCardId) setEditingCardId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [revokingExternalLink, selectedExternalLink, selectedCustomer, adjustingAccount, showCreateAccount, showCreateCustomer, showIssueCard, showAddStaff, showAddExternalLink, editingCardId]);

  /* ------------------------------ render ------------------------------ */

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!hasHydrationAttempted()) {
      await hydrateFromDatabase();
    }
    // First run on this install: claim the bootstrap profile by choosing a password. Nothing
    // is shipped in the bundle, so there is no default credential to discover.
    if (bootstrapMode) {
      const result = bootstrapAdminPassword(loginUser, loginPass, confirmLoginPass);
      if (!result.ok) {
        setLoginError(result.error);
        return;
      }
      setStaff(readStaffDirectory());
      setLoginUser("");
      setLoginPass("");
      setConfirmLoginPass("");
      setBootstrapMode(false);
      setAdminAuthed(true);
      setActiveAdminId(result.staff.id);
      startAdminSession(result.staff.id);
      pushAudit(
        "Super Admin credential set",
        `${result.staff.name} claimed the bootstrap administrator profile on this install.`,
        "warning",
      );
      notify("Console access is now protected by your password. Keep it safe — it is not stored in the app.");
      return;
    }

    const result = verifyAdminCredentials(loginUser, loginPass);
    if (!result.ok) {
      setLoginError(result.error);
      return;
    }
    setActiveAdminId(result.staff.id);
    setAdminAuthed(true);
    startAdminSession(result.staff.id);
    setLoginUser("");
    setLoginPass("");
  };

  /** Super Admin resets another administrator's password (no initial credential exists). */
  const resetStaffPassword = (id: string) => {
    if (!isSuperAdmin) return;
    const member = staff.find((s) => s.id === id);
    if (!member) return;
    const next = window.prompt(
      `Set a new password for ${member.name}. It must be at least 8 characters and is never shown again.`,
      "",
    );
    if (next === null) return;
    const result = setStaffPassword(id, next);
    if (!result.ok) {
      notify(result.error ?? "Could not set that password.");
      return;
    }
    setStaff(readStaffDirectory());
    pushAudit(
      "Administrator password reset",
      `${member.name} (${member.role}) password set by ${activeAdmin?.name ?? "Super Admin"}. They must sign in again with the new password.`,
      "warning",
    );
    notify(`Password set for ${member.name}. Share it with them through a secure channel.`);
  };

  // If the signed-in administrator is disabled elsewhere (another tab / another Super Admin),
  // drop the session instead of leaving them with a live console.
  useEffect(() => {
    if (!adminAuthed || !activeAdmin) return;
    if (activeAdmin.status === "Offline") {
      setAdminAuthed(false);
      endAdminSession();
      setLoginError("Your administrator access was disabled. Contact a Super Admin.");
    }
  }, [adminAuthed, activeAdmin]);

  const handleAdminSignOut = () => {
    setAdminAuthed(false);
    endAdminSession();
  };

  if (!adminAuthed) {
    return (
      <div className="flex min-h-screen flex-col bg-[#001b2c] font-sans text-white">
        <header className="border-b border-white/10 px-6 py-4">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between">
            <img src="/boc-logo-rev.svg" alt="Banc of California" className="h-8 w-auto" />
            <a href="#" className="text-[12px] font-bold text-[#7ed3f2] hover:underline">
              ← Back to website
            </a>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white p-8 text-[#12242f] shadow-2xl">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#007db6]">
              Banc of California · Operations
            </p>
            <h1 className="mt-1.5 font-display text-[22px] font-bold text-[#011a29]">
              Admin Console Sign In
            </h1>
            <p className="mt-1.5 text-[12.5px] text-[#51606c]">
              {bootstrapMode
                ? "This console has no password yet. Choose one now — it protects every administrator action on this install."
                : "Sign in with your Super Admin or Limited Admin credentials."}
            </p>
            <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
              <label className="block text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#3c4c58]">
                Admin User ID or Email
                <input
                  type="text"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="superadmin"
                  autoComplete="username"
                  className="mt-1.5 block w-full rounded-lg border border-[#d5dde3] px-3.5 py-2.5 text-[13.5px] font-normal text-[#12242f] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/20"
                />
              </label>
              <label className="block text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#3c4c58]">
                {bootstrapMode ? "Choose a password" : "Password"}
                <input
                  type="password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder={bootstrapMode ? "At least 8 characters" : "Enter password"}
                  autoComplete={bootstrapMode ? "new-password" : "current-password"}
                  className="mt-1.5 block w-full rounded-lg border border-[#d5dde3] px-3.5 py-2.5 text-[13.5px] font-normal text-[#12242f] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/20"
                />
              </label>
              {bootstrapMode && (
                <label className="block text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#3c4c58]">
                  Confirm password
                  <input
                    type="password"
                    value={confirmLoginPass}
                    onChange={(e) => setConfirmLoginPass(e.target.value)}
                    placeholder="Repeat the password"
                    autoComplete="new-password"
                    className="mt-1.5 block w-full rounded-lg border border-[#d5dde3] px-3.5 py-2.5 text-[13.5px] font-normal text-[#12242f] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/20"
                  />
                </label>
              )}
              {loginError && (
                <p role="alert" className="rounded-lg border-l-4 border-[#b3261e] bg-[#fdecec] px-3.5 py-2.5 text-[12px] font-semibold text-[#991b1b]">
                  {loginError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-full bg-[#007db6] py-2.5 text-[13px] font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                {bootstrapMode ? "Set up console access" : "Sign in to Admin Console"}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f2f5f8] font-sans text-[#12242f]">
      <DemoBanner />

      <div className="flex flex-1">
        {/* ============ Sidebar ============ */}
        <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col bg-[#001b2c] text-white lg:flex">
          <div className="border-b border-white/10 px-5 py-5">
            <img src="/boc-logo-rev.svg" alt="Banc of California" className="h-9 w-auto object-contain" />
            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.22em] text-[#7ed3f2]">
              Admin Console
            </p>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Admin sections">
            {NAV_ITEMS.filter((item) => canAccess(item.id)).map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(adminHref(item.id))}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors ${
                    active ? "bg-[#007db6] text-white" : "text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#fcb900]" aria-hidden />}
                  <item.icon className={`h-4.5 w-4.5 ${active ? "text-white" : "text-[#7ed3f2]"}`} />
                  {item.label}
                  {item.id === "external-accounts" && externalLinks.length > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-white/15 px-1.5 text-[10px] font-bold text-white">
                      {externalLinks.length}
                    </span>
                  )}
                  {item.id === "approvals" && pendingCount > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e2711d] px-1.5 text-[10px] font-bold text-white">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-5">
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">
                Quick links
              </p>
              <a
                href="#/dashboard"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                <TransferIcon className="h-4.5 w-4.5 text-[#7ed3f2]" />
                User dashboard
              </a>
              <a
                href="#"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LandmarkIcon className="h-4.5 w-4.5 text-[#7ed3f2]" />
                Public website
              </a>
              <button
                type="button"
                onClick={resetAdminDemo}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                <SlidersIcon className="h-4.5 w-4.5 text-[#7ed3f2]" />
                Reset data
              </button>
            </div>
          </nav>

          <div className="border-t border-white/10 p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007db6] font-display text-[12px] font-bold text-white">
                {initials(activeAdmin?.name ?? "System Administrator")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-bold">{activeAdmin?.name ?? "System Administrator"}</p>
                <p className="truncate text-[10.5px] text-[#7ed3f2]">
                  {isSuperAdmin ? "Super Admin" : `Limited · ${activeAdmin?.role}`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAdminSignOut}
                aria-label="Sign out"
                className="text-white/60 transition-colors hover:text-white"
              >
                <LogOutIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <label className="mt-3 block">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-white/45">
                Active admin session
              </span>
              <select
                value={activeAdminId}
                onChange={(e) => {
                  setActiveAdminId(e.target.value);
                  navigate(adminHref("overview"));
                }}
                className="mt-1 block w-full rounded-lg border border-white/15 bg-[#042a42] px-2.5 py-1.5 text-[11.5px] font-semibold text-white focus:border-[#30bced] focus:outline-none"
              >
                {staff
                  .filter((s) => s.status !== "Offline")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role === "System Admin" ? "Super Admin" : s.role})
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </aside>

        {/* ============ Main column ============ */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="sticky top-0 z-40 border-b border-[#e2e7ec] bg-white">
            <div className="flex h-[62px] items-center gap-3 px-4 sm:px-6">
              <div className="min-w-0">
                <h1 className="truncate font-display text-[17px] font-bold leading-tight text-[#12242f]">
                  {SECTION_META[section].title}
                </h1>
                <p className="hidden truncate text-[11px] text-[#7a8894] sm:block">{SECTION_META[section].sub}</p>
              </div>

              <div className="relative mx-auto hidden w-full max-w-sm md:block">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a97a1]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search customers, accounts…"
                  className="h-10 w-full rounded-full border border-[#d5dde3] bg-[#f4f6f8] pl-10 pr-4 text-[13px] outline-none transition-colors placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:bg-white focus:ring-2 focus:ring-[#007db6]/15"
                />
              </div>

              <div className="ml-auto flex items-center gap-2 md:ml-0">
                <span className="hidden items-center gap-1.5 rounded-full bg-[#fff6dc] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#9b6d00] sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#e0a400]" />
                  Operations environment
                </span>
                <button
                  type="button"
                  onClick={() => navigate(adminHref("approvals"))}
                  aria-label="Pending approvals"
                  className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] hover:text-[#007db6]"
                >
                  <BellRingIcon className="h-5 w-5" />
                  {pendingCount > 0 && (
                    <span className="anim-pulse-dot absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e2711d] px-1 text-[9px] font-bold text-white">
                      {pendingCount}
                    </span>
                  )}
                </button>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#001b2c] font-display text-[11px] font-bold text-white lg:hidden">
                  {initials(activeAdmin?.name ?? "System Administrator")}
                </span>
              </div>
            </div>

            {/* Mobile section nav */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-[#eef1f4] px-4 py-2 lg:hidden">
              {NAV_ITEMS.filter((item) => canAccess(item.id)).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(adminHref(item.id))}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                    section === item.id ? "bg-[#001b2c] text-white" : "bg-[#eef2f4] text-[#51606c]"
                  }`}
                >
                  {item.label}
                  {item.id === "external-accounts" && externalLinks.length > 0 ? ` (${externalLinks.length})` : ""}
                  {item.id === "approvals" && pendingCount > 0 ? ` (${pendingCount})` : ""}
                </button>
              ))}
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">
            <div key={section} className="anim-section">
            {!canAccess(section) ? (
              <div className="mx-auto max-w-lg rounded-2xl border border-[#f0c4c2] bg-white p-8 text-center shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fdecec] text-[#b3261e]">
                  <ShieldIcon className="h-6 w-6" />
                </div>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-[#b3261e]">
                  Permission Required
                </p>
                <h2 className="mt-1 font-display text-[19px] font-bold text-[#12242f]">
                  Restricted to Super Admin
                </h2>
                <p className="mt-2 text-[13px] text-[#51606c]">
                  Your current session (<strong className="text-[#12242f]">{activeAdmin?.name}</strong> ·{" "}
                  {activeAdmin?.role}) does not include permission for{" "}
                  <strong className="text-[#12242f]">{SECTION_META[section].title}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(adminHref("overview"))}
                  className="mt-5 rounded-full bg-[#007db6] px-5 py-2 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
                >
                  Return to Overview
                </button>
              </div>
            ) : (
            <>
            {section === "overview" && (
              <OverviewSection
                customerCount={customers.length}
                totalDeposits={totalDeposits}
                transactionCount={adminTransactions.length}
                adminAccounts={adminAccounts}
                adminTransactions={adminTransactions}
                pendingCount={pendingCount}
                approvals={approvals}
                audit={audit}
                isSuperAdmin={isSuperAdmin}
                externalLinks={externalLinks}
                onInspectExternal={(ext) => setSelectedExternalLink(ext)}
                onApproveExternal={approveExternalAccountAdmin}
                onRevokeExternal={(ext) => {
                  setRevokingExternalLink(ext);
                  setRevokeReasonInput(ext.revokeReason ?? "");
                }}
                onGoExternal={() => navigate(adminHref("external-accounts"))}
                onDecide={decideApproval}
                onGoApprovals={() => navigate(adminHref("approvals"))}
                onGoAudit={() => navigate(adminHref("audit"))}
              />
            )}

            {section === "customers" && (
              <>
                <SectionHeader
                  title="Customers"
                  sub={`${filteredCustomers.length} of ${customers.length} relationships shown`}
                  action={
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowCreateCustomer(true)}
                        className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white hover:bg-[#00608c]"
                      >
                        + New customer
                      </button>
                      {(["All", "Personal", "Business", "Private"] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSegmentFilter(s)}
                          className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold transition-colors ${
                            segmentFilter === s
                              ? "bg-[#001b2c] text-white"
                              : "bg-white text-[#51606c] ring-1 ring-[#d5dde3] hover:text-[#007db6]"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  }
                />
                <div className="overflow-x-auto rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                        <th className="px-5 py-3">Customer</th>
                        <th className="hidden px-4 py-3 md:table-cell">Segment</th>
                        <th className="hidden px-4 py-3 sm:table-cell">Accounts</th>
                        <th className="px-4 py-3 text-right">Relationship balance</th>
                        <th className="hidden px-4 py-3 lg:table-cell">KYC</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f3f6]">
                      {filteredCustomers.map((c) => (
                        <tr key={c.id} className="transition-colors hover:bg-[#f7fbfe]">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eaf5fb] font-display text-[11px] font-bold text-[#007db6]">
                                {initials(c.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#12242f]">{c.name}</p>
                                <p className="truncate text-[11px] text-[#7a8894]">
                                  {c.id} · {c.city}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="hidden px-4 py-3.5 md:table-cell">
                            <Badge tone={c.segment === "Business" ? "navy" : c.segment === "Private" ? "amber" : "blue"}>
                              {c.segment}
                            </Badge>
                          </td>
                          <td className="hidden px-4 py-3.5 text-center tabular-nums sm:table-cell">{c.accounts}</td>
                          <td className="px-4 py-3.5 text-right font-display font-bold tabular-nums text-[#12242f]">
                            {formatCurrency(c.balance)}
                          </td>
                          <td className="hidden px-4 py-3.5 lg:table-cell">
                            <Badge tone={c.kyc === "Verified" ? "green" : c.kyc === "Pending" ? "amber" : "red"}>
                              {c.kyc}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={c.status === "Active" ? "green" : "red"}>
                                <span className={`h-1.5 w-1.5 rounded-full ${c.status === "Active" ? "bg-[#2fae66]" : "bg-[#e05252]"}`} />
                                {c.status}
                              </Badge>
                              {c.transferStatus === "Restricted" && (
                                <Badge tone="amber">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#d69a2d]" />
                                  Transfers paused
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {c.kyc !== "Verified" && (
                                <button
                                  type="button"
                                  onClick={() => updateCustomerKyc(c.id, "Verified")}
                                  className="rounded-full bg-[#e9f7ef] px-3 py-1 text-[10.5px] font-bold text-[#1e7b45] transition-colors hover:bg-[#d8f0e0]"
                                >
                                  Verify KYC
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedCustomer(c)}
                                className="rounded-full border border-[#cdd7de] px-3 py-1 text-[10.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleCustomerStatus(c.id)}
                                className={`rounded-full px-3 py-1 text-[10.5px] font-bold transition-colors ${
                                  c.status === "Active"
                                    ? "bg-[#fdecec] text-[#b3261e] hover:bg-[#fbdcdc]"
                                    : "bg-[#e9f7ef] text-[#1e7b45] hover:bg-[#d8f0e0]"
                                }`}
                              >
                                {c.status === "Active" ? "Restrict" : "Restore"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredCustomers.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-[#7a8894]">
                            No customers match “{query}”.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Create customer panel */}
                {showCreateCustomer && (
                  <div className="mt-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="font-display text-[15px] font-bold text-[#12242f]">Create new customer</h3>
                    <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                      <div>
                        <label htmlFor="new-customer-name" className="text-[12px] font-semibold text-[#3c4c58]">
                          Name
                        </label>
                        <input
                          id="new-customer-name"
                          type="text"
                          value={newCustomer.name}
                          onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                          placeholder="Enter customer name"
                        />
                      </div>

                      <div>
                        <label htmlFor="new-customer-email" className="text-[12px] font-semibold text-[#3c4c58]">
                          Email (used for sign-in)
                        </label>
                        <input
                          id="new-customer-email"
                          type="email"
                          value={newCustomer.email}
                          onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                          placeholder="customer@email.com"
                        />
                      </div>

                      <div>
                        <label htmlFor="new-customer-username" className="text-[12px] font-semibold text-[#3c4c58]">
                          Login User ID
                        </label>
                        <input
                          id="new-customer-username"
                          type="text"
                          value={newCustomer.username}
                          onChange={(e) => setNewCustomer({ ...newCustomer, username: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                          placeholder="e.g. j.rivera (optional, defaults to email)"
                        />
                      </div>

                      <div>
                        <label htmlFor="new-customer-password" className="text-[12px] font-semibold text-[#3c4c58]">
                          Login Password (min 8 chars)
                        </label>
                        <input
                          id="new-customer-password"
                          type="password"
                          value={newCustomer.password}
                          onChange={(e) => setNewCustomer({ ...newCustomer, password: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                          placeholder="Set initial sign-in password"
                        />
                      </div>

                      <div>
                        <label htmlFor="new-customer-phone" className="text-[12px] font-semibold text-[#3c4c58]">
                          Phone
                        </label>
                        <input
                          id="new-customer-phone"
                          type="text"
                          value={newCustomer.phone}
                          onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                          placeholder="Enter customer phone"
                        />
                      </div>

                      <div>
                        <label htmlFor="new-customer-city" className="text-[12px] font-semibold text-[#3c4c58]">
                          City
                        </label>
                        <input
                          id="new-customer-city"
                          type="text"
                          value={newCustomer.city}
                          onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                          placeholder="Enter customer city"
                        />
                      </div>

                      <div>
                        <label htmlFor="new-customer-opened" className="text-[12px] font-semibold text-[#3c4c58]">
                          Account opening date (backdate)
                        </label>
                        <input
                          id="new-customer-opened"
                          type="date"
                          value={newCustomer.openedDate}
                          onChange={(e) => setNewCustomer({ ...newCustomer, openedDate: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15"
                        />
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {[
                            { label: "Today", years: 0 },
                            { label: "1Y ago", years: 1 },
                            { label: "3Y ago", years: 3 },
                            { label: "5Y ago", years: 5 },
                          ].map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => {
                                const d = new Date();
                                d.setUTCFullYear(d.getUTCFullYear() - p.years);
                                setNewCustomer({ ...newCustomer, openedDate: d.toISOString().slice(0, 10) });
                              }}
                              className="rounded-full border border-[#d5dde3] bg-[#f7f9fa] px-2.5 py-0.5 text-[10.5px] font-bold text-[#3c4c58] hover:border-[#007db6] hover:text-[#007db6]"
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="new-customer-cadence" className="text-[12px] font-semibold text-[#3c4c58]">
                          Transaction history from opening date
                        </label>
                        <select
                          id="new-customer-cadence"
                          value={newCustomer.historyCadence}
                          onChange={(e) =>
                            setNewCustomer({
                              ...newCustomer,
                              historyCadence: e.target.value as "none" | "daily" | "weekly" | "monthly",
                            })
                          }
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15"
                        >
                          <option value="monthly">Monthly activity from opening date</option>
                          <option value="weekly">Weekly activity from opening date</option>
                          <option value="daily">Daily activity from opening date</option>
                          <option value="none">Opening deposit only</option>
                        </select>
                        <p className="mt-1 text-[10.5px] text-[#7a8894]">
                          Opening deposit &amp; history always start on {newCustomer.openedDate} exactly.
                        </p>
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor="new-customer-segment" className="text-[12px] font-semibold text-[#3c4c58]">
                          Segment (auto-selects recommended accounts)
                        </label>
                        <select
                          id="new-customer-segment"
                          value={newCustomer.segment}
                          onChange={(e) => {
                            const seg = e.target.value as AdminCustomer["segment"];
                            setNewCustomer({ ...newCustomer, segment: seg });
                            setSelectedNewAccountKeys(DEFAULT_TEMPLATES_BY_SEGMENT[seg]);
                          }}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:ring-1 focus:ring-[#007db6]/15"
                        >
                          <option value="Personal">Personal</option>
                          <option value="Business">Business</option>
                          <option value="Private">Private</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[12px] font-semibold text-[#3c4c58]">
                            Accounts to provision automatically ({selectedNewAccountKeys.length} selected)
                          </p>
                          <button
                            type="button"
                            onClick={() => setSelectedNewAccountKeys(DEFAULT_TEMPLATES_BY_SEGMENT[newCustomer.segment])}
                            className="text-[11px] font-bold text-[#007db6] hover:underline"
                          >
                            Reset to {newCustomer.segment} defaults
                          </button>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {ACCOUNT_TEMPLATES.map((tpl) => {
                            const checked = selectedNewAccountKeys.includes(tpl.key);
                            return (
                              <label
                                key={tpl.key}
                                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-[12px] transition-colors ${
                                  checked
                                    ? "border-[#007db6] bg-[#f2f9fd]"
                                    : "border-[#e2e7ec] bg-white hover:border-[#b9c8d4]"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedNewAccountKeys((prev) =>
                                      prev.includes(tpl.key) ? prev.filter((k) => k !== tpl.key) : [...prev, tpl.key],
                                    )
                                  }
                                  className="mt-0.5 h-4 w-4 rounded border-[#cdd7de] text-[#007db6] focus:ring-[#007db6]"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-bold text-[#12242f]">{tpl.name}</p>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[#7a8894]">
                                    <span className="capitalize">{tpl.group}</span>
                                    <span>·</span>
                                    <span className="capitalize">{tpl.kind}</span>
                                    {tpl.defaultBalance > 0 && (
                                      <>
                                        <span>·</span>
                                        <span className="font-semibold text-[#3c4c58]">{formatCurrency(tpl.defaultBalance)}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={createCustomer}
                        className="flex-1 rounded-full bg-[#007db6] py-2 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                      >
                        Create customer
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreateCustomer(false)}
                        className="flex-1 rounded-full border border-[#cdd7de] bg-white py-2 text-[11px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Customer Secure Servicing Inbox — one thread per customer */}
                <div className="mt-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                        Client Servicing Inbox
                      </p>
                      <h3 className="mt-0.5 font-display text-[15px] font-bold text-[#12242f]">
                        1:1 support threads ({adminThreads.length})
                      </h3>
                      <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                        Each customer has a private thread. Replies go back to that customer’s inbox — never to another customer.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#e9f7ef] px-2.5 py-0.5 text-[10.5px] font-bold text-[#1e7b45]">
                      Synced live across devices
                    </span>
                  </div>

                  {adminThreads.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-[#eef1f4] bg-[#f8fafc] px-4 py-6 text-center text-[12px] text-[#7a8894]">
                      No customer messages yet. Threads appear here as soon as a customer writes from their dashboard.
                    </p>
                  ) : (
                    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
                      {/* Thread list */}
                      <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-[#eef1f4] bg-[#f8fafc] p-2">
                        {adminThreads.map((thread) => (
                          <button
                            key={thread.key}
                            type="button"
                            onClick={() => setAdminThreadKey(thread.key)}
                            className={`block w-full rounded-lg px-3 py-2 text-left transition-colors ${
                              adminThreadKey === thread.key
                                ? "bg-white shadow-[0_1px_3px_rgba(1,26,41,0.08)] ring-1 ring-[#007db6]/30"
                                : "hover:bg-white/70"
                            }`}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-[12.5px] font-bold text-[#12242f]">{thread.name}</span>
                              {thread.unanswered > 0 && (
                                <span className="shrink-0 rounded-full bg-[#e2711d] px-1.5 py-0.5 text-[9.5px] font-extrabold text-white">
                                  {thread.unanswered}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block truncate text-[10.5px] text-[#7a8894]">
                              {thread.lastMessage.body}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-[#9aa8b2]">{thread.lastMessage.time}</span>
                          </button>
                        ))}
                      </div>

                      {/* Selected thread */}
                      <div className="min-w-0">
                        {(() => {
                          const thread = adminThreads.find((t) => t.key === adminThreadKey) ?? adminThreads[0];
                          if (!thread) return null;
                          return (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-3 py-2">
                                <div className="min-w-0">
                                  <p className="truncate text-[12.5px] font-bold text-[#12242f]">{thread.name}</p>
                                  <p className="truncate text-[10.5px] text-[#7a8894]">
                                    {thread.customerEmail ?? thread.customerId ?? "Unlinked profile"}
                                    {thread.customerId ? ` · ${thread.customerId}` : ""}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#51606c] ring-1 ring-[#e2e7ec]">
                                  {thread.messages.length} message{thread.messages.length === 1 ? "" : "s"}
                                </span>
                              </div>
                              <div className="mt-2.5 max-h-64 space-y-2.5 overflow-y-auto rounded-xl border border-[#eef1f4] bg-[#f8fafc] p-4">
                                {thread.messages.map((msg) => (
                                  <div
                                    key={msg.id}
                                    className={`rounded-lg border px-3.5 py-2.5 text-[12.5px] ${
                                      msg.from === "you"
                                        ? "border-[#cbe4f5] bg-[#eef7fc]"
                                        : "border-[#e2e7ec] bg-white"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#51606c]">
                                      <span>{msg.from === "you" ? `${msg.author} (Customer)` : msg.author}</span>
                                      <span className="text-[#7a8894]">{msg.time}</span>
                                    </div>
                                    <p className="mt-1 text-[#12242f]">{msg.body}</p>
                                  </div>
                                ))}
                              </div>
                              <form
                                className="mt-3 flex flex-wrap gap-2"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const text = adminReplyDraft.trim();
                                  if (!text) return;
                                  // Reply straight back into the selected thread, so the customer
                                  // who asked always receives it.
                                  const allExisting = loadSecureMessages({ all: true });
                                  const reply: SecureMessage = {
                                    id: `m-admin-${Date.now()}`,
                                    from: "team",
                                    author: `${activeAdmin?.name ?? "Banc Support Team"} · Client Services`,
                                    time: `Today · ${new Date().toLocaleTimeString("en-US", {
                                      hour: "numeric",
                                      minute: "2-digit",
                                    })}`,
                                    body: text,
                                    customerId: thread.customerId,
                                    customerName: thread.customerName ?? thread.name,
                                  };
                                  const nextMsgs = [...allExisting, reply];
                                  setAdminMessages(nextMsgs);
                                  if (setCachedStateValue(SECURE_MESSAGES_KEY, nextMsgs) || hasHydrationAttempted()) {
                                    syncKeyToDatabase(SECURE_MESSAGES_KEY, nextMsgs);
                                  }
                                  window.dispatchEvent(new Event("boc-messages-updated"));
                                  setAdminReplyDraft("");
                                  pushAudit(
                                    "Secure message sent",
                                    `Replied to ${thread.name}${thread.customerId ? ` (${thread.customerId})` : ""}: "${text.slice(0, 60)}"`,
                                  );
                                  notify(`Reply delivered to ${thread.name}'s inbox.`);
                                }}
                              >
                                <input
                                  type="text"
                                  value={adminReplyDraft}
                                  onChange={(e) => setAdminReplyDraft(e.target.value)}
                                  placeholder={`Reply to ${thread.name}…`}
                                  aria-label={`Reply to ${thread.name}`}
                                  className="min-w-[220px] flex-1 rounded-lg border border-[#d5dde3] px-3.5 py-2 text-[12.5px] text-[#12242f] outline-none focus:border-[#007db6]"
                                />
                                <button
                                  type="submit"
                                  disabled={!adminReplyDraft.trim()}
                                  className="rounded-full bg-[#007db6] px-4 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  Send Reply
                                </button>
                              </form>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {section === "approvals" && (
              <>
                <SectionHeader
                  title="Approvals queue"
                  sub={`${pendingCount} item${pendingCount === 1 ? "" : "s"} awaiting a decision · dual-control policy applies over $10,000`}
                />
                <div className="grid gap-6 xl:grid-cols-2">
                  {/* Wires & ACH */}
                  <div className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#12242f]">
                      <TransferIcon className="h-4.5 w-4.5 text-[#007db6]" />
                      Wires & ACH batches
                    </h3>
                    <div className="mt-4 space-y-3">
                      {approvals.map((a) => (
                        <div key={a.id} className="rounded-lg border border-[#e8eef3] bg-[#fbfcfd] p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <Badge tone="navy">{a.type}</Badge>
                              <p className="mt-2 text-[13px] font-bold text-[#12242f]">{a.title}</p>
                              <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                                Initiated by {a.initiatedBy} · {a.dueDate}
                              </p>
                            </div>
                            <p className="font-display text-[16px] font-bold tabular-nums text-[#12242f]">
                              {formatCurrency(a.amount)}
                            </p>
                          </div>
                          {a.status === "pending" ? (
                            <div className="mt-3.5 flex gap-2">
                              <button
                                type="button"
                                onClick={() => decideApproval(a.id, "approved")}
                                className="flex-1 rounded-full bg-[#007db6] py-2 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                              >
                                Approve & release
                              </button>
                              <button
                                type="button"
                                onClick={() => decideApproval(a.id, "rejected")}
                                className="rounded-full border border-[#e05252] px-4 py-2 text-[11px] font-bold text-[#b3261e] transition-colors hover:bg-[#fdecec]"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <p className="mt-3.5">
                              <Badge tone={a.status === "approved" ? "green" : "red"}>
                                {a.status === "approved" ? "Approved · released" : "Rejected · returned to initiator"}
                              </Badge>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Positive Pay */}
                  <div className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#12242f]">
                      <ShieldIcon className="h-4.5 w-4.5 text-[#007db6]" />
                      Positive Pay exceptions
                    </h3>
                    <div className="mt-4 space-y-3">
                      {exceptions.map((e) => (
                        <div key={e.id} className="rounded-lg border border-[#f3ddb0] bg-[#fffaf0] p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-mono text-[12px] font-bold text-[#12242f]">Check #{e.checkNumber}</p>
                              <p className="mt-1 text-[13px] font-bold text-[#12242f]">{e.payee}</p>
                              <p className="mt-0.5 text-[11.5px] leading-snug text-[#7a8894]">
                                {e.reason} · {e.presentedDate}
                              </p>
                            </div>
                            <p className="font-display text-[16px] font-bold tabular-nums text-[#12242f]">
                              {formatCurrency(e.amount)}
                            </p>
                          </div>
                          {e.decision === "pending" ? (
                            <div className="mt-3.5 flex gap-2">
                              <button
                                type="button"
                                onClick={() => decideException(e.id, "returned")}
                                className="flex-1 rounded-full bg-[#b3261e] py-2 text-[11px] font-bold text-white transition-colors hover:bg-[#8f1d17]"
                              >
                                Return check
                              </button>
                              <button
                                type="button"
                                onClick={() => decideException(e.id, "approved")}
                                className="rounded-full border border-[#007db6] px-4 py-2 text-[11px] font-bold text-[#007db6] transition-colors hover:bg-[#eaf5fb]"
                              >
                                Pay check
                              </button>
                            </div>
                          ) : (
                            <p className="mt-3.5">
                              <Badge tone={e.decision === "approved" ? "amber" : "red"}>
                                {e.decision === "approved" ? "Paid · exception overridden" : "Returned · blocked"}
                              </Badge>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="mt-4 text-[11.5px] leading-relaxed text-[#7a8894]">
                      Decisions must be recorded before the 2:00 PM PT cutoff. Returned checks are
                      automatically blocked and the customer is notified.
                    </p>
                  </div>
                </div>
              </>
            )}

            {section === "cards" && (
              <>
                <SectionHeader
                  title="BancEdge® card programs"
                  sub="Employee purchasing cards, spend caps, and instant freeze controls"
                  action={
                    <button
                      type="button"
                      onClick={() => setShowIssueCard(true)}
                      className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                    >
                      + Issue card
                    </button>
                  }
                />

                {showIssueCard && (
                  <div className="mb-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="font-display text-[15px] font-bold text-[#12242f]">Issue employee card</h3>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Customer relationship
                        <select
                          value={newCard.customerId}
                          onChange={(e) => {
                            const cid = e.target.value;
                            const found = customers.find((c) => c.id === cid);
                            setNewCard((prev) => ({
                              ...prev,
                              customerId: cid,
                              holder: prev.holder || found?.name || "",
                            }));
                          }}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px]"
                        >
                          <option value="">{customers.length === 0 ? "No customers yet" : "Select a customer…"}</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.id})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Cardholder name
                        <input
                          type="text"
                          value={newCard.holder}
                          onChange={(e) => setNewCard({ ...newCard, holder: e.target.value })}
                          placeholder="e.g. Jordan Reyes"
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px]"
                        />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Role / department
                        <input
                          type="text"
                          value={newCard.role}
                          onChange={(e) => setNewCard({ ...newCard, role: e.target.value })}
                          placeholder="e.g. Operations Lead"
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px]"
                        />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Monthly spend cap ($)
                        <input
                          type="number"
                          min={500}
                          step={250}
                          value={newCard.monthlyLimit}
                          onChange={(e) => setNewCard({ ...newCard, monthlyLimit: e.target.value })}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px]"
                        />
                      </label>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={issueEmployeeCard} className="rounded-full bg-[#007db6] px-5 py-2 text-[11.5px] font-bold text-white hover:bg-[#00608c]">
                        Issue card
                      </button>
                      <button type="button" onClick={() => setShowIssueCard(false)} className="rounded-full border border-[#cdd7de] px-5 py-2 text-[11.5px] font-bold text-[#51606c]">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {(() => {
                  const activeCardsCount = cards.filter((c) => !c.frozen).length;
                  const cardAccountIds = new Set(
                    adminAccounts
                      .filter((a) => a.id.includes("card") || a.name.toLowerCase().includes("card"))
                      .map((a) => a.id),
                  );
                  const totalCardSpend = adminTransactions
                    .filter((t) => cardAccountIds.has(t.accountId) && t.amount < 0)
                    .reduce((s, t) => s + Math.abs(t.amount), 0);
                  const computedPoints = Math.round(
                    (totalCardSpend + cards.reduce((s, c) => s + c.monthSpend, 0)) * 2,
                  );
                  return (
                    <div className="mb-6 grid gap-4 sm:grid-cols-3">
                      <StatCard
                        label="Active employee cards"
                        value={String(activeCardsCount)}
                        sub={`${cards.length} issued employee card${cards.length === 1 ? "" : "s"}`}
                        icon={<AwardIcon className="h-4.5 w-4.5" />}
                      />
                      <StatCard
                        label="Spend this cycle"
                        value={formatCurrency(cards.reduce((s, c) => s + c.monthSpend, 0))}
                        sub="Across issued employee cards"
                        icon={<TrendingUpIcon className="h-4.5 w-4.5" />}
                      />
                      <StatCard
                        label="Rewards accrued"
                        value={`${computedPoints.toLocaleString()} pts`}
                        sub={`≈ ${formatCurrency(computedPoints / 100)} in statement credits`}
                        icon={<AwardIcon className="h-4.5 w-4.5" />}
                      />
                    </div>
                  );
                })()}

                <div className="grid gap-4 md:grid-cols-2">
                  {filteredCards.map((c) => {
                    const pct = Math.min(100, Math.round((c.monthSpend / c.monthlyLimit) * 100));
                    const isEditing = editingCardId === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`rounded-xl border bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)] ${
                          c.frozen ? "border-[#f0c4c2]" : "border-[#e2e7ec]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[14px] font-bold text-[#12242f]">{c.holder}</p>
                            <p className="text-[11.5px] text-[#7a8894]">{c.role}</p>
                            {/* Cards without an owner never appear on any customer's dashboard —
                                surface that instead of leaving it silently orphaned. */}
                            <p className="mt-0.5 text-[10.5px] font-semibold text-[#51606c]">
                              {(() => {
                                const owner = customers.find((x) => x.id === c.customerId);
                                return owner ? `Owner · ${owner.name} (${owner.id})` : "⚠ No owner assigned — not visible to any customer";
                              })()}
                            </p>
                            {c.customerId || customers.length === 0 ? null : (
                              <select
                                value=""
                                onChange={(e) => assignCardOwner(c.id, e.target.value)}
                                aria-label={`Assign owner for card ${c.last4}`}
                                className="mt-1 rounded-lg border border-[#d5dde3] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#12242f]"
                              >
                                <option value="">Assign to customer…</option>
                                {customers.map((cust) => (
                                  <option key={cust.id} value={cust.id}>
                                    {cust.name} ({cust.id})
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                          <span className="rounded-md bg-[#001b2c] px-2 py-1 font-mono text-[10.5px] font-bold text-white">
                            •••• {c.last4}
                          </span>
                        </div>
                        <div className="mt-4">
                          <div className="flex items-center justify-between text-[11.5px]">
                            <span className="font-semibold tabular-nums text-[#12242f]">
                              {formatCurrency(c.monthSpend)} spent
                            </span>
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={500}
                                  step={250}
                                  value={editingCardLimit}
                                  onChange={(e) => setEditingCardLimit(e.target.value)}
                                  className="w-24 rounded border border-[#007db6] px-2 py-0.5 text-[11.5px] font-semibold"
                                />
                                <button type="button" onClick={() => saveCardLimit(c.id)} className="rounded-full bg-[#007db6] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                  Save
                                </button>
                                <button type="button" onClick={() => setEditingCardId(null)} className="text-[10px] font-semibold text-[#7a8894]">
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCardId(c.id);
                                  setEditingCardLimit(String(c.monthlyLimit));
                                }}
                                className="text-[#007db6] hover:underline"
                              >
                                cap {formatCurrency(c.monthlyLimit)} · Edit
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#e8eef3]">
                            <div
                              className={`h-full rounded-full ${c.frozen ? "bg-[#e05252]" : "bg-[#007db6]"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-[#f0f3f6] pt-3.5">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${c.frozen ? "text-[#b3261e]" : "text-[#1e7b45]"}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${c.frozen ? "bg-[#e05252]" : "bg-[#2fae66]"}`} />
                            {c.frozen ? "Frozen" : "Active"}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCardFrozen(c.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[10.5px] font-bold transition-colors ${
                              c.frozen
                                ? "bg-[#007db6] text-white hover:bg-[#00608c]"
                                : "border border-[#cdd7de] text-[#3c4c58] hover:border-[#b3261e] hover:text-[#b3261e]"
                            }`}
                          >
                            <SnowflakeIcon className="h-3.5 w-3.5" />
                            {c.frozen ? "Unfreeze card" : "Freeze card"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {section === "rates" && (
              <>
                <SectionHeader
                  title="Rates & platform features"
                  sub="Changes apply to the store and dashboards after publishing"
                  action={
                    <button
                      type="button"
                      onClick={publishRates}
                      disabled={!ratesDirty}
                      className="rounded-full bg-[#007db6] px-5 py-2.5 text-[11.5px] font-bold text-white transition-all hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {ratesDirty ? "Publish changes" : "All changes published"}
                    </button>
                  }
                />
                <div className="grid gap-6 xl:grid-cols-2">
                  <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="font-display text-[15px] font-bold text-[#12242f]">Published rates</h3>
                    <div className="mt-5 space-y-6">
                      {(
                        [
                          { key: "savings", label: "High-Yield Savings", unit: "% APY", min: 0, max: 6, step: 0.05 },
                          { key: "cd", label: "12-Month CD", unit: "% APY", min: 0, max: 6, step: 0.05 },
                          { key: "moneyMarket", label: "Commercial Money Market", unit: "% APY", min: 0, max: 6, step: 0.05 },
                          { key: "loc", label: "Commercial Line of Credit", unit: "% APR", min: 4, max: 12, step: 0.05 },
                          { key: "card", label: "BancEdge® Card Purchases", unit: "% APR", min: 10, max: 26, step: 0.1 },
                        ] as const
                      ).map((r) => (
                        <div key={r.key}>
                          <div className="flex items-center justify-between gap-3">
                            <label htmlFor={`rate-${r.key}`} className="text-[12.5px] font-semibold text-[#3c4c58]">
                              {r.label}
                            </label>
                            <span className="flex items-center gap-1.5">
                              <input
                                id={`rate-${r.key}`}
                                type="number"
                                min={r.min}
                                max={r.max}
                                step={r.step}
                                value={rates[r.key]}
                                onChange={(e) =>
                                  setRates((prev) => ({ ...prev, [r.key]: Number(e.target.value) }))
                                }
                                className="w-20 rounded-lg border border-[#d5dde3] px-2 py-1.5 text-right font-display text-[13px] font-bold tabular-nums text-[#12242f] outline-none focus:border-[#007db6]"
                              />
                              <span className="text-[11px] font-semibold text-[#7a8894]">{r.unit}</span>
                            </span>
                          </div>
                          <input
                            type="range"
                            min={r.min}
                            max={r.max}
                            step={r.step}
                            value={rates[r.key]}
                            onChange={(e) =>
                              setRates((prev) => ({ ...prev, [r.key]: Number(e.target.value) }))
                            }
                            className="mt-2 w-full accent-[#007db6]"
                            aria-label={r.label}
                          />
                          {rates[r.key] !== publishedRates[r.key] && (
                            <p className="mt-1 text-[11px] font-semibold text-[#9b6d00]">
                              Published: {publishedRates[r.key].toFixed(2)}{r.unit} → pending change
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                      <h3 className="font-display text-[15px] font-bold text-[#12242f]">Platform features</h3>
                      <div className="mt-4 divide-y divide-[#f0f3f6]">
                        {(
                          [
                            { key: "zelle", title: "Zelle® instant payments", desc: "Real-time transfers for enrolled personal accounts" },
                            { key: "positivePay", title: "Positive Pay enforcement", desc: "Block checks that don't match the issued register" },
                            { key: "autoSweep", title: "Nightly auto-sweep", desc: "Sweep excess balances to Commercial Money Market at 6 PM PT" },
                            { key: "dualControl", title: "Dual-control wires over $10,000", desc: "Require a second approver before releasing large wires" },
                          ] as const
                        ).map((f) => (
                          <div key={f.key} className="flex items-center justify-between gap-4 py-3.5">
                            <div>
                              <p className="text-[13px] font-bold text-[#12242f]">{f.title}</p>
                              <p className="text-[11.5px] text-[#7a8894]">{f.desc}</p>
                            </div>
                            <Toggle
                              label={f.title}
                              checked={features[f.key]}
                              onChange={() => {
                                setFeatures((prev) => ({ ...prev, [f.key]: !prev[f.key] }));
                                pushAudit(
                                  "Feature toggled",
                                  `${f.title} ${features[f.key] ? "disabled" : "enabled"} from the admin console.`,
                                );
                                notify(`${f.title} ${features[f.key] ? "disabled" : "enabled"}.`);
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                      <h3 className="font-display text-[15px] font-bold text-[#12242f]">System status</h3>
                      <ul className="mt-3 space-y-2.5">
                        {SYSTEM_STATUS.map((s) => (
                          <li key={s.name} className="flex items-center justify-between text-[12.5px]">
                            <span className="flex items-center gap-2 font-semibold text-[#3c4c58]">
                              <span className={`h-2 w-2 rounded-full ${s.status === "Operational" ? "bg-[#2fae66]" : "bg-[#e0a400]"}`} />
                              {s.name}
                            </span>
                            <span className="text-[#7a8894]">
                              {s.status} · {s.uptime}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                      <h3 className="font-display text-[15px] font-bold text-[#12242f]">Administrators on duty</h3>
                      <ul className="mt-3 divide-y divide-[#f0f3f6]">
                        {staff.map((s) => (
                          <li key={s.id} className="flex items-center gap-3 py-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#eaf5fb] font-display text-[10px] font-bold text-[#007db6]">
                              {initials(s.name)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[12.5px] font-bold text-[#12242f]">{s.name}</p>
                              <p className="truncate text-[10.5px] text-[#7a8894]">
                                {s.role} · {s.branch}
                              </p>
                            </div>
                            <Badge tone={s.status === "Online" ? "green" : s.status === "Away" ? "amber" : "gray"}>
                              {s.status}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </>
            )}

            {section === "staff" && (
              <>
                <SectionHeader
                  title="Staff & Limited Admins"
                  sub={`${filteredStaff.length} staff identities · Super Admins can provision Limited Admins with scoped permissions`}
                  action={
                    isSuperAdmin ? (
                      <button
                        type="button"
                        onClick={() => setShowAddStaff(true)}
                        className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                      >
                        + Create Limited Admin
                      </button>
                    ) : undefined
                  }
                />

                {showAddStaff && isSuperAdmin && (
                  <div className="mb-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="font-display text-[15px] font-bold text-[#12242f]">Create Limited Admin</h3>
                    <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                      Assign a role and choose the exact console sections this limited admin can access.
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Full name
                        <input type="text" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} placeholder="e.g. Morgan Patel" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Email
                        <input type="email" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} placeholder="m.patel@bancofcal.com" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Limited Admin Role
                        <select
                          value={newStaff.role}
                          onChange={(e) => {
                            const role = e.target.value as Exclude<AdminStaff["role"], "System Admin">;
                            setNewStaff({ ...newStaff, role, permissions: DEFAULT_PERMS_BY_ROLE[role] });
                          }}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15"
                        >
                          <option value="Operations Manager">Operations Manager</option>
                          <option value="Compliance Officer">Compliance Officer</option>
                          <option value="Branch Manager">Branch Manager</option>
                          <option value="Support Specialist">Support Specialist</option>
                        </select>
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Branch
                        <input type="text" value={newStaff.branch} onChange={(e) => setNewStaff({ ...newStaff, branch: e.target.value })} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Login User ID
                        <input type="text" value={newStaff.username} onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })} placeholder="e.g. m.patel" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Initial Password
                        <input type="password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} placeholder="Min 8 characters" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                    </div>

                    <div className="mt-4">
                      <p className="text-[11.5px] font-semibold text-[#51606c]">
                        Allowed console sections ({newStaff.permissions.length} selected)
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {LIMITED_ADMIN_PERMISSIONS.map((perm) => {
                          const checked = newStaff.permissions.includes(perm.id);
                          return (
                            <label
                              key={perm.id}
                              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                                checked
                                  ? "border-[#007db6] bg-[#eaf5fb] text-[#0b5e86]"
                                  : "border-[#d5dde3] bg-white text-[#51606c] hover:border-[#007db6]"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setNewStaff((prev) => ({
                                    ...prev,
                                    permissions: prev.permissions.includes(perm.id)
                                      ? prev.permissions.filter((p) => p !== perm.id)
                                      : [...prev.permissions, perm.id],
                                  }))
                                }
                                className="h-3.5 w-3.5 rounded border-[#cdd7de] text-[#007db6]"
                              />
                              {perm.label}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={addStaffMember} className="rounded-full bg-[#007db6] px-5 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-[#00608c]">
                        Create Limited Admin
                      </button>
                      <button type="button" onClick={() => setShowAddStaff(false)} className="rounded-full border border-[#cdd7de] px-5 py-2 text-[11.5px] font-bold text-[#51606c] transition-colors hover:border-[#007db6] hover:text-[#007db6]">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                        <th className="px-5 py-3">Staff</th>
                        <th className="hidden px-4 py-3 md:table-cell">Role</th>
                        <th className="hidden px-4 py-3 lg:table-cell">Branch</th>
                        <th className="hidden px-4 py-3 sm:table-cell">Last active</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Access</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f3f6]">
                      {filteredStaff.map((member) => (
                        <tr key={member.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eaf5fb] font-display text-[11px] font-bold text-[#007db6]">{initials(member.name)}</span>
                              <div>
                                <p className="font-bold text-[#12242f]">{member.name}</p>
                                <p className="text-[11px] text-[#7a8894]">{member.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="hidden px-4 py-3.5 md:table-cell">
                            {member.role === "System Admin" ? (
                              <Badge tone="navy">{member.role}</Badge>
                            ) : (
                              <select
                                value={member.role}
                                onChange={(e) => updateStaffRole(member.id, e.target.value as AdminStaff["role"])}
                                className="rounded-lg border border-[#d5dde3] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#12242f]"
                              >
                                <option value="Operations Manager">Operations Manager</option>
                                <option value="Compliance Officer">Compliance Officer</option>
                                <option value="Branch Manager">Branch Manager</option>
                                <option value="Support Specialist">Support Specialist</option>
                              </select>
                            )}
                          </td>
                          <td className="hidden px-4 py-3.5 text-[#51606c] lg:table-cell">{member.branch}</td>
                          <td className="hidden px-4 py-3.5 text-[#51606c] sm:table-cell">{member.lastActive}</td>
                          <td className="px-4 py-3.5"><Badge tone={member.status === "Online" ? "green" : member.status === "Away" ? "amber" : "gray"}>{member.status}</Badge></td>
                          <td className="px-5 py-3.5 text-right">
                            {member.role === "System Admin" ? <Badge tone="navy">Protected</Badge> : (
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingStaffId(editingStaffId === member.id ? null : member.id)}
                                  aria-expanded={editingStaffId === member.id}
                                  className="rounded-full border border-[#cdd7de] px-3 py-1.5 text-[10.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                                >
                                  Permissions
                                </button>
                                <button
                                  type="button"
                                  onClick={() => resetStaffPassword(member.id)}
                                  className="rounded-full border border-[#cdd7de] px-3 py-1.5 text-[10.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                                >
                                  {member.password ? "Reset password" : "Set password"}
                                </button>
                                <button type="button" onClick={() => toggleStaffStatus(member.id)} className={`rounded-full px-3 py-1.5 text-[10.5px] font-bold ${member.status === "Offline" ? "bg-[#e9f7ef] text-[#1e7b45]" : "border border-[#e05252] text-[#b3261e]"}`}>
                                  {member.status === "Offline" ? "Enable" : "Disable"}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredStaff.map((member) => {
                        if (member.role === "System Admin" || editingStaffId !== member.id) return null;
                        const current =
                          member.permissions ??
                          DEFAULT_PERMS_BY_ROLE[member.role as Exclude<AdminStaff["role"], "System Admin">] ??
                          [];
                        return (
                          <tr key={`${member.id}-perms`} className="bg-[#fbfcfd]">
                            <td colSpan={6} className="px-5 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#51606c]">
                                  Console sections for {member.name}
                                </p>
                                <p className="text-[10.5px] text-[#7a8894]">
                                  Changing the role keeps the sections chosen here. Disabling an admin ends their session.
                                </p>
                              </div>
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {LIMITED_ADMIN_PERMISSIONS.map((perm) => {
                                  const checked = current.includes(perm.id);
                                  return (
                                    <button
                                      key={perm.id}
                                      type="button"
                                      onClick={() => toggleStaffPermission(member.id, perm.id)}
                                      aria-pressed={checked}
                                      className={`rounded-full px-3 py-1 text-[10.5px] font-bold transition-colors ${
                                        checked
                                          ? "bg-[#001b2c] text-white hover:bg-[#0b3450]"
                                          : "border border-[#d5dde3] bg-white text-[#51606c] hover:border-[#007db6] hover:text-[#007db6]"
                                      }`}
                                    >
                                      {perm.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {section === "audit" && (
              <>
                <SectionHeader
                  title="Audit log"
                  sub={`${filteredAudit.length} events · every administrative decision in this console is recorded here`}
                  action={
                    <button
                      type="button"
                      onClick={exportAuditCsv}
                      className="rounded-full border border-[#007db6] bg-white px-4 py-1.5 text-[11px] font-bold text-[#007db6] transition-colors hover:bg-[#eaf5fb]"
                    >
                      Export CSV
                    </button>
                  }
                />

                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {(["all", "info", "warning", "critical"] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setAuditSeverityFilter(sev)}
                      className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-bold capitalize transition-colors ${
                        auditSeverityFilter === sev
                          ? "bg-[#011a29] text-white"
                          : "border border-[#d5dde3] bg-white text-[#51606c] hover:border-[#007db6] hover:text-[#007db6]"
                      }`}
                    >
                      {sev === "all" ? `All (${audit.length})` : `${sev} (${audit.filter((e) => e.severity === sev).length})`}
                    </button>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                        <th className="px-5 py-3">Time</th>
                        <th className="hidden px-4 py-3 md:table-cell">Actor</th>
                        <th className="px-4 py-3">Event</th>
                        <th className="hidden px-4 py-3 lg:table-cell">Severity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f3f6]">
                      {filteredAudit.map((e) => (
                        <tr key={e.id} className="align-top transition-colors hover:bg-[#f7fbfe]">
                          <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-[#51606c]">{e.time}</td>
                          <td className="hidden whitespace-nowrap px-4 py-3.5 font-semibold text-[#3c4c58] md:table-cell">
                            {e.actor}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-[#12242f]">{e.action}</p>
                            <p className="mt-0.5 max-w-xl text-[11.5px] leading-snug text-[#7a8894]">{e.detail}</p>
                          </td>
                          <td className="hidden px-4 py-3.5 lg:table-cell">
                            <Badge tone={e.severity === "critical" ? "red" : e.severity === "warning" ? "amber" : "gray"}>
                              {e.severity}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                      {filteredAudit.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-5 py-10 text-center text-[#7a8894]">
                            No audit entries match the current filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {section === "accounts" && (
              <>
                <SectionHeader
                  title="Accounts on the core"
                  sub={`${filteredAccounts.length} accounts · open accounts on a custom date and inject dated ledger activity`}
                  action={
                    <button
                      type="button"
                      onClick={() => setShowCreateAccount(true)}
                      className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white hover:bg-[#00608c]"
                    >
                      + Open account
                    </button>
                  }
                />

                {showCreateAccount && (
                  <div className="mb-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="font-display text-[15px] font-bold text-[#12242f]">Open a backdated account</h3>
                    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                      <label className="text-[11.5px] font-semibold text-[#51606c]">Account name
                        <input type="text" value={newAccount.name} onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })} placeholder="e.g. Treasury Reserve" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">Account type
                        <select value={newAccount.kind} onChange={(e) => setNewAccount({ ...newAccount, kind: e.target.value as AccountRecord["kind"] })} className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15">
                          <option value="deposit">Deposit</option><option value="credit">Credit</option><option value="loan">Loan</option>
                        </select>
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">Initial balance
                        <input type="number" min="0" step="0.01" value={newAccount.balance} onChange={(e) => setNewAccount({ ...newAccount, balance: e.target.value })} placeholder="25000.00" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">Opened date
                        <input type="date" value={newAccount.openedDate} onChange={(e) => setNewAccount({ ...newAccount, openedDate: e.target.value })} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">Account owner
                        <input type="text" value={newAccount.owner} onChange={(e) => setNewAccount({ ...newAccount, owner: e.target.value })} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                      </label>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={createBackdatedAccount} className="rounded-full bg-[#007db6] px-5 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-[#00608c]">Open account</button>
                      <button type="button" onClick={() => setShowCreateAccount(false)} className="rounded-full border border-[#cdd7de] px-5 py-2 text-[11.5px] font-bold text-[#51606c] transition-colors hover:border-[#007db6] hover:text-[#007db6]">Cancel</button>
                    </div>
                  </div>
                )}

                <div className="mb-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-[15px] font-bold text-[#12242f]">Ledger history generator</h3>
                        <Badge tone="navy">Super Admin · up to 5 years</Badge>
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#7a8894]">
                        Inject up to 5 years of daily, weekly, or monthly transactions (never before an account's opening date).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: "30D", years: 0 },
                        { label: "1Y", years: 1 },
                        { label: "3Y", years: 3 },
                        { label: "5Y", years: 5 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => applyHistoryPreset(p.years)}
                          className="rounded-full border border-[#d5dde3] bg-[#f7f9fa] px-3 py-1 text-[11px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:bg-[#eaf5fb] hover:text-[#007db6]"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 grid items-end gap-3 md:grid-cols-2 xl:grid-cols-6">
                    <label className="text-[11.5px] font-semibold text-[#51606c]">
                      Customer
                      <select
                        value={historyTargetCustomer}
                        onChange={(e) => {
                          setHistoryTargetCustomer(e.target.value);
                          setHistoryTargetAccount("all");
                          setHistoryConfirmed(false);
                        }}
                        className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15"
                      >
                        <option value="all">All customers</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.id})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">
                      Target account
                      <select
                        value={historyTargetAccount}
                        onChange={(e) => {
                          setHistoryTargetAccount(e.target.value);
                          setHistoryConfirmed(false);
                        }}
                        className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15"
                      >
                        <option value="all">
                          {historyTargetCustomer === "all" ? "All eligible accounts" : "All of this customer’s accounts"}
                        </option>
                        {adminAccounts
                          .filter((a) => {
                            if (historyTargetCustomer === "all") return true;
                            const owner = customers.find((c) => c.id === historyTargetCustomer);
                            if (!owner) return false;
                            if (a.customerId) return a.customerId === owner.id;
                            if (a.ownerEmail) return a.ownerEmail.trim().toLowerCase() === owner.email.trim().toLowerCase();
                            return a.entityName?.trim().toLowerCase() === owner.name.trim().toLowerCase();
                          })
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.shortName} ({a.mask})
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">Start date
                      <input type="date" value={historyStart} onChange={(e) => setHistoryStart(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">End date
                      <input type="date" value={historyEnd} onChange={(e) => setHistoryEnd(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">Cadence
                      <select value={historyCadence} onChange={(e) => setHistoryCadence(e.target.value as typeof historyCadence)} className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15">
                        <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>
                      </select>
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">Events per period
                      <input type="number" min={1} max={5} value={historyPerPeriod} onChange={(e) => setHistoryPerPeriod(Math.max(1, Math.min(5, Number(e.target.value))))} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                    </label>
                    <button
                      type="button"
                      onClick={generateBackdatedHistory}
                      disabled={!isSuperAdmin}
                      className="h-[38px] rounded-full bg-[#007db6] px-4 text-[11.5px] font-bold text-white transition-colors hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {historyConfirmed ? "Confirm — generate" : "Generate history"}
                    </button>
                  </div>
                  <div className="mt-3 grid items-end gap-3 border-t border-[#eef2f5] pt-3 md:grid-cols-2 xl:grid-cols-4">
                    <label className="text-[11.5px] font-semibold text-[#51606c]">Optional Wire Amount ($)
                      <input type="text" placeholder="e.g. 1882000.00" value={historyWireAmount} onChange={(e) => setHistoryWireAmount(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">Optional Wire Date
                      <input type="date" value={historyWireDate} onChange={(e) => setHistoryWireDate(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                    </label>
                    <label className="text-[11.5px] font-semibold text-[#51606c]">Target Available Balance ($)
                      <input type="text" placeholder="e.g. 2722281.09" value={historyTargetBalance} onChange={(e) => setHistoryTargetBalance(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none focus:ring-2 focus:ring-[#007db6]/15" />
                    </label>
                    <label className="flex h-[38px] cursor-pointer items-center gap-2 text-[12px] font-medium text-[#3c4c58]">
                      <input type="checkbox" checked={historyReplaceExisting} onChange={(e) => setHistoryReplaceExisting(e.target.checked)} className="h-4 w-4 rounded border-[#cdd7de] text-[#007db6] focus:ring-[#007db6]" />
                      Replace existing history
                    </label>
                  </div>
                </div>

                <div className="mb-6 grid gap-4 sm:grid-cols-3">
                  <StatCard label="Deposit balances" value={formatCurrency(totalDeposits)} sub={`${adminAccounts.filter((a) => a.kind === "deposit").length} deposit accounts`} icon={<LandmarkIcon className="h-4.5 w-4.5" />} />
                  <StatCard label="Credit balances" value={formatCurrency(totalCredit)} sub={`${adminAccounts.filter((a) => a.kind === "credit").length} credit lines & cards`} icon={<TrendingUpIcon className="h-4.5 w-4.5" />} />
                  <StatCard label="Loan balances" value={formatCurrency(totalLoans)} sub={`${adminAccounts.filter((a) => a.kind === "loan").length} active loans`} icon={<ShieldIcon className="h-4.5 w-4.5" />} />
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {(["all", "deposit", "credit", "loan"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setAccountKindFilter(kind)}
                      className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-bold capitalize transition-colors ${
                        accountKindFilter === kind
                          ? "bg-[#011a29] text-white"
                          : "border border-[#d5dde3] bg-white text-[#51606c] hover:border-[#007db6] hover:text-[#007db6]"
                      }`}
                    >
                      {kind === "all" ? `All (${adminAccounts.length})` : `${kind} (${adminAccounts.filter((a) => a.kind === kind).length})`}
                    </button>
                  ))}
                </div>

                {adjustingAccount && (
                  <div className="mb-6 rounded-xl border border-[#007db6]/30 bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <h3 className="font-display text-[15px] font-bold text-[#12242f]">
                      Adjust balance · {adjustingAccount.name} ({adjustingAccount.mask})
                    </h3>
                    <p className="mt-1 text-[11.5px] text-[#7a8894]">
                      Current balance: {formatCurrency(adjustingAccount.balance)} · Adjustment posts immediately to the ledger and Customer Dashboard.
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Direction
                        <select value={adjustDirection} onChange={(e) => setAdjustDirection(e.target.value as "credit" | "debit")} className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px]">
                          <option value="credit">Credit (+)</option>
                          <option value="debit">Debit (-)</option>
                        </select>
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Amount ($)
                        <input type="number" min="0.01" step="0.01" value={adjustAmount} onChange={(e) => setAdjustAmount(e.target.value)} placeholder="250.00" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px]" />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Reason / memo
                        <input type="text" value={adjustMemo} onChange={(e) => setAdjustMemo(e.target.value)} placeholder="Fee waiver or manual posting" className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px]" />
                      </label>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={submitBalanceAdjustment} className="rounded-full bg-[#007db6] px-5 py-2 text-[11.5px] font-bold text-white hover:bg-[#00608c]">
                        Post adjustment
                      </button>
                      <button type="button" onClick={() => setAdjustingAccount(null)} className="rounded-full border border-[#cdd7de] px-5 py-2 text-[11.5px] font-bold text-[#51606c]">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-[#e2e7ec] bg-white">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                        <th className="px-5 py-3">Account</th>
                        <th className="px-4 py-3">Owner</th>
                        <th className="px-4 py-3">Opened</th>
                        <th className="px-4 py-3 text-right">Balance</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f3f6]">
                      {filteredAccounts.map((a) => (
                        <tr key={a.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-5 py-3.5">
                            <p className="font-bold">{a.name}</p>
                            <p className="text-[11px] text-[#7a8894]">{a.mask}</p>
                          </td>
                          <td className="px-4 py-3.5">{a.entityName ?? a.subtitle ?? "—"}</td>
                          <td className="px-4 py-3.5">{a.openedDate ?? "Original account"}</td>
                          <td className="px-4 py-3.5 text-right font-bold tabular-nums">{formatCurrency(a.balance)}</td>
                          <td className="px-4 py-3.5">
                            <Badge tone={a.status === "Active" ? "green" : "red"}>{a.status}</Badge>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustingAccount(a);
                                  setAdjustAmount("");
                                  setAdjustMemo("");
                                }}
                                className="rounded-full border border-[#cdd7de] px-3 py-1 text-[10.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                              >
                                Adjust
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleAccountStatus(a.id)}
                                className={`rounded-full px-3 py-1 text-[10.5px] font-bold transition-colors ${
                                  a.status === "Active"
                                    ? "bg-[#fdecec] text-[#b3261e] hover:bg-[#fbdcdc]"
                                    : "bg-[#e9f7ef] text-[#1e7b45] hover:bg-[#d8f0e0]"
                                }`}
                              >
                                {a.status === "Active" ? "Freeze" : "Reopen"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live Ledger Transactions Table */}
                <div className="mt-8 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="font-display text-[15px] font-bold text-[#12242f]">Core ledger transactions</h3>
                      <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                        Showing {Math.min(50, filteredTransactions.length)} of {filteredTransactions.length} transactions · synced with Customer Dashboard
                      </p>
                    </div>
                    <select
                      value={ledgerAccountFilter}
                      onChange={(e) => setLedgerAccountFilter(e.target.value)}
                      className="rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#12242f]"
                    >
                      <option value="all">All accounts</option>
                      {adminAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.mask})
                        </option>
                      ))}
                    </select>
                  </div>

                  {editingTx && isSuperAdmin && (
                    <div className="mt-4 rounded-xl border border-[#007db6]/30 bg-[#f7fbfe] p-4">
                      <h4 className="font-display text-[13.5px] font-bold text-[#12242f]">
                        Edit transaction · {editingTx.reference}
                      </h4>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <label className="text-[11px] font-semibold text-[#51606c]">
                          Date
                          <input
                            type="date"
                            value={editingTx.date}
                            onChange={(e) => setEditingTx({ ...editingTx, date: e.target.value })}
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#51606c]">
                          Merchant / Description
                          <input
                            type="text"
                            value={editingTx.merchant}
                            onChange={(e) => setEditingTx({ ...editingTx, merchant: e.target.value })}
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#51606c]">
                          Amount (+ credit, - debit)
                          <input
                            type="number"
                            step="0.01"
                            value={editingTx.amount}
                            onChange={(e) => setEditingTx({ ...editingTx, amount: Number(e.target.value) })}
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#51606c]">
                          Category
                          <input
                            type="text"
                            value={editingTx.category}
                            onChange={(e) => setEditingTx({ ...editingTx, category: e.target.value })}
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#51606c]">
                          Memo
                          <input
                            type="text"
                            value={editingTx.memo ?? ""}
                            onChange={(e) => setEditingTx({ ...editingTx, memo: e.target.value })}
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#51606c]">
                          Status
                          <select
                            value={editingTx.status}
                            onChange={(e) => setEditingTx({ ...editingTx, status: e.target.value as TransactionItem["status"] })}
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-1.5 text-[12.5px]"
                          >
                            <option value="Posted">Posted</option>
                            <option value="Pending">Pending</option>
                          </select>
                        </label>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button type="button" onClick={saveEditedTransaction} className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white hover:bg-[#00608c]">
                          Save changes
                        </button>
                        <button type="button" onClick={() => setEditingTx(null)} className="rounded-full border border-[#cdd7de] bg-white px-4 py-1.5 text-[11px] font-bold text-[#51606c]">
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-[12.5px]">
                      <thead>
                        <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-4 py-2.5">Merchant / Memo</th>
                          <th className="hidden px-4 py-2.5 md:table-cell">Account</th>
                          <th className="hidden px-4 py-2.5 sm:table-cell">Method</th>
                          <th className="px-4 py-2.5 text-right">Amount</th>
                          {isSuperAdmin && <th className="px-4 py-2.5 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f3f6]">
                        {filteredTransactions.slice(0, 50).map((tx) => {
                          const acc = adminAccounts.find((a) => a.id === tx.accountId);
                          return (
                            <tr key={tx.id} className="hover:bg-[#f7fbfe]">
                              <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#51606c]">{tx.date}</td>
                              <td className="px-4 py-3">
                                <p className="font-bold text-[#12242f]">{tx.merchant}</p>
                                <p className="text-[11px] text-[#7a8894]">{tx.memo ?? tx.category} · {tx.reference}</p>
                              </td>
                              <td className="hidden px-4 py-3 text-[#51606c] md:table-cell">
                                {acc ? `${acc.shortName} ${acc.mask}` : tx.accountId}
                              </td>
                              <td className="hidden px-4 py-3 sm:table-cell">
                                <Badge tone="gray">{tx.method}</Badge>
                              </td>
                              <td className={`whitespace-nowrap px-4 py-3 text-right font-display font-bold tabular-nums ${tx.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"}`}>
                                {tx.amount >= 0 ? "+" : ""}
                                {formatCurrency(tx.amount)}
                              </td>
                              {isSuperAdmin && (
                                <td className="whitespace-nowrap px-4 py-3 text-right">
                                  <div className="flex justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setEditingTx({ ...tx })}
                                      className="rounded-full border border-[#cdd7de] px-2.5 py-1 text-[10.5px] font-bold text-[#3c4c58] hover:border-[#007db6] hover:text-[#007db6]"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteTransaction(tx)}
                                      className="rounded-full bg-[#fdecec] px-2.5 py-1 text-[10.5px] font-bold text-[#b3261e] hover:bg-[#fbdcdc]"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                        {filteredTransactions.length === 0 && (
                          <tr>
                            <td colSpan={isSuperAdmin ? 6 : 5} className="px-4 py-8 text-center text-[#7a8894]">
                              No ledger transactions match the current filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {section === "external-accounts" && isSuperAdmin && (
              <>
                <SectionHeader
                  title="Linked External Bank Accounts"
                  sub={`${filteredExternalLinks.length} of ${externalLinks.length} external ACH account links · Super Admin manual approval, revocation & account inspection`}
                  action={
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowAddExternalLink((v) => !v)}
                        className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                      >
                        {showAddExternalLink ? "Close form" : "+ Link external account"}
                      </button>
                      {(["all", "Active", "Revoked"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setExternalStatusFilter(st)}
                          className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold transition-colors ${
                            externalStatusFilter === st
                              ? "bg-[#001b2c] text-white"
                              : "bg-white text-[#51606c] ring-1 ring-[#d5dde3] hover:text-[#007db6]"
                          }`}
                        >
                          {st === "all"
                            ? `All (${externalLinks.length})`
                            : st === "Active"
                              ? `Approved (${externalLinks.filter((x) => x.status === "Active").length})`
                              : `Revoked (${externalLinks.filter((x) => x.status === "Revoked").length})`}
                        </button>
                      ))}
                    </div>
                  }
                />

                <div className="mb-6 grid gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Total external links"
                    value={String(externalLinks.length)}
                    sub="linked customer institutions"
                    icon={<LandmarkIcon className="h-4.5 w-4.5" />}
                  />
                  <StatCard
                    label="Approved & active"
                    value={String(externalLinks.filter((x) => x.status === "Active").length)}
                    sub="enabled for Add Funds & Transfers"
                    icon={<TransferIcon className="h-4.5 w-4.5" />}
                  />
                  <StatCard
                    label="Revoked links"
                    value={String(externalLinks.filter((x) => x.status === "Revoked").length)}
                    sub="blocked from ACH funding & transfers"
                    icon={<ShieldIcon className="h-4.5 w-4.5" />}
                  />
                </div>

                {showAddExternalLink && (
                  <div className="mb-6 rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-[15px] font-bold text-[#12242f]">
                          Link &amp; approve external bank account for customer
                        </h3>
                        <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                          Accounts added here are immediately approved (`Active`) and available in the customer's Transfers &amp; Settings.
                        </p>
                      </div>
                      <Badge tone="navy">Super Admin</Badge>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Customer relationship
                        <select
                          value={newExternalLink.customerId}
                          onChange={(e) => {
                            const cid = e.target.value;
                            const found = customers.find((c) => c.id === cid);
                            setNewExternalLink((prev) => ({
                              ...prev,
                              customerId: cid,
                              accountHolder: prev.accountHolder || found?.name || "",
                            }));
                          }}
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none"
                        >
                          <option value="">{customers.length === 0 ? "No customers yet" : "Select a customer…"}</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.id})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        External bank / institution
                        <input
                          type="text"
                          value={newExternalLink.bank}
                          onChange={(e) => setNewExternalLink({ ...newExternalLink, bank: e.target.value })}
                          placeholder="e.g. JPMorgan Chase Bank"
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none"
                        />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Account holder name
                        <input
                          type="text"
                          value={newExternalLink.accountHolder}
                          onChange={(e) => setNewExternalLink({ ...newExternalLink, accountHolder: e.target.value })}
                          placeholder="Account holder full name"
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none"
                        />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        9-digit ABA routing number
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={9}
                          value={newExternalLink.routingNumber}
                          onChange={(e) =>
                            setNewExternalLink({
                              ...newExternalLink,
                              routingNumber: e.target.value.replace(/\D/g, "").slice(0, 9),
                            })
                          }
                          placeholder="021000021"
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 font-mono text-[13px] focus:border-[#007db6] focus:outline-none"
                        />
                      </label>
                      <label className="text-[11.5px] font-semibold text-[#51606c]">
                        Full external account number
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={17}
                          value={newExternalLink.accountNumber}
                          onChange={(e) =>
                            setNewExternalLink({
                              ...newExternalLink,
                              accountNumber: e.target.value.replace(/\D/g, "").slice(0, 17),
                            })
                          }
                          placeholder="Enter account number"
                          className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 font-mono text-[13px] focus:border-[#007db6] focus:outline-none"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11.5px] font-semibold text-[#51606c]">
                          Account type
                          <select
                            value={newExternalLink.accountType}
                            onChange={(e) =>
                              setNewExternalLink({
                                ...newExternalLink,
                                accountType: e.target.value as "Checking" | "Savings",
                              })
                            }
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] bg-white px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none"
                          >
                            <option value="Checking">Checking</option>
                            <option value="Savings">Savings</option>
                          </select>
                        </label>
                        <label className="text-[11.5px] font-semibold text-[#51606c]">
                          Nickname
                          <input
                            type="text"
                            value={newExternalLink.nickname}
                            onChange={(e) => setNewExternalLink({ ...newExternalLink, nickname: e.target.value })}
                            placeholder="Optional"
                            className="mt-1 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none"
                          />
                        </label>
                      </div>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={createExternalAccountAdmin}
                        className="rounded-full bg-[#007db6] px-5 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-[#00608c]"
                      >
                        Link &amp; approve account
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddExternalLink(false)}
                        className="rounded-full border border-[#cdd7de] px-5 py-2 text-[11.5px] font-bold text-[#51606c]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                        <th className="px-5 py-3">Institution &amp; Nickname</th>
                        <th className="px-4 py-3">Customer / Holder</th>
                        <th className="px-4 py-3">ABA Routing</th>
                        <th className="px-4 py-3">Account Details</th>
                        <th className="hidden px-4 py-3 lg:table-cell">Linked / Reviewed</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Super Admin Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f3f6]">
                      {filteredExternalLinks.map((ext) => {
                        const ownerName = ext.customerName || ext.accountHolder || customers[0]?.name || "Account Holder";
                        const ownerSub =
                          ext.customerEmail || ext.customerId || "Unlinked · assign an owner";
                        return (
                          <tr key={ext.id} className="transition-colors hover:bg-[#f7fbfe]">
                            <td className="px-5 py-3.5">
                              <p className="font-bold text-[#12242f]">{ext.bank}</p>
                              <p className="text-[11px] text-[#7a8894]">
                                {ext.nickname ? `Nickname: ${ext.nickname} · ` : ""}
                                ID: <span className="font-mono">{ext.id}</span>
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-[#12242f]">{ext.accountHolder}</p>
                              <p className="text-[11px] text-[#7a8894]">
                                {ownerName !== ext.accountHolder ? `${ownerName} · ` : ""}
                                {ownerSub}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[12px] font-bold text-[#12242f]">
                              {ext.routingNumber}
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-[#12242f]">
                                {ext.accountType} ·{" "}
                                <span className="font-mono">
                                  {ext.accountNumber ? ext.accountNumber : `•••• ${ext.last4}`}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#7a8894]">
                                Ending in •••• {ext.last4}
                                {ext.accountNumber ? " · Full acct on file" : ""}
                              </p>
                            </td>
                            <td className="hidden px-4 py-3.5 text-[11.5px] text-[#51606c] lg:table-cell">
                              <p>
                                {ext.linkedAt
                                  ? new Date(ext.linkedAt).toLocaleDateString("en-US", {
                                      month: "short",
                                      day: "2-digit",
                                      year: "numeric",
                                    })
                                  : "Verified on file"}
                              </p>
                              {ext.reviewedBy && (
                                <p className="text-[10.5px] text-[#7a8894]">By {ext.reviewedBy}</p>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              {ext.status === "Active" ? (
                                <Badge tone="green">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#2fae66]" />
                                  Approved
                                </Badge>
                              ) : (
                                <div>
                                  <Badge tone="red">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#e05252]" />
                                    Revoked
                                  </Badge>
                                  {ext.revokeReason && (
                                    <p className="mt-1 max-w-[180px] truncate text-[10.5px] text-[#b3261e]" title={ext.revokeReason}>
                                      {ext.revokeReason}
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedExternalLink(ext)}
                                  className="rounded-full border border-[#cdd7de] px-3 py-1 text-[10.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                                >
                                  Inspect
                                </button>
                                {ext.status !== "Active" ? (
                                  <button
                                    type="button"
                                    onClick={() => approveExternalAccountAdmin(ext)}
                                    className="rounded-full bg-[#e9f7ef] px-3 py-1 text-[10.5px] font-bold text-[#1e7b45] transition-colors hover:bg-[#d8f0e0]"
                                  >
                                    Approve
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRevokingExternalLink(ext);
                                      setRevokeReasonInput(ext.revokeReason ?? "");
                                    }}
                                    className="rounded-full bg-[#fdecec] px-3 py-1 text-[10.5px] font-bold text-[#b3261e] transition-colors hover:bg-[#fbdcdc]"
                                  >
                                    Revoke
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteExternalAccountAdmin(ext)}
                                  className="rounded-full border border-[#f0c4c2] px-2.5 py-1 text-[10.5px] font-bold text-[#b3261e] transition-colors hover:bg-[#fdecec]"
                                >
                                  Remove
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredExternalLinks.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-[#7a8894]">
                            {externalLinks.length === 0
                              ? "No external bank accounts have been linked yet. Customers can link accounts in Settings, or Super Admin can click “+ Link external account” above."
                              : "No linked external accounts match your current search or filter."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            </>
            )}
            </div>
          </main>

          <footer className="mt-auto border-t border-[#dfe5ea] bg-white">
            <div className="mx-auto flex min-h-[56px] w-full max-w-[1400px] flex-col items-start justify-center gap-2 px-4 text-[10.5px] sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldIcon className="h-3.5 w-3.5 text-[#007db6]" /> Member FDIC
                </span>
                <span className="inline-flex items-center gap-2">
                  <EqualHousingMark className="h-5 w-5" /> Equal Housing Lender
                </span>
                <span>Routing 122 238 200</span>
              </div>
              <p className="text-[#8a97a1]">
                © 2026 Banc of California · Internal Operations Console
              </p>
            </div>
          </footer>
        </div>
      </div>

      {/* Customer detail modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#001b2c]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf5fb] font-display text-[14px] font-bold text-[#007db6]">
                  {initials(selectedCustomer.name)}
                </span>
                <div>
                  <h3 className="font-display text-[17px] font-bold text-[#12242f]">{selectedCustomer.name}</h3>
                  <p className="text-[11.5px] text-[#7a8894]">
                    {selectedCustomer.id} · Customer since {selectedCustomer.since}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close"
                className="rounded-full p-1.5 text-[#7a8894] transition-colors hover:bg-[#f2f5f8]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3.5 text-[12.5px]">
              {[
                ["Segment", selectedCustomer.segment],
                ["Email", selectedCustomer.email],
                ["Phone", selectedCustomer.phone],
                ["Location", selectedCustomer.city],
                ["Accounts", String(selectedCustomer.accounts)],
                ["Relationship balance", formatCurrency(selectedCustomer.balance)],
                ["KYC status", selectedCustomer.kyc],
                ["Access status", selectedCustomer.status],
                [
                  "Transfers",
                  selectedCustomer.transferStatus === "Restricted" ? "Paused by admin" : "Active",
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">{k}</dt>
                  <dd className="mt-0.5 font-semibold text-[#12242f]">{v}</dd>
                </div>
              ))}
            </dl>

            {isSuperAdmin && (
              <div className="mt-5 rounded-xl border border-[#e2e7ec] bg-[#f8fafc] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#007db6]">
                    Linked External Accounts
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(null);
                      navigate(adminHref("external-accounts"));
                    }}
                    className="text-[11px] font-bold text-[#007db6] hover:underline"
                  >
                    Manage all →
                  </button>
                </div>
                {(() => {
                  const custExternal = externalLinks.filter((ext) => {
                    if (ext.customerId && ext.customerId === selectedCustomer.id) return true;
                    if (ext.customerEmail && ext.customerEmail.toLowerCase() === selectedCustomer.email.toLowerCase()) return true;
                    if (!ext.customerId && customers[0]?.id === selectedCustomer.id) return true;
                    return ext.accountHolder.toLowerCase() === selectedCustomer.name.toLowerCase();
                  });
                  if (custExternal.length === 0) {
                    return (
                      <p className="mt-2 text-[12px] text-[#7a8894]">
                        No linked external bank accounts on file for {selectedCustomer.name}.
                      </p>
                    );
                  }
                  return (
                    <ul className="mt-2.5 divide-y divide-[#e6ecf0]">
                      {custExternal.map((ext) => (
                        <li key={ext.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px]">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#12242f]">
                                {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank}
                              </span>
                              <Badge tone={ext.status === "Active" ? "green" : "red"}>
                                {ext.status === "Active" ? "Approved" : "Revoked"}
                              </Badge>
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-[#51606c]">
                              {ext.accountType} · {ext.accountNumber ? ext.accountNumber : `•••• ${ext.last4}`} · ABA {ext.routingNumber}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomer(null);
                                setSelectedExternalLink(ext);
                              }}
                              className="rounded-full border border-[#cdd7de] bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#3c4c58] hover:border-[#007db6] hover:text-[#007db6]"
                            >
                              Details
                            </button>
                            {ext.status !== "Active" ? (
                              <button
                                type="button"
                                onClick={() => approveExternalAccountAdmin(ext)}
                                className="rounded-full bg-[#e9f7ef] px-2.5 py-1 text-[10.5px] font-bold text-[#1e7b45] hover:bg-[#d8f0e0]"
                              >
                                Approve
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokingExternalLink(ext);
                                  setRevokeReasonInput(ext.revokeReason ?? "");
                                }}
                                className="rounded-full bg-[#fdecec] px-2.5 py-1 text-[10.5px] font-bold text-[#b3261e] hover:bg-[#fbdcdc]"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>
            )}

            {isSuperAdmin && (
              <form onSubmit={changeCustomerPassword} className="mt-5 rounded-xl border border-[#e2e7ec] bg-[#f8fafc] p-4">
                <h4 className="text-sm font-bold text-[#12242f]">Change customer password</h4>
                <p className="mt-1 text-xs text-[#647580]">
                  Set a new password of at least {MIN_PASSWORD_LENGTH} characters. It cannot start or end with a space.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#3c4c58]">
                    New password
                    <input type="password" autoComplete="new-password" value={customerPassword} onChange={(e) => setCustomerPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-[#cdd7de] bg-white px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-[#3c4c58]">
                    Confirm password
                    <input type="password" autoComplete="new-password" value={confirmCustomerPassword} onChange={(e) => setConfirmCustomerPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-[#cdd7de] bg-white px-3 py-2 text-sm" />
                  </label>
                </div>
                {customerPasswordError && <p role="alert" className="mt-2 text-xs text-[#b3261e]">{customerPasswordError}</p>}
                <button type="submit" className="mt-3 rounded-full bg-[#001b2c] px-4 py-2 text-xs font-bold text-white hover:bg-[#007db6]">Update password</button>
              </form>
            )}

            <div className="mt-5 rounded-xl border border-[#e2e7ec] bg-[#f8fafc] p-3 text-[11px] leading-relaxed text-[#51606c]">
              <p className="font-bold text-[#12242f]">Two different holds</p>
              <p className="mt-1">
                <strong className="text-[#b3261e]">Block sign-in</strong> stops the customer reaching online banking at
                all. <strong className="text-[#8a5a13]">Pause transfers</strong> keeps balances and card use working but
                refuses every outgoing payment, and shows the customer the message you write.
              </p>
            </div>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.setItem(
                      "boc-active-customer",
                      JSON.stringify({
                        id: selectedCustomer.id,
                        name: selectedCustomer.name,
                        email: selectedCustomer.email,
                      }),
                    );
                  } catch {
                    /* ignore */
                  }
                  setSelectedCustomer(null);
                  navigate("#/dashboard");
                }}
                className="inline-flex items-center justify-center rounded-full bg-[#001b2c] px-5 py-2.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#007db6]"
              >
                Open user dashboard
              </button>
              <button
                type="button"
                onClick={() => openTransferRestriction(selectedCustomer)}
                className={`flex-1 rounded-full border py-2.5 text-[11.5px] font-bold transition-colors ${
                  selectedCustomer.transferStatus === "Restricted"
                    ? "border-[#1e7b45] bg-[#e9f7ef] text-[#1e7b45] hover:bg-[#d8f0e0]"
                    : "border-[#e0b26a] bg-[#fdf6e8] text-[#8a5a13] hover:bg-[#faedd2]"
                }`}
              >
                {selectedCustomer.transferStatus === "Restricted" ? "Resume transfers" : "Pause transfers…"}
              </button>
              <button
                type="button"
                onClick={() => toggleCustomerStatus(selectedCustomer.id)}
                className={`flex-1 rounded-full py-2.5 text-[11.5px] font-bold transition-colors ${
                  selectedCustomer.status === "Active"
                    ? "bg-[#b3261e] text-white hover:bg-[#8f1d17]"
                    : "bg-[#1e7b45] text-white hover:bg-[#176338]"
                }`}
              >
                {selectedCustomer.status === "Active" ? "Block sign-in" : "Restore sign-in"}
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => openCustomerDeletion(selectedCustomer)}
                  className="rounded-full border border-[#e7b9b5] bg-[#fdf2f1] px-4 py-2.5 text-[11.5px] font-bold text-[#b3261e] transition-colors hover:bg-[#fbe3e1]"
                >
                  Delete customer…
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-[11.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete customer: the dialog lists every record that will be destroyed */}
      {deleteTarget && deletePlan && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-[#001b2c]/70 p-4 backdrop-blur-[1px]"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-customer-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#b3261e]">
                  Permanent deletion · Super Admin
                </p>
                <h3 id="delete-customer-title" className="mt-1 font-display text-[17px] font-bold text-[#12242f]">
                  Delete {deletePlan.name}?
                </h3>
                <p className="mt-1 text-[11.5px] text-[#647580]">
                  This removes the customer record and everything attached to it. It cannot be undone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close"
                className="rounded-full p-1.5 text-[#7a8894] transition-colors hover:bg-[#f2f5f8]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#e7b9b5] bg-[#fdf2f1] p-4">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#b3261e]">Will be deleted</p>
              <ul className="mt-2 space-y-1 text-[12px] text-[#3c4c58]">
                {[
                  ["Customer profile", 1],
                  ["Accounts", deletePlan.accounts],
                  ["Transactions", deletePlan.transactions],
                  ["Cards", deletePlan.cards],
                  ["External account links", deletePlan.externalLinks],
                  ["Support messages", deletePlan.messages],
                  ["Transfer PIN", deletePlan.transferPin ? 1 : 0],
                ]
                  .filter(([, count]) => Number(count) > 0)
                  .map(([label, count]) => (
                    <li key={String(label)} className="flex justify-between gap-3">
                      <span>{label}</span>
                      <span className="font-semibold text-[#12242f]">
                        {label === "Transfer PIN" ? "removed" : count}
                      </span>
                    </li>
                  ))}
              </ul>
              <p className="mt-2 text-[11px] text-[#647580]">
                {deletePlan.customerId} · {describeRemoval(deletePlan)}
              </p>
            </div>

            <label className="mt-4 block text-xs font-semibold text-[#3c4c58]">
              Type <span className="font-mono font-bold text-[#b3261e]">DELETE</span> to confirm
              <input
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  setDeleteError("");
                }}
                aria-label="Type DELETE to confirm"
                placeholder="DELETE"
                className="mt-1 w-full rounded-lg border border-[#cdd7de] bg-white px-3 py-2 text-sm"
              />
            </label>
            {deleteError && (
              <p role="alert" className="mt-2 text-xs text-[#b3261e]">
                {deleteError}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={confirmCustomerDeletion}
                disabled={deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                className="flex-1 rounded-full bg-[#b3261e] py-2.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#8f1d17] disabled:cursor-not-allowed disabled:bg-[#d9a5a1]"
              >
                Delete {deletePlan.name} permanently
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-[11.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer hold dialog: the message here is shown verbatim to the customer */}
      {restrictionTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#001b2c]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setRestrictionTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-hold-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#007db6]">
                  Administrative hold · Outgoing transfers
                </p>
                <h3 id="transfer-hold-title" className="mt-1 font-display text-[17px] font-bold text-[#12242f]">
                  {restrictionTarget.transferStatus === "Restricted"
                    ? `Resume transfers for ${restrictionTarget.name}`
                    : `Pause transfers for ${restrictionTarget.name}`}
                </h3>
                <p className="mt-1 text-[11.5px] text-[#647580]">
                  {restrictionTarget.id} · {restrictionTarget.email}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setRestrictionTarget(null)}
                className="rounded-full p-1.5 text-[#7a8894] hover:bg-[#f2f5f8] hover:text-[#12242f]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {restrictionTarget.transferStatus === "Restricted" ? (
              <>
                <p className="mt-4 rounded-lg bg-[#fdf6e8] p-3 text-[12px] leading-relaxed text-[#7a5310]">
                  Transfers are currently paused. The customer sees this message:
                </p>
                <p className="mt-2 rounded-lg border border-[#e6ecf0] bg-[#f8fafc] p-3 text-[12.5px] font-semibold text-[#12242f]">
                  “{restrictionTarget.transferRestrictionReason || DEFAULT_TRANSFER_RESTRICTION_MESSAGE}”
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRestrictionTarget(null)}
                    className="rounded-full border border-[#cdd7de] px-4 py-2 text-[11.5px] font-bold text-[#3c4c58] hover:border-[#007db6] hover:text-[#007db6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => saveTransferRestriction(false)}
                    className="rounded-full bg-[#1e7b45] px-4 py-2 text-[11.5px] font-bold text-white hover:bg-[#176338]"
                  >
                    Resume transfers
                  </button>
                </div>
              </>
            ) : (
              <>
                <label
                  htmlFor="transfer-hold-reason"
                  className="mt-4 block text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6770]"
                >
                  Message the customer will see
                </label>
                <textarea
                  id="transfer-hold-reason"
                  value={restrictionReason}
                  onChange={(e) => {
                    setRestrictionReason(e.target.value);
                    setRestrictionError("");
                  }}
                  rows={4}
                  aria-invalid={Boolean(restrictionError)}
                  aria-describedby={restrictionError ? "transfer-hold-error" : "transfer-hold-help"}
                  className="mt-1.5 w-full rounded-lg border border-[#cdd7de] bg-white px-3 py-2 text-[12.5px] leading-relaxed text-[#12242f] outline-none focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/15"
                />
                <p id="transfer-hold-help" className="mt-1.5 text-[11px] text-[#647580]">
                  Shown on the dashboard and wherever they try to transfer, pay a bill, send a wire or use Zelle.
                  {restrictionTarget.transferRestrictionReason ? "" : " Edit it to say what the customer should do next."}
                </p>
                {restrictionError && (
                  <p id="transfer-hold-error" role="alert" className="mt-2 text-[11.5px] font-semibold text-[#b3261e]">
                    {restrictionError}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRestrictionTarget(null)}
                    className="rounded-full border border-[#cdd7de] px-4 py-2 text-[11.5px] font-bold text-[#3c4c58] hover:border-[#007db6] hover:text-[#007db6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => saveTransferRestriction(true)}
                    className="rounded-full bg-[#b3261e] px-4 py-2 text-[11.5px] font-bold text-white hover:bg-[#8f1d17]"
                  >
                    Pause transfers
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* External Linked Account detail modal (Super Admin) */}
      {selectedExternalLink && isSuperAdmin && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-[#001b2c]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedExternalLink(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#007db6]">
                  Super Admin · External Account Inspection
                </p>
                <h3 className="mt-1 font-display text-[18px] font-bold text-[#12242f]">
                  {selectedExternalLink.bank}
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                  Link ID: <span className="font-mono">{selectedExternalLink.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExternalLink(null)}
                aria-label="Close"
                className="rounded-full p-1.5 text-[#7a8894] transition-colors hover:bg-[#f2f5f8]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-[#e2e7ec] bg-[#f8fafc] px-4 py-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                  Current Link Status
                </p>
                <p className="mt-0.5 text-[13px] font-bold text-[#12242f]">
                  {selectedExternalLink.status === "Active"
                    ? "Approved & Verified (ACH Enabled)"
                    : "Revoked (ACH Transfers Blocked)"}
                </p>
              </div>
              <Badge tone={selectedExternalLink.status === "Active" ? "green" : "red"}>
                {selectedExternalLink.status === "Active" ? "Approved" : "Revoked"}
              </Badge>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3.5 text-[12.5px]">
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Institution</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">{selectedExternalLink.bank}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Nickname</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">{selectedExternalLink.nickname || "None"}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Account Holder</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">{selectedExternalLink.accountHolder}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Account Type</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">{selectedExternalLink.accountType}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">ABA Routing Number</dt>
                <dd className="mt-0.5 font-mono font-bold text-[#12242f]">{selectedExternalLink.routingNumber}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Account Number</dt>
                <dd className="mt-0.5 font-mono font-bold text-[#12242f]">
                  {selectedExternalLink.accountNumber
                    ? selectedExternalLink.accountNumber
                    : `•••• ${selectedExternalLink.last4} (masked)`}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Customer Profile</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">
                  {selectedExternalLink.customerName || customers[0]?.name || selectedExternalLink.accountHolder}
                  {selectedExternalLink.customerId ? ` (${selectedExternalLink.customerId})` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Customer Email</dt>
                <dd className="mt-0.5 truncate font-semibold text-[#12242f]">
                  {selectedExternalLink.customerEmail || customers[0]?.email || "On file"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Linked Date</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">
                  {selectedExternalLink.linkedAt
                    ? new Date(selectedExternalLink.linkedAt).toLocaleString("en-US")
                    : "Recorded on file"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Last Reviewed By</dt>
                <dd className="mt-0.5 font-semibold text-[#12242f]">
                  {selectedExternalLink.reviewedBy || "Auto-verified on link"}
                </dd>
              </div>
            </dl>

            {selectedExternalLink.status === "Revoked" && selectedExternalLink.revokeReason && (
              <div className="mt-4 rounded-xl border border-[#f0c4c2] bg-[#fdecec] px-4 py-3 text-[12px] text-[#991b1b]">
                <strong className="font-bold">Revocation reason:</strong> {selectedExternalLink.revokeReason}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              {selectedExternalLink.status !== "Active" ? (
                <button
                  type="button"
                  onClick={() => approveExternalAccountAdmin(selectedExternalLink)}
                  className="flex-1 rounded-full bg-[#1e7b45] py-2.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#176338]"
                >
                  Approve &amp; Activate Link
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRevokingExternalLink(selectedExternalLink);
                    setRevokeReasonInput(selectedExternalLink.revokeReason ?? "");
                  }}
                  className="flex-1 rounded-full bg-[#b3261e] py-2.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#8f1d17]"
                >
                  Revoke External Link
                </button>
              )}
              <button
                type="button"
                onClick={() => deleteExternalAccountAdmin(selectedExternalLink)}
                className="rounded-full border border-[#f0c4c2] px-4 py-2.5 text-[11.5px] font-bold text-[#b3261e] transition-colors hover:bg-[#fdecec]"
              >
                Remove
              </button>
              <button
                type="button"
                onClick={() => setSelectedExternalLink(null)}
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-[11.5px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Revoke External Account modal */}
      {revokingExternalLink && isSuperAdmin && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#001b2c]/70 p-4 backdrop-blur-[1px]"
          onClick={() => setRevokingExternalLink(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#b3261e]">
              Super Admin · Manual Revocation
            </p>
            <h3 className="mt-1 font-display text-[17px] font-bold text-[#12242f]">
              Revoke {revokingExternalLink.bank} (•••• {revokingExternalLink.last4})?
            </h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#51606c]">
              Revoking this external account immediately disables inbound funding (<strong>Add Funds</strong>) and outbound ACH transfers for{" "}
              <strong className="text-[#12242f]">{revokingExternalLink.accountHolder}</strong> until re-approved by a Super Admin.
            </p>
            <label className="mt-4 block text-[11.5px] font-semibold text-[#3c4c58]">
              Revocation reason (shown in audit log &amp; customer settings)
              <input
                type="text"
                value={revokeReasonInput}
                onChange={(e) => setRevokeReasonInput(e.target.value)}
                placeholder="e.g. Compliance review / ACH return R01"
                className="mt-1.5 block w-full rounded-lg border border-[#d5dde3] px-3 py-2 text-[13px] focus:border-[#007db6] focus:outline-none"
              />
            </label>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={confirmRevokeExternalAccountAdmin}
                className="flex-1 rounded-full bg-[#b3261e] py-2.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#8f1d17]"
              >
                Confirm Revoke
              </button>
              <button
                type="button"
                onClick={() => setRevokingExternalLink(null)}
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-[11.5px] font-bold text-[#3c4c58]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminToast toast={toast} />
    </div>
  );
}

/* ============================ Overview section ============================ */

function OverviewSection({
  customerCount,
  totalDeposits,
  transactionCount,
  adminAccounts,
  adminTransactions,
  pendingCount,
  approvals,
  audit,
  isSuperAdmin,
  externalLinks,
  onInspectExternal,
  onApproveExternal,
  onRevokeExternal,
  onGoExternal,
  onDecide,
  onGoApprovals,
  onGoAudit,
}: {
  customerCount: number;
  totalDeposits: number;
  transactionCount: number;
  adminAccounts: AccountRecord[];
  adminTransactions: TransactionItem[];
  pendingCount: number;
  approvals: PendingBusinessApproval[];
  audit: AuditEntry[];
  isSuperAdmin: boolean;
  externalLinks: LinkedExternalAccount[];
  onInspectExternal: (ext: LinkedExternalAccount) => void;
  onApproveExternal: (ext: LinkedExternalAccount) => void;
  onRevokeExternal: (ext: LinkedExternalAccount) => void;
  onGoExternal: () => void;
  onDecide: (id: string, d: "approved" | "rejected") => void;
  onGoApprovals: () => void;
  onGoAudit: () => void;
}) {
  const pending = approvals.filter((a) => a.status === "pending");

  const depositTrend = useMemo(() => {
    const depositIds = new Set(adminAccounts.filter((a) => a.kind === "deposit").map((a) => a.id));
    if (depositIds.size === 0) return [];
    const now = new Date();
    const months: { key: string; label: string; endTs: number }[] = [];
    for (let offset = 11; offset >= 0; offset--) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset + 1, 0, 23, 59, 59));
      const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = start.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
      months.push({ key, label, endTs: end.getTime() });
    }
    const depositTxs = adminTransactions.filter((t) => depositIds.has(t.accountId));
    if (depositTxs.length === 0 && totalDeposits === 0) return [];

    return months.map((m, idx) => {
      if (idx === months.length - 1) {
        return { month: m.label, deposits: Math.max(0, Math.round(totalDeposits * 100) / 100) };
      }
      const afterSum = depositTxs
        .filter((t) => parseLedgerTimestamp(t.date) > m.endTs)
        .reduce((s, t) => s + t.amount, 0);
      const historicalBal = Math.max(0, Math.round((totalDeposits - afterSum) * 100) / 100);
      return { month: m.label, deposits: historicalBal };
    });
  }, [adminAccounts, adminTransactions, totalDeposits]);

  const weeklyVolume = useMemo(() => {
    if (adminTransactions.length === 0) return [];
    const now = new Date();
    const buckets: { iso: string; day: string; count: number; volume: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
      const iso = d.toISOString().slice(0, 10);
      const day = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
      buckets.push({ iso, day, count: 0, volume: 0 });
    }
    const map = new Map(buckets.map((b) => [b.iso, b]));
    for (const tx of adminTransactions) {
      const ts = parseLedgerTimestamp(tx.date);
      if (!ts) continue;
      const iso = new Date(ts).toISOString().slice(0, 10);
      const bucket = map.get(iso);
      if (!bucket) continue;
      bucket.count += 1;
      bucket.volume = Math.round((bucket.volume + Math.abs(tx.amount)) * 100) / 100;
    }
    return buckets.map(({ day, count, volume }) => ({ day, count, volume }));
  }, [adminTransactions]);

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total customers"
          value={customerCount.toLocaleString()}
          sub={customerCount === 0 ? "no customers created yet" : "active customer profiles"}
          icon={<UsersIcon className="h-4.5 w-4.5" />}
        />
        <StatCard
          label="Total deposits"
          value={formatCurrency(totalDeposits)}
          sub="across all deposit products"
          icon={<LandmarkIcon className="h-4.5 w-4.5" />}
        />
        <StatCard
          label="Ledger transactions"
          value={transactionCount.toLocaleString()}
          sub="recorded on the core"
          icon={<TransferIcon className="h-4.5 w-4.5" />}
        />
        <StatCard
          label="Pending approvals"
          value={String(pendingCount)}
          sub={pendingCount > 0 ? "wires, ACH & Positive Pay" : "queue is clear"}
          icon={<AlertTriangleIcon className="h-4.5 w-4.5" />}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-[15px] font-bold text-[#12242f]">Deposit growth</h3>
              <p className="text-[11.5px] text-[#7a8894]">Total deposits · last 12 months</p>
            </div>
            <Badge tone={totalDeposits > 0 ? "green" : "gray"}>
              {totalDeposits > 0 ? "Live core balances" : "Awaiting deposits"}
            </Badge>
          </div>
          <div className="mt-4">
            <AreaChart data={depositTrend} format={(v) => formatCurrency(v)} />
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
          <h3 className="font-display text-[15px] font-bold text-[#12242f]">Transaction volume</h3>
          <p className="text-[11.5px] text-[#7a8894]">Transactions per day · last 7 days</p>
          <VolumeBars data={weeklyVolume} />
        </div>
      </div>

      {/* Queue + activity */}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[15px] font-bold text-[#12242f]">Needs your review</h3>
            <button type="button" onClick={onGoApprovals} className="text-[11.5px] font-bold text-[#007db6] hover:underline">
              Open approvals queue →
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {pending.length === 0 && (
              <p className="rounded-lg bg-[#f4fbf7] px-4 py-3.5 text-[12.5px] font-semibold text-[#1e7b45]">
                All wire & ACH approvals are decided. Positive Pay items may still be waiting in the queue.
              </p>
            )}
            {pending.map((a) => (
              <div key={a.id} className="rounded-lg border border-[#e8eef3] bg-[#fbfcfd] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Badge tone="navy">{a.type}</Badge>
                    <p className="mt-2 text-[13px] font-bold text-[#12242f]">{a.title}</p>
                    <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                      {a.initiatedBy} · {a.dueDate}
                    </p>
                  </div>
                  <p className="font-display text-[15px] font-bold tabular-nums text-[#12242f]">
                    {formatCurrency(a.amount)}
                  </p>
                </div>
                <div className="mt-3.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onDecide(a.id, "approved")}
                    className="flex-1 rounded-full bg-[#007db6] py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c]"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecide(a.id, "rejected")}
                    className="rounded-full border border-[#e05252] px-4 py-1.5 text-[11px] font-bold text-[#b3261e] transition-colors hover:bg-[#fdecec]"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[15px] font-bold text-[#12242f]">Recent activity</h3>
            <button type="button" onClick={onGoAudit} className="text-[11.5px] font-bold text-[#007db6] hover:underline">
              View audit log →
            </button>
          </div>
          <ul className="mt-4 divide-y divide-[#f0f3f6]">
            {audit.slice(0, 5).map((e) => (
              <li key={e.id} className="flex gap-3 py-3">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    e.severity === "critical" ? "bg-[#e05252]" : e.severity === "warning" ? "bg-[#e0a400]" : "bg-[#007db6]"
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-[#12242f]">
                    {e.action}
                    <span className="ml-2 font-medium text-[#8a97a1]">{e.time}</span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[#7a8894]">{e.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {isSuperAdmin && (
        <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-[15px] font-bold text-[#12242f]">
                Linked external bank accounts
              </h3>
              <Badge tone="navy">Super Admin</Badge>
            </div>
            <button
              type="button"
              onClick={onGoExternal}
              className="text-[11.5px] font-bold text-[#007db6] hover:underline"
            >
              Manage all external links ({externalLinks.length}) →
            </button>
          </div>
          {externalLinks.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-[#7a8894]">
              No customer external bank accounts are linked right now. Open <strong>External Links</strong> to link an external account or review incoming customer connections.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#eef1f4] bg-[#f7f9fa] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">
                    <th className="px-4 py-2.5">Institution</th>
                    <th className="px-4 py-2.5">Account Holder</th>
                    <th className="px-4 py-2.5">ABA Routing</th>
                    <th className="px-4 py-2.5">Account #</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f3f6]">
                  {externalLinks.slice(0, 6).map((ext) => (
                    <tr key={ext.id} className="hover:bg-[#f7fbfe]">
                      <td className="px-4 py-3 font-bold text-[#12242f]">
                        {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank}
                      </td>
                      <td className="px-4 py-3 text-[#3c4c58]">{ext.accountHolder}</td>
                      <td className="px-4 py-3 font-mono font-bold text-[#12242f]">{ext.routingNumber}</td>
                      <td className="px-4 py-3 font-mono text-[#12242f]">
                        {ext.accountType} · {ext.accountNumber ? ext.accountNumber : `•••• ${ext.last4}`}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={ext.status === "Active" ? "green" : "red"}>
                          {ext.status === "Active" ? "Approved" : "Revoked"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectExternal(ext)}
                            className="rounded-full border border-[#cdd7de] px-3 py-1 text-[10.5px] font-bold text-[#3c4c58] hover:border-[#007db6] hover:text-[#007db6]"
                          >
                            Inspect
                          </button>
                          {ext.status !== "Active" ? (
                            <button
                              type="button"
                              onClick={() => onApproveExternal(ext)}
                              className="rounded-full bg-[#e9f7ef] px-3 py-1 text-[10.5px] font-bold text-[#1e7b45] hover:bg-[#d8f0e0]"
                            >
                              Approve
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRevokeExternal(ext)}
                              className="rounded-full bg-[#fdecec] px-3 py-1 text-[10.5px] font-bold text-[#b3261e] hover:bg-[#fbdcdc]"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
