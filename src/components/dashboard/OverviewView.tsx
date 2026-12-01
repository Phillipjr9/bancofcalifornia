import { useEffect, useMemo, useState } from "react";
import {
  formatCurrency,
  INITIAL_BUSINESS_APPROVALS,
  INITIAL_POSITIVE_PAY,
  type AccountRecord,
  type PendingBusinessApproval,
  type PositivePayException,
  type TransactionItem,
} from "../../data/dashboardData";
import {
  formatLedgerDateLabel,
  resolveActiveCustomer,
  resolveSessionLocationLabel,
  type ActiveCustomerIdentity,
} from "../../lib/activeCustomer";
import { getCachedStateValue } from "../../lib/dbSync";
import {
  EXTERNAL_ACCOUNTS_KEY,
  getLinkedExternalAccounts,
  type LinkedExternalAccount,
} from "../../lib/externalAccounts";
import type { DashboardSection } from "../../lib/router";
import { ArrowRight, CheckCircleIcon } from "../icons";
import {
  AlertTriangleIcon,
  LandmarkIcon,
  SendIcon,
  TransferIcon,
  UploadIcon,
  ZapBoltIcon,
} from "./DashboardIcons";
import { ChatIcon } from "../icons";
import { loadSecureMessages, SECURE_MESSAGES_KEY, type SecureMessage } from "./MessagesDrawer";
import type { ActionModalKind } from "./TransferModal";

function accountRealSvg(id: AccountRecord["id"]): string {
  switch (id) {
    case "checking":
      return "/real/BancEdge-CC-Icon-v1-tight.svg";
    case "savings":
      return "/real/growth-navy.svg";
    case "cd":
      return "/real/funds-navy.svg";
    case "mortgage":
      return "/real/Business-Banking-Icon-tight.svg";
    case "business-checking":
      return "/real/Small-Business-Banking-Icon-tight.svg";
    case "business-savings":
      return "/real/Business-Banking-Icon-tight.svg";
    case "business-card":
      return "/real/BancEdge-CC-Icon-v1-tight.svg";
    case "business-credit":
      return "/real/Commercial-Banking-Icon-tight.svg";
    case "commercial-loan":
      return "/real/Commercial-Banking-Icon-tight.svg";
    default:
      return "/real/funds-navy.svg";
  }
}

function rowMetric(acc: AccountRecord): { label: string; value: number } {
  if (acc.kind === "loan") return { label: "Remaining principal", value: acc.balance };
  if (acc.id === "business-card") return { label: "Current balance", value: acc.balance };
  if (acc.kind === "credit") return { label: "Available credit", value: acc.available };
  if (acc.id === "cd") return { label: "Current value", value: acc.balance };
  return { label: "Available", value: acc.available };
}

export function OverviewView({
  accounts,
  transactions,
  onSelectAccount,
  onOpenModal,
  onOpenMessages,
}: {
  accounts: AccountRecord[];
  transactions: TransactionItem[];
  onSelectAccount: (section: DashboardSection) => void;
  onOpenModal: (m: ActionModalKind) => void;
  onOpenMessages: () => void;
}) {
  const now = new Date();
  const todayLabel = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const signInTime = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  const byId = (id: AccountRecord["id"]) => accounts.find((a) => a.id === id);
  const [railOpen, setRailOpen] = useState(true);
  const [activeCustomer, setActiveCustomer] = useState<ActiveCustomerIdentity>(() =>
    resolveActiveCustomer(),
  );
  const [linkedExternalAccounts, setLinkedExternalAccounts] = useState<LinkedExternalAccount[]>(() =>
    getLinkedExternalAccounts(),
  );
  const [secureMessages, setSecureMessages] = useState<SecureMessage[]>(() => loadSecureMessages());
  const [pendingExceptionsCount, setPendingExceptionsCount] = useState<number>(() =>
    getCachedStateValue<PositivePayException[]>("banc-admin:exceptions-v2", INITIAL_POSITIVE_PAY).filter(
      (e) => e.decision === "pending",
    ).length,
  );
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(() =>
    getCachedStateValue<PendingBusinessApproval[]>("banc-admin:approvals-v2", INITIAL_BUSINESS_APPROVALS).filter(
      (a) => a.status === "pending",
    ).length,
  );

  useEffect(() => {
    const refreshAll = () => {
      setLinkedExternalAccounts(getLinkedExternalAccounts());
      setActiveCustomer(resolveActiveCustomer());
      setSecureMessages(loadSecureMessages());
      setPendingExceptionsCount(
        getCachedStateValue<PositivePayException[]>("banc-admin:exceptions-v2", INITIAL_POSITIVE_PAY).filter(
          (e) => e.decision === "pending",
        ).length,
      );
      setPendingApprovalsCount(
        getCachedStateValue<PendingBusinessApproval[]>(
          "banc-admin:approvals-v2",
          INITIAL_BUSINESS_APPROVALS,
        ).filter((a) => a.status === "pending").length,
      );
    };
    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === EXTERNAL_ACCOUNTS_KEY ||
        event.key === SECURE_MESSAGES_KEY ||
        event.key === "banc-admin:exceptions-v2" ||
        event.key === "banc-admin:approvals-v2" ||
        event.key === "boc-active-customer" ||
        event.key === "banc-admin:customers-v2"
      ) {
        refreshAll();
      }
    };
    window.addEventListener("boc-external-accounts-updated", refreshAll);
    window.addEventListener("boc-db-hydrated", refreshAll);
    window.addEventListener("boc-profile-updated", refreshAll);
    window.addEventListener("boc-messages-updated", refreshAll);
    window.addEventListener("boc-treasury-updated", refreshAll);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("boc-external-accounts-updated", refreshAll);
      window.removeEventListener("boc-db-hydrated", refreshAll);
      window.removeEventListener("boc-profile-updated", refreshAll);
      window.removeEventListener("boc-messages-updated", refreshAll);
      window.removeEventListener("boc-treasury-updated", refreshAll);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const [justOpened, setJustOpened] = useState<{
    productName: string;
    section: string;
    firstName: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem("boc-demo-just-opened");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { productName: string; section: string; firstName: string; ts: number };
      return Date.now() - parsed.ts < 24 * 60 * 60 * 1000 ? parsed : null;
    } catch {
      return null;
    }
  });

  const dismissJustOpened = () => {
    try {
      localStorage.removeItem("boc-demo-just-opened");
    } catch {
      /* ignore */
    }
    setJustOpened(null);
  };

  const personalDeposits = accounts
    .filter((a) => a.group === "personal" && a.kind === "deposit" && a.id !== "cd")
    .reduce((s, a) => s + a.available, 0);
  const businessDeposits = accounts
    .filter((a) => a.group === "business" && a.kind === "deposit")
    .reduce((s, a) => s + a.available, 0);

  const spending = useMemo(() => {
    const accountIds = new Set(accounts.map((a) => a.id));
    const map = new Map<string, number>();
    for (const t of transactions) {
      if ((accountIds.size > 0 && !accountIds.has(t.accountId)) || t.amount >= 0) continue;
      map.set(t.category, (map.get(t.category) ?? 0) + Math.abs(t.amount));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [transactions, accounts]);
  const spendTotal = spending.reduce((s, [, v]) => s + v, 0) || 1;
  const spendColors = ["#007db6", "#30bced", "#516f82", "#e0a400", "#7f95a5"];
  const recentTransactions = useMemo(() => {
    const parseTime = (dateStr: string): number => {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr;
      const ts = Date.parse(iso);
      return Number.isNaN(ts) ? 0 : ts;
    };
    return [...transactions]
      .filter((t) => accounts.length === 0 || accounts.some((a) => a.id === t.accountId))
      .sort((a, b) => {
        if (a.status === "Pending" && b.status !== "Pending") return -1;
        if (a.status !== "Pending" && b.status === "Pending") return 1;
        const diff = parseTime(b.date) - parseTime(a.date);
        return diff !== 0 ? diff : b.date.localeCompare(a.date);
      })
      .slice(0, 8);
  }, [transactions, accounts]);

  const groups: {
    title: string;
    pictogram?: string;
    total?: number;
    totalLabel?: string;
    accounts: AccountRecord[];
    badge?: string;
  }[] = [
    {
      title: "Checking & savings",
      pictogram: "/real/Personal-Banking-Pictogram.svg",
      total: personalDeposits,
      totalLabel: "Total available",
      accounts: accounts.filter((a) => a.group === "personal" && a.kind === "deposit" && a.id !== "cd"),
    },
    {
      title: "Certificates",
      accounts: accounts.filter((a) => a.id === "cd"),
    },
    {
      title: "Credit & Cards",
      accounts: accounts.filter((a) => a.group === "personal" && a.kind === "credit"),
    },
    {
      title: "Loans",
      accounts: accounts.filter((a) => a.group === "personal" && a.kind === "loan"),
    },
    {
      title: `Business · ${accounts.find((a) => a.group === "business")?.entityName ?? activeCustomer.name}`,
      pictogram: "/real/Business-Banking-Header-Pictogram.svg",
      total: businessDeposits,
      totalLabel: "Total available",
      badge:
        accounts.some((a) => a.group === "business" && a.kind === "deposit") &&
        pendingExceptionsCount + pendingApprovalsCount > 0
          ? `${pendingExceptionsCount + pendingApprovalsCount} item${
              pendingExceptionsCount + pendingApprovalsCount === 1 ? "" : "s"
            } need review`
          : undefined,
      accounts: accounts.filter((a) => a.group === "business"),
    },
  ].filter((g) => g.accounts.length > 0);

  const suggestedCardBalance = byId("business-card")?.balance ?? 0;
  const primaryDepositAccount =
    accounts.find((a) => a.kind === "deposit" && a.id !== "cd") ??
    accounts.find((a) => a.kind === "deposit") ??
    accounts[0];
  const businessCheckingTarget =
    accounts.find((a) => a.id === "business-checking") ??
    accounts.find((a) => a.group === "business" && a.kind === "deposit");

  const quickActions = [
    { label: "Transfer", icon: TransferIcon, onClick: () => onOpenModal({ kind: "transfer" }) },
    {
      label: "Pay a bill",
      icon: SendIcon,
      onClick: () =>
        byId("business-card") && byId("business-checking")
          ? onOpenModal({
              kind: "pay-liability",
              targetId: "business-card",
              fromId: "business-checking",
              suggestedAmount: suggestedCardBalance,
            })
          : onSelectAccount("payments"),
    },
    {
      label: "Deposit a check",
      icon: UploadIcon,
      onClick: () => onOpenModal({ kind: "deposit", accountId: primaryDepositAccount?.id ?? "checking" }),
    },
    {
      label: "Send with Zelle®",
      icon: ZapBoltIcon,
      onClick: () => onOpenModal({ kind: "zelle", accountId: primaryDepositAccount?.id ?? "checking" }),
    },
    { label: "Messages", icon: ChatIcon, onClick: onOpenMessages },
  ];

  return (
    <div className="boc-pop space-y-6">
      {justOpened && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#bfe3c8] bg-[#f4fbf7] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1e7b45] text-white">
              <CheckCircleIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[13.5px] font-bold text-[#12242f]">
                Welcome{justOpened.firstName ? `, ${justOpened.firstName}` : ""} — your {justOpened.productName} is on its way
              </p>
              <p className="text-[11.5px] text-[#51606c]">
                Your application was submitted successfully. Your account dashboard is ready while your welcome kit is prepared.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => {
                dismissJustOpened();
                onSelectAccount(justOpened.section as DashboardSection);
              }}
              className="rounded-full bg-[#1e7b45] px-4 py-2 text-[11px] font-bold text-white transition-colors hover:bg-[#176338]"
            >
              View my account
            </button>
            <button
              type="button"
              onClick={dismissJustOpened}
              className="rounded-full border border-[#cdd7de] bg-white px-4 py-2 text-[11px] font-bold text-[#51606c] transition-colors hover:border-[#1e7b45] hover:text-[#1e7b45]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {/* Greeting + quick actions */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[12px] font-semibold text-[#7a8894]">{todayLabel}</p>
          <h1 className="mt-1 font-display text-[1.7rem] font-bold leading-tight text-[#12242f] sm:text-[2rem]">
            {now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening"},{" "}
            {activeCustomer.name.split(" ")[0] || "Account Holder"}
          </h1>
          <p className="mt-1 text-[13px] text-[#5b6770]">
            Last sign-in: today, {signInTime} · {resolveSessionLocationLabel(activeCustomer.city)} ·{" "}
            <span className="font-semibold text-[#1e7b45]">All accounts secure</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-4">
          {quickActions.map((a) => (
            <button key={a.label} type="button" onClick={a.onClick} className="group flex w-[74px] flex-col items-center gap-2">
              <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#dbe3e9] bg-white p-3.5 text-[#007db6] shadow-[0_1px_3px_rgba(1,26,41,0.08)] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#007db6] group-hover:bg-[#007db6] group-hover:text-white">
                <a.icon className="h-5 w-5" />
              </span>
              <span className="text-center text-[11px] font-semibold leading-tight text-[#51606c] group-hover:text-[#007db6]">
                {a.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Treasury alert */}
      {businessCheckingTarget && pendingExceptionsCount + pendingApprovalsCount > 0 && (
        <button
          type="button"
          onClick={() => onSelectAccount(businessCheckingTarget.id)}
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f3ddb0] bg-[#fff9ec] px-5 py-3.5 text-left transition-colors hover:border-[#e0a400]"
        >
          <span className="flex items-center gap-3 text-[13px] text-[#12242f]">
            <AlertTriangleIcon className="h-5 w-5 shrink-0 text-[#d98e00]" />
            <span>
              <strong className="font-bold">{businessCheckingTarget.shortName}:</strong>{" "}
              {pendingExceptionsCount} Positive Pay exception{pendingExceptionsCount === 1 ? "" : "s"} and{" "}
              {pendingApprovalsCount} payment approval{pendingApprovalsCount === 1 ? "" : "s"} need your review before the 2:00 PM PT cutoff.
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#007db6]">
            Review now <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setRailOpen(!railOpen)}
          aria-pressed={railOpen}
          className="rounded-full border border-[#cdd7de] bg-white px-3.5 py-1.5 text-[11.5px] font-bold text-[#51606c] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
        >
          {railOpen ? "Hide insights panel" : "Show insights panel"}
        </button>
      </div>

      <div className={`grid gap-6 ${railOpen ? "xl:grid-cols-[1.6fr_1fr]" : ""}`}>
        {/* Account groups */}
        <div className="space-y-5">
          {groups.map((group, gi) => (
            <section key={group.title} className="anim-fade-up overflow-hidden rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]" style={{ animationDelay: `${gi * 80}ms` }}>
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef1f4] px-5 py-3.5 sm:px-6">
                <div className="flex items-center gap-3">
                  {group.pictogram && (
                    <img src={group.pictogram} alt="" className="h-7 w-auto object-contain" />
                  )}
                  <h2 className="font-display text-[15px] font-bold text-[#12242f]">{group.title}</h2>
                  {group.badge && (
                    <span className="rounded-full bg-[#fff1e6] px-2.5 py-0.5 text-[10.5px] font-bold text-[#b45309]">
                      {group.badge}
                    </span>
                  )}
                </div>
                {group.total !== undefined && (
                  <p className="text-[12px] font-semibold text-[#7a8894]">
                    {group.totalLabel}{" "}
                    <span className="ml-1 font-display text-[15px] font-bold tabular-nums text-[#12242f]">
                      {formatCurrency(group.total)}
                    </span>
                  </p>
                )}
              </header>
              <ul className="divide-y divide-[#f0f3f6]">
                {group.accounts.map((acc) => {
                  const svgSrc = accountRealSvg(acc.id);
                  const metric = rowMetric(acc);
                  return (
                    <li key={acc.id}>
                      <button
                        type="button"
                        onClick={() => onSelectAccount(acc.id)}
                        className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f2f8fc] sm:px-6"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f0f6fa] p-2 transition-colors group-hover:bg-[#e1eff8]">
                          <img src={svgSrc} alt="" className="h-full w-full object-contain" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-bold text-[#12242f] group-hover:text-[#007db6]">
                            {acc.name}
                          </span>
                          <span className="mt-0.5 block text-[11.5px] text-[#7a8894]">
                            {acc.mask}
                            {acc.apy ? ` · ${acc.apy.toFixed(2)}% APY*` : acc.apr ? ` · ${acc.apr}% APR` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-display text-[15.5px] font-bold tabular-nums text-[#12242f]">
                            {formatCurrency(metric.value)}
                          </span>
                          <span className="block text-[10.5px] font-medium text-[#7a8894]">{metric.label}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[#c3cdd4] transition-all group-hover:translate-x-0.5 group-hover:text-[#007db6]" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {/* Linked External Accounts section */}
          <section className="anim-fade-up overflow-hidden rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef1f4] px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <LandmarkIcon className="h-5 w-5 text-[#007db6]" />
                <h2 className="font-display text-[15px] font-bold text-[#12242f]">
                  Linked External Institutions
                </h2>
                {linkedExternalAccounts.filter((e) => e.status === "Active").length > 0 && (
                  <span className="rounded-full bg-[#e6f4ea] px-2.5 py-0.5 text-[10.5px] font-bold text-[#16794a]">
                    {linkedExternalAccounts.filter((e) => e.status === "Active").length} Verified
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSelectAccount("settings")}
                className="text-[12px] font-bold text-[#007db6] hover:underline"
              >
                + Link External Account
              </button>
            </header>
            {linkedExternalAccounts.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-[#5b6770] sm:px-6">
                <span>
                  Link an external checking or savings account to add funds or transfer money directly.
                </span>
                <button
                  type="button"
                  onClick={() => onSelectAccount("settings")}
                  className="rounded-full border border-[#007db6] px-3.5 py-1.5 text-[11px] font-bold text-[#007db6] transition-colors hover:bg-[#007db6] hover:text-white"
                >
                  Link Account
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#f0f3f6]">
                {linkedExternalAccounts.map((ext) => (
                  <li
                    key={ext.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[13.5px] font-bold text-[#12242f]">
                          {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank}
                        </p>
                        {ext.status === "Revoked" ? (
                          <span className="rounded-xs bg-[#fdecec] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#b3261e]">
                            Revoked
                          </span>
                        ) : (
                          <span className="rounded-xs bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#16794a]">
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
                        {ext.accountHolder} · {ext.accountType} •••• {ext.last4} · ABA {ext.routingNumber}
                      </p>
                      {ext.status === "Revoked" && (
                        <p className="mt-0.5 text-[11px] font-semibold text-[#b3261e]">
                          {ext.revokeReason || "External link revoked by bank operations."}
                        </p>
                      )}
                    </div>
                    {ext.status === "Active" ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenModal({
                              kind: "transfer",
                              defaultFrom: `ext:${ext.id}`,
                            })
                          }
                          className="rounded-full bg-[#007db6] px-3.5 py-1.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#00608c]"
                        >
                          Add Funds
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenModal({
                              kind: "transfer",
                              defaultTo: `ext:${ext.id}`,
                            })
                          }
                          className="rounded-full border border-[#cdd7de] bg-white px-3.5 py-1.5 text-[11.5px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                        >
                          Transfer To
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectAccount("settings")}
                        className="rounded-full border border-[#f0c4c2] bg-[#fdecec] px-3.5 py-1.5 text-[11px] font-bold text-[#b3261e]"
                      >
                        Manage in Settings
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent Transaction History across accounts */}
          <section className="anim-fade-up overflow-hidden rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef1f4] px-5 py-3.5 sm:px-6">
              <div>
                <h2 className="font-display text-[15px] font-bold text-[#12242f]">
                  Recent Transaction History
                </h2>
                <p className="text-[11px] text-[#7a8894]">
                  {transactions.length.toLocaleString()} total ledger entries · click an account to view full searchable history
                </p>
              </div>
              {primaryDepositAccount && (
                <button
                  type="button"
                  onClick={() => onSelectAccount(primaryDepositAccount.id)}
                  className="inline-flex items-center gap-1 text-[12px] font-bold text-[#007db6] hover:underline"
                >
                  Full {primaryDepositAccount.shortName} history <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </header>
            {recentTransactions.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#7a8894] sm:px-6">
                No recent transactions yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#f0f3f6]">
                {recentTransactions.map((tx) => {
                  const txAccount = accounts.find((a) => a.id === tx.accountId);
                  return (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => onSelectAccount(tx.accountId)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#f2f8fc] sm:px-6"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-[#12242f]">
                            {tx.merchant}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#7a8894]">
                            <span>{formatLedgerDateLabel(tx.date)}</span>
                            <span className="text-[#c3cdd4]">·</span>
                            <span>{txAccount ? `${txAccount.shortName} (${txAccount.mask})` : tx.accountId}</span>
                            <span className="text-[#c3cdd4]">·</span>
                            <span>{tx.method}</span>
                            {tx.status === "Pending" && (
                              <span className="rounded-full bg-[#fff8e8] px-2 py-0.5 text-[10px] font-bold text-[#b27b00]">
                                Pending
                              </span>
                            )}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-[13.5px] font-bold tabular-nums ${
                            tx.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"
                          }`}
                        >
                          {formatCurrency(tx.amount, true)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right rail */}
        <div className={`space-y-5 ${railOpen ? "" : "hidden"}`}>
          {/* Secure support inbox */}
          <section className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] font-bold text-[#12242f]">Secure Messages</h2>
              <span className="rounded-full bg-[#007db6] px-2 py-0.5 text-[10px] font-bold text-white">
                {secureMessages.length} {secureMessages.length === 1 ? "msg" : "msgs"}
              </span>
            </div>
            {(() => {
              const latestMsg = secureMessages[secureMessages.length - 1];
              return (
                <div className="mt-3 flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0b3450] font-display text-[12px] font-bold text-white">
                    ST
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-bold text-[#12242f]">
                      {latestMsg?.author ?? "Banc Support Team"}
                    </p>
                    <p className="text-[10.5px] text-[#7a8894]">
                      {latestMsg?.time ?? "Secure servicing inbox"}
                    </p>
                    <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-relaxed text-[#51606c]">
                      {latestMsg?.body ??
                        "Encrypted messaging with your Banc of California servicing team."}
                    </p>
                  </div>
                </div>
              );
            })()}
            <button
              type="button"
              onClick={onOpenMessages}
              className="mt-4 w-full rounded-full border border-[#007db6] py-2.5 text-[12px] font-bold text-[#007db6] transition-colors hover:bg-[#007db6] hover:text-white"
            >
              Open conversation
            </button>
          </section>

          {/* Spending snapshot */}
          <section className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] font-bold text-[#12242f]">
                {accounts.every((a) => a.group === "business") ? "Operating outflows" : "Spending snapshot"}
              </h2>
              <span className="text-[11px] font-semibold text-[#7a8894]">Recent activity</span>
            </div>
            <div className="anim-bar-x mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#eef2f5]">
              {spending.map(([cat, val], i) => (
                <span key={cat} style={{ width: `${(val / spendTotal) * 100}%`, backgroundColor: spendColors[i] }} title={cat} />
              ))}
            </div>
            <ul className="mt-4 space-y-2.5">
              {spending.map(([cat, val], i) => (
                <li key={cat} className="flex items-center justify-between text-[12.5px]">
                  <span className="flex items-center gap-2 font-semibold text-[#12242f]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: spendColors[i] }} />
                    {cat}
                  </span>
                  <span className="font-bold tabular-nums text-[#3c4c58]">{formatCurrency(val)}</span>
                </li>
              ))}
            </ul>
            {primaryDepositAccount && (
              <button
                type="button"
                onClick={() => onSelectAccount(primaryDepositAccount.id)}
                className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-bold text-[#007db6] hover:underline"
              >
                View {primaryDepositAccount.shortName.toLowerCase()} activity <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </section>

          {/* Alerts */}
          <section className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <h2 className="font-display text-[15px] font-bold text-[#12242f]">Alerts</h2>
            <ul className="mt-3 divide-y divide-[#f0f3f6]">
              {(() => {
                const cdAcc = accounts.find((a) => a.id === "cd" || a.name.toLowerCase().includes("cd"));
                const cardAcc = accounts.find(
                  (a) => a.id === "business-card" || a.name.toLowerCase().includes("card"),
                );
                const mortgageAcc = accounts.find(
                  (a) => a.id === "mortgage" || a.name.toLowerCase().includes("mortgage"),
                );
                const cardPts = cardAcc
                  ? Math.round(
                      transactions
                        .filter((t) => t.accountId === cardAcc.id && t.amount < 0)
                        .reduce((s, t) => s + Math.abs(t.amount), 0) * 2,
                    )
                  : 0;
                const activeExtCount = linkedExternalAccounts.filter((e) => e.status === "Active").length;

                const alertItems = [
                  ...(cdAcc
                    ? [
                        {
                          text: `${cdAcc.shortName} (${cdAcc.mask}) — review maturity instructions`,
                          target: cdAcc.id as DashboardSection,
                        },
                      ]
                    : []),
                  ...(cardAcc && cardPts > 0
                    ? [
                        {
                          text: `BancEdge® rewards: ${cardPts.toLocaleString()} pts available`,
                          target: cardAcc.id as DashboardSection,
                        },
                      ]
                    : []),
                  ...(mortgageAcc && mortgageAcc.balance > 0
                    ? [
                        {
                          text: `${mortgageAcc.shortName} (${mortgageAcc.mask}) — balance ${formatCurrency(mortgageAcc.balance)}`,
                          target: mortgageAcc.id as DashboardSection,
                        },
                      ]
                    : []),
                  {
                    text: "Security & multi-device transfer PIN settings",
                    target: "settings" as DashboardSection,
                  },
                  ...(activeExtCount > 0
                    ? [
                        {
                          text: `${activeExtCount} verified external account${
                            activeExtCount === 1 ? "" : "s"
                          } ready for transfers`,
                          target: "settings" as DashboardSection,
                        },
                      ]
                    : []),
                ];
                return alertItems.map((a) => (
                  <li key={a.text}>
                    <button
                      type="button"
                      onClick={() => onSelectAccount(a.target)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-[12.5px] font-semibold text-[#3c4c58] transition-colors hover:text-[#007db6]"
                    >
                      {a.text}
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#c3cdd4]" />
                    </button>
                  </li>
                ));
              })()}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
