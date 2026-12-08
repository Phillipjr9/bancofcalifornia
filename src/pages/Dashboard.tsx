import { useEffect, useMemo, useRef, useState } from "react";
import { DemoBanner } from "../components/auth/AuthChrome";
import { BillPayView } from "../components/dashboard/BillPayView";
import { BusinessCardView } from "../components/dashboard/BusinessCardView";
import { BusinessCheckingView } from "../components/dashboard/BusinessCheckingView";
import { BusinessCreditView } from "../components/dashboard/BusinessCreditView";
import { BusinessSavingsView } from "../components/dashboard/BusinessSavingsView";
import { CommercialLoanView } from "../components/dashboard/CommercialLoanView";
import {
  AwardIcon,
  BellRingIcon,
  ClockIcon,
  FileTextIcon,
  GridIcon,
  HomeLoanIcon,
  LandmarkIcon,
  LogOutIcon,
  RefreshIcon,
  SettingsGearIcon,
  TransferIcon,
  UploadIcon,
} from "../components/dashboard/DashboardIcons";
import {
  countThreadMessages,
  MessagesDrawer,
  SECURE_MESSAGES_KEY,
} from "../components/dashboard/MessagesDrawer";
import { MobileApp } from "../components/dashboard/mobile/MobileApp";
import { OverviewView } from "../components/dashboard/OverviewView";
import { PersonalCdView } from "../components/dashboard/PersonalCdView";
import { PersonalCheckingView } from "../components/dashboard/PersonalCheckingView";
import { PersonalMortgageView } from "../components/dashboard/PersonalMortgageView";
import { PersonalSavingsView } from "../components/dashboard/PersonalSavingsView";
import { SecuritySettingsView } from "../components/dashboard/SecuritySettingsView";
import {
  TransferModal,
  type ActionModalKind,
  type TransferPayload,
} from "../components/dashboard/TransferModal";
import { TransferRestrictionBanner } from "../components/dashboard/TransferRestrictionBanner";
import { AlertTriangleIcon } from "../components/dashboard/DashboardIcons";
import {
  getActiveTransferRestriction,
  transferRestrictionMessage,
  type TransferRestriction,
} from "../lib/accessRestrictions";
import {
  BuildingIcon,
  CardIcon,
  ChatIcon,
  CloseIcon,
  EqualHousingMark,
  MenuIcon,
  PiggyIcon,
  SearchIcon,
  ShieldIcon,
} from "../components/icons";
import {
  formatCurrency,
  type AccountRecord,
  type PendingBusinessApproval,
  type PositivePayException,
  type TransactionItem,
} from "../data/dashboardData";
import { dashboardHref, navigate, type AccountId, type DashboardSection } from "../lib/router";
import {
  accountBelongsToCustomer,
  formatLedgerDateLabel,
  localIsoDate,
  resolveActiveCustomer,
  resolveSessionLocationLabel,
  type ActiveCustomerIdentity,
} from "../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  hydrateFromDatabase,
  removeCachedStateValue,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../lib/dbSync";
import { getActiveLinkedExternalAccounts } from "../lib/externalAccounts";

function accountIcon(acc: Pick<AccountRecord, "id" | "group" | "kind" | "name">, cls = "h-4 w-4") {
  const n = acc.name.toLowerCase();
  if (acc.id === "checking" || (acc.group === "personal" && n.includes("checking"))) return <CardIcon className={cls} />;
  if (acc.id === "savings" || (acc.group === "personal" && n.includes("savings"))) return <PiggyIcon className={cls} />;
  if (acc.id === "cd" || n.includes("cd") || n.includes("certificate")) return <ClockIcon className={cls} />;
  if (acc.id === "mortgage" || n.includes("mortgage")) return <HomeLoanIcon className={cls} />;
  if (acc.id === "business-card" || n.includes("card")) return <AwardIcon className={cls} />;
  if (acc.id === "business-savings" || n.includes("money market")) return <ShieldIcon className={cls} />;
  if (acc.group === "business") return <BuildingIcon className={cls} />;
  return <LandmarkIcon className={cls} />;
}

function renderCustomAccountView(
  account: AccountRecord,
  txs: TransactionItem[],
  onOpenModal: (m: ActionModalKind) => void,
  onExecuteTransfer: (p: TransferPayload) => void,
) {
  const n = account.name.toLowerCase();
  if (account.id === "cd" || n.includes("12-month cd") || n.includes("certificate") || /\bcd\b/.test(n)) {
    return <PersonalCdView account={account} transactions={txs} />;
  }
  if (account.id === "mortgage" || n.includes("mortgage")) {
    return <PersonalMortgageView account={account} transactions={txs} onOpenModal={onOpenModal} />;
  }
  if (account.id === "commercial-loan" || (account.kind === "loan" && account.group === "business")) {
    return <CommercialLoanView account={account} transactions={txs} onOpenModal={onOpenModal} />;
  }
  if (account.id === "business-card" || n.includes("card")) {
    return (
      <BusinessCardView
        account={account}
        transactions={txs}
        onOpenModal={onOpenModal}
        onExecuteTransfer={onExecuteTransfer}
      />
    );
  }
  if (account.id === "business-credit" || (account.kind === "credit" && !n.includes("card"))) {
    return <BusinessCreditView account={account} transactions={txs} onOpenModal={onOpenModal} />;
  }
  if (account.id === "business-savings" || n.includes("money market")) {
    return <BusinessSavingsView account={account} transactions={txs} onOpenModal={onOpenModal} />;
  }
  if (account.id === "savings" || (account.group === "personal" && n.includes("savings"))) {
    return <PersonalSavingsView account={account} transactions={txs} onOpenModal={onOpenModal} />;
  }
  if (account.group === "business") {
    return (
      <BusinessCheckingView
        account={account}
        transactions={txs}
        onOpenModal={onOpenModal}
        onExecuteTransfer={onExecuteTransfer}
      />
    );
  }
  return <PersonalCheckingView account={account} transactions={txs} onOpenModal={onOpenModal} />;
}

const ACCOUNTS_KEY = "boc-accounts-v2";
const TRANSACTIONS_KEY = "boc-transactions-v2";

function loadStored<T>(key: string, fallback: T): T {
  const cached = getCachedStateValue<T>(key, fallback);
  return Array.isArray(cached) ? cached : fallback;
}

type ActiveCustomer = ActiveCustomerIdentity;

function readActiveCustomer(): ActiveCustomer {
  return resolveActiveCustomer();
}

function customerInitials(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z ]/g, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "BC"
  );
}

function isPrimaryProfileRestricted(): boolean {
  try {
    const active = readActiveCustomer();
    const list = getCachedStateValue<{ id?: string; name?: string; email?: string; status?: string }[]>(
      "banc-admin:customers-v2",
      [],
    );
    if (!Array.isArray(list) || list.length === 0) return false;
    const matched = list.find(
      (c) =>
        (active.id && c.id === active.id) ||
        (active.email && c.email?.toLowerCase() === active.email.toLowerCase()) ||
        c.name?.toLowerCase() === active.name.toLowerCase(),
    );
    return matched?.status === "Restricted";
  } catch {
    return false;
  }
}

export function Dashboard({ section }: { section: DashboardSection }) {
  const [activeCustomer, setActiveCustomer] = useState<ActiveCustomer>(() => readActiveCustomer());
  const [isProfileLocked, setIsProfileLocked] = useState<boolean>(() => isPrimaryProfileRestricted());
  const [transferRestriction, setTransferRestriction] = useState<TransferRestriction>(() =>
    getActiveTransferRestriction(),
  );
  const [transferHoldNotice, setTransferHoldNotice] = useState<string | null>(null);
  const [hydratingInitial, setHydratingInitial] = useState<boolean>(() => !hasHydrationAttempted());
  // Counted from the customer's own thread only — another customer's messages never add to it.
  const [messageCount, setMessageCount] = useState<number>(() => countThreadMessages());
  const signInTimeLabel = useMemo(
    () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    [],
  );
  const sessionLocationLabel = useMemo(
    () => resolveSessionLocationLabel(activeCustomer.city),
    [activeCustomer.city],
  );

  const [allAccounts, setAllAccounts] = useState<AccountRecord[]>(() =>
    loadStored(ACCOUNTS_KEY, [] as AccountRecord[]),
  );
  const [allTransactions, setAllTransactions] = useState<TransactionItem[]>(() =>
    loadStored(TRANSACTIONS_KEY, [] as TransactionItem[]),
  );
  const skipInitialAccountsSync = useRef(true);
  const skipInitialTransactionsSync = useRef(true);

  useEffect(() => {
    const syncAll = () => {
      setActiveCustomer(readActiveCustomer());
      setIsProfileLocked(isPrimaryProfileRestricted());
      setTransferRestriction(getActiveTransferRestriction());
      setAllAccounts(loadStored(ACCOUNTS_KEY, [] as AccountRecord[]));
      setAllTransactions(loadStored(TRANSACTIONS_KEY, [] as TransactionItem[]));
      setMessageCount(countThreadMessages());
    };
    const syncMsgs = () => {
      setMessageCount(countThreadMessages());
    };
    if (!hasHydrationAttempted()) {
      void hydrateFromDatabase().finally(() => {
        syncAll();
        setHydratingInitial(false);
      });
    } else {
      setHydratingInitial(false);
    }
    window.addEventListener("storage", syncAll);
    window.addEventListener("focus", syncAll);
    window.addEventListener("boc-db-hydrated", syncAll);
    window.addEventListener("boc-profile-updated", syncAll);
    window.addEventListener("boc-messages-updated", syncMsgs);
    return () => {
      window.removeEventListener("storage", syncAll);
      window.removeEventListener("focus", syncAll);
      window.removeEventListener("boc-db-hydrated", syncAll);
      window.removeEventListener("boc-profile-updated", syncAll);
      window.removeEventListener("boc-messages-updated", syncMsgs);
    };
  }, []);

  useEffect(() => {
    if (skipInitialAccountsSync.current) {
      skipInitialAccountsSync.current = false;
      return;
    }
    if (!hasHydrationAttempted() && allAccounts.length === 0) return;
    const changed = setCachedStateValue(ACCOUNTS_KEY, allAccounts);
    if (changed) {
      syncKeyToDatabase(ACCOUNTS_KEY, allAccounts);
    }
  }, [allAccounts]);

  useEffect(() => {
    if (skipInitialTransactionsSync.current) {
      skipInitialTransactionsSync.current = false;
      return;
    }
    if (!hasHydrationAttempted() && allTransactions.length === 0) return;
    const changed = setCachedStateValue(TRANSACTIONS_KEY, allTransactions);
    if (changed) {
      syncKeyToDatabase(TRANSACTIONS_KEY, allTransactions);
    }
  }, [allTransactions]);

  const accounts = useMemo(
    () => allAccounts.filter((acc) => accountBelongsToCustomer(acc, activeCustomer)),
    [allAccounts, activeCustomer],
  );

  const ownedAccountIds = useMemo(() => new Set(accounts.map((a) => a.id)), [accounts]);

  const transactions = useMemo(
    () => allTransactions.filter((t) => ownedAccountIds.has(t.accountId)),
    [allTransactions, ownedAccountIds],
  );

  const handleSignOut = () => {
    try {
      window.localStorage.removeItem("boc-active-customer");
    } catch {
      /* ignore */
    }
    navigate("#/signin");
  };

  const resetDemoData = () => {
    const remainingAccounts = allAccounts.filter((a) => !ownedAccountIds.has(a.id));
    const remainingTxs = allTransactions.filter((t) => !ownedAccountIds.has(t.accountId));
    if (remainingAccounts.length === 0) {
      removeCachedStateValue(ACCOUNTS_KEY);
      removeCachedStateValue(TRANSACTIONS_KEY);
    } else {
      setCachedStateValue(ACCOUNTS_KEY, remainingAccounts);
      setCachedStateValue(TRANSACTIONS_KEY, remainingTxs);
    }
    syncKeyToDatabase(ACCOUNTS_KEY, remainingAccounts);
    syncKeyToDatabase(TRANSACTIONS_KEY, remainingTxs);
    setAllAccounts(remainingAccounts);
    setAllTransactions(remainingTxs);
    removeCachedStateValue(SECURE_MESSAGES_KEY);
    syncKeyToDatabase(SECURE_MESSAGES_KEY, []);
    setProfileOpen(false);
  };

  const [modal, setModal] = useState<ActionModalKind>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchFocus, setSearchFocus] = useState(false);
  const searchBlurTimer = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (modal) setModal(null);
      else if (messagesOpen) setMessagesOpen(false);
      else if (notifOpen) setNotifOpen(false);
      else if (profileOpen) setProfileOpen(false);
      else if (mobileNavOpen) setMobileNavOpen(false);
      else if (searchFocus) setSearchFocus(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, messagesOpen, notifOpen, profileOpen, mobileNavOpen, searchFocus]);

  const selectSection = (next: DashboardSection) => {
    setMobileNavOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setSearch("");
    navigate(dashboardHref(next));
  };

  const executeTransfer = (payload: TransferPayload) => {
    // Second line of defence: the modal and the bill-pay/deposit flows check the hold
    // themselves, but a hold applied in another tab must never move money either.
    // A frozen source account is refused here too, not only in the modal that opened the flow.
    const sourceAccount = allAccounts.find((a) => a.id === payload.fromId);
    if (sourceAccount && sourceAccount.status === "Frozen" && payload.method !== "Mobile Deposit") {
      setTransferHoldNotice(
        `${sourceAccount.shortName} is frozen by Banc of California and cannot send funds. Call 877-770-BANC (2262) if you did not expect this.`,
      );
      setModal(null);
      return;
    }
    const hold = getActiveTransferRestriction();
    if (hold.restricted && payload.method !== "Mobile Deposit") {
      setTransferRestriction(hold);
      setTransferHoldNotice(transferRestrictionMessage(hold));
      setModal(null);
      return;
    }
    const today = localIsoDate();
    const ref = `BOC-${Math.floor(100000 + Math.random() * 900000)}`;
    const newTxs: TransactionItem[] = [];

    setAllAccounts((prev) => {
      const nextAccounts = prev.map((acc) => {
        if (payload.fromId === acc.id && acc.kind === "credit") {
          return {
            ...acc,
            balance: acc.balance + payload.amount,
            available: Math.max(0, acc.available - payload.amount),
          };
        }
        if (payload.toId === acc.id && acc.kind === "credit") {
          const nextBal = Math.max(0, acc.balance - payload.amount);
          return {
            ...acc,
            balance: nextBal,
            available: Math.max(0, (acc.creditLimit ?? 75000) - nextBal),
          };
        }
        if (payload.toId === acc.id && acc.kind === "loan") {
          const nextPrincipal = Math.max(0, acc.balance - payload.amount);
          return {
            ...acc,
            balance: nextPrincipal,
            available: (acc.originalPrincipal ?? acc.balance) - nextPrincipal,
          };
        }
        if (payload.fromId === acc.id && acc.kind === "deposit") {
          const nextBal = Math.round((acc.balance - payload.amount) * 100) / 100;
          const nextAvail = Math.round((acc.available - payload.amount) * 100) / 100;
          return { ...acc, balance: nextBal, available: nextAvail };
        }
        if (payload.toId === acc.id && acc.kind === "deposit") {
          const nextBal = Math.round((acc.balance + payload.amount) * 100) / 100;
          const nextAvail = Math.round((acc.available + payload.amount) * 100) / 100;
          return { ...acc, balance: nextBal, available: nextAvail };
        }
        return acc;
      });

      const customers = getCachedStateValue<
        { id?: string; name?: string; email?: string; balance?: number; accounts?: number }[]
      >("banc-admin:customers-v2", []);
      if (Array.isArray(customers) && customers.length > 0) {
        const active = readActiveCustomer();
        const ownedNext = nextAccounts.filter((a) => accountBelongsToCustomer(a, active));
        const totalRelationship =
          Math.round(
            ownedNext
              .filter((a) => a.kind === "deposit")
              .reduce((sum, a) => sum + a.balance, 0) * 100,
          ) / 100;
        const updatedCustomers = customers.map((c) => {
          const matches =
            (active.id && c.id === active.id) ||
            (active.email && c.email?.toLowerCase() === active.email.toLowerCase()) ||
            c.name?.toLowerCase() === active.name.toLowerCase();
          return matches ? { ...c, balance: totalRelationship, accounts: ownedNext.length } : c;
        });
        if (setCachedStateValue("banc-admin:customers-v2", updatedCustomers)) {
          syncKeyToDatabase("banc-admin:customers-v2", updatedCustomers);
        }
      }

      return nextAccounts;
    });

    if (payload.fromId !== "external") {
      newTxs.push({
        id: `tx-live-out-${Date.now()}`,
        accountId: payload.fromId,
        date: today,
        merchant: payload.merchantLabel,
        category: payload.method === "Credit Draw" ? "Credit Draw" : "Transfer / Payment",
        method: payload.method,
        amount: -payload.amount,
        status: "Posted",
        reference: ref,
        memo: payload.memo,
      });
    }
    if (payload.toId !== "external") {
      newTxs.push({
        id: `tx-live-in-${Date.now() + 1}`,
        accountId: payload.toId,
        date: today,
        merchant: payload.merchantLabel,
        category:
          payload.method === "Reward Credit"
            ? "Rewards Redemption"
            : payload.method === "Payment"
              ? "Payment / Paydown"
              : "Deposit / Transfer",
        method: payload.method,
        amount: payload.amount,
        status: "Posted",
        reference: ref,
        memo: payload.memo,
      });
    }
    setAllTransactions((prev) => [...newTxs, ...prev]);
  };

  const personalAccounts = accounts.filter((a) => a.group === "personal");
  const businessAccounts = accounts.filter((a) => a.group === "business");
  const primaryDepositId: AccountId =
    accounts.find((a) => a.kind === "deposit" && a.id !== "cd" && !a.name.toLowerCase().includes("cd"))?.id ??
    accounts.find((a) => a.kind === "deposit")?.id ??
    accounts[0]?.id ??
    "checking";
  const primaryBusinessDepositId: AccountId =
    accounts.find((a) => a.group === "business" && a.kind === "deposit" && !a.name.toLowerCase().includes("cd"))?.id ??
    primaryDepositId;

  const businessActionCount = useMemo(() => {
    const approvals = getCachedStateValue<PendingBusinessApproval[]>("banc-admin:approvals-v2", []);
    const exceptions = getCachedStateValue<PositivePayException[]>("banc-admin:exceptions-v2", []);
    const pendingApp = Array.isArray(approvals)
      ? approvals.filter((a) => a.status === "pending").length
      : 0;
    const pendingExc = Array.isArray(exceptions)
      ? exceptions.filter((e) => e.decision === "pending").length
      : 0;
    return pendingApp + pendingExc;
  }, [allAccounts, allTransactions]);

  const visibleNotifications = useMemo(() => {
    const list: { id: string; title: string; desc: string; target: DashboardSection; urgent: boolean }[] = [];
    const approvals = getCachedStateValue<PendingBusinessApproval[]>("banc-admin:approvals-v2", []);
    const exceptions = getCachedStateValue<PositivePayException[]>("banc-admin:exceptions-v2", []);
    const bizCheckAcc = accounts.find(
      (a) => a.id === "business-checking" || (a.group === "business" && a.kind === "deposit"),
    );

    if (bizCheckAcc && Array.isArray(exceptions)) {
      const pendingExc = exceptions.filter((e) => e.decision === "pending");
      if (pendingExc.length > 0) {
        list.push({
          id: "live-pospay",
          title: `Positive Pay: ${pendingExc.length} check exception${pendingExc.length === 1 ? "" : "s"}`,
          desc: `${bizCheckAcc.shortName} ${bizCheckAcc.mask} · review before 2:00 PM PT`,
          target: bizCheckAcc.id,
          urgent: true,
        });
      }
    }
    if (bizCheckAcc && Array.isArray(approvals)) {
      const pendingWires = approvals.filter((a) => a.status === "pending");
      for (const w of pendingWires.slice(0, 2)) {
        list.push({
          id: `live-app-${w.id}`,
          title: `${w.type} pending dual approval (${formatCurrency(w.amount)})`,
          desc: `${w.title} · initiated by ${w.initiatedBy}`,
          target: bizCheckAcc.id,
          urgent: true,
        });
      }
    }
    const cardAcc = accounts.find(
      (a) => a.id === "business-card" || a.name.toLowerCase().includes("card"),
    );
    if (cardAcc) {
      const cardSpend = transactions
        .filter((t) => t.accountId === cardAcc.id && t.amount < 0)
        .reduce((s, t) => s + Math.abs(t.amount), 0);
      const pts = Math.round(cardSpend * 2);
      if (pts > 0) {
        list.push({
          id: "live-rewards",
          title: "BancEdge® rewards available",
          desc: `${pts.toLocaleString()} pts ≈ ${formatCurrency(pts / 100)} statement credit`,
          target: cardAcc.id,
          urgent: false,
        });
      }
    }
    const cdAcc = accounts.find(
      (a) => a.id === "cd" || a.name.toLowerCase().includes("cd"),
    );
    if (cdAcc) {
      let matLabel = cdAcc.maturityDate;
      if (!matLabel && cdAcc.openedDate) {
        const d = new Date(`${cdAcc.openedDate}T12:00:00Z`);
        if (!Number.isNaN(d.getTime())) {
          d.setUTCFullYear(d.getUTCFullYear() + 1);
          matLabel = formatLedgerDateLabel(d.toISOString().slice(0, 10));
        }
      }
      list.push({
        id: "live-cd",
        title: matLabel ? `${cdAcc.shortName} matures ${matLabel}` : `${cdAcc.shortName} (${cdAcc.mask})`,
        desc: `${(cdAcc.apy ?? 4.1).toFixed(2)}% APY · confirm maturity instructions`,
        target: cdAcc.id,
        urgent: false,
      });
    }
    return list;
  }, [accounts, transactions]);

  const getTransactions = (id: AccountId) => transactions.filter((t) => t.accountId === id);
  const transferableDeposits = accounts.filter(
    (a) => a.kind === "deposit" && a.id !== "cd" && !a.name.toLowerCase().includes("cd"),
  );

  const getTransferDefaults = () => {
    const activeDeposit = transferableDeposits.find((a) => a.id === section);
    const from = activeDeposit?.id ?? transferableDeposits[0]?.id ?? primaryDepositId;
    const otherDeposit = transferableDeposits.find((a) => a.id !== from)?.id;
    const extFirst = getActiveLinkedExternalAccounts()[0];
    const to: AccountId | `ext:${string}` =
      otherDeposit ?? (extFirst ? `ext:${extFirst.id}` : from);
    return { from, to };
  };

  const sidebarValue = (acc: AccountRecord) =>
    acc.kind === "loan" || acc.id === "business-card" || acc.name.toLowerCase().includes("card")
      ? acc.balance
      : acc.available;

  /* Global search across accounts + transactions */
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return null;
    const acctHits = accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.mask.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "x"),
    );
    const txHits = transactions
      .filter((t) => t.merchant.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
      .slice(0, 6);
    return { acctHits, txHits };
  }, [search, accounts, transactions]);

  const navRow = (acc: AccountRecord) => {
    const active = section === acc.id;
    const showBizBadge =
      (acc.id === "business-checking" || (acc.group === "business" && acc.kind === "deposit")) &&
      businessActionCount > 0;
    return (
      <button
        key={acc.id}
        type="button"
        onClick={() => selectSection(acc.id)}
        className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
          active ? "bg-[#eaf5fb] text-[#0b5e86]" : "text-[#3c4c58] hover:bg-[#f2f5f8]"
        }`}
      >
        {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#007db6]" aria-hidden />}
        <span className={active ? "text-[#007db6]" : "text-[#7a8894] group-hover:text-[#007db6]"}>
          {accountIcon(acc)}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[12.5px] font-bold ${active ? "text-[#0b5e86]" : "text-[#12242f]"}`}>
            {acc.shortName}
          </span>
          <span className="flex items-center gap-1.5 text-[10.5px] text-[#8a97a1]">
            <span>{acc.mask}</span>
            {showBizBadge && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e2711d] px-1 text-[9px] font-bold text-white">
                {businessActionCount}
              </span>
            )}
          </span>
        </span>
        <span className={`shrink-0 text-[11px] font-bold tabular-nums ${active ? "text-[#0b5e86]" : "text-[#51606c]"}`}>
          {formatCurrency(sidebarValue(acc))}
        </span>
      </button>
    );
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-3 border-b border-[#eef1f4] px-4 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0b3450] font-display text-[13px] font-bold text-white">
          {customerInitials(activeCustomer.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold text-[#12242f]">{activeCustomer.name}</p>
          <p className="truncate text-[10.5px] text-[#7a8894]">
            {activeCustomer.email ?? `${activeCustomer.segment ?? "Online"} Banking`}
          </p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Online banking">
        <button
          type="button"
          onClick={() => selectSection("overview")}
          className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-bold transition-colors ${
            section === "overview" ? "bg-[#eaf5fb] text-[#0b5e86]" : "text-[#12242f] hover:bg-[#f2f5f8]"
          }`}
        >
          {section === "overview" && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#007db6]" />}
          <GridIcon className={`h-4 w-4 ${section === "overview" ? "text-[#007db6]" : "text-[#7a8894]"}`} />
          Dashboard
        </button>

        {personalAccounts.length > 0 && (
          <>
            <p className="mb-1 mt-5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a97a1]">
              Personal
            </p>
            <div className="space-y-0.5">{personalAccounts.map(navRow)}</div>
          </>
        )}

        {businessAccounts.length > 0 && (
          <>
            <p className="mb-1 mt-5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a97a1]">
              Business
            </p>
            <div className="space-y-0.5">{businessAccounts.map(navRow)}</div>
          </>
        )}

        <p className="mb-1 mt-5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a97a1]">Move money</p>
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              const defaults = getTransferDefaults();
              setModal({
                kind: "transfer",
                defaultFrom: defaults.from,
                defaultTo: defaults.to,
              });
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] hover:text-[#007db6]"
          >
            <TransferIcon className="h-4 w-4 text-[#7a8894]" /> Transfer
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setModal({ kind: "deposit", accountId: primaryDepositId });
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] hover:text-[#007db6]"
          >
            <UploadIcon className="h-4 w-4 text-[#7a8894]" /> Deposit a check
          </button>
          <button
            type="button"
            onClick={() => selectSection("payments")}
            className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors ${
              section === "payments" ? "bg-[#eaf5fb] font-bold text-[#0b5e86]" : "text-[#3c4c58] hover:bg-[#f2f5f8] hover:text-[#007db6]"
            }`}
          >
            {section === "payments" && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#007db6]" />}
            <FileTextIcon className={`h-4 w-4 ${section === "payments" ? "text-[#007db6]" : "text-[#7a8894]"}`} />
            Bill Pay
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setMessagesOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] hover:text-[#007db6]"
          >
            <ChatIcon className="h-4 w-4 text-[#7a8894]" /> Messages
            {messageCount > 0 && (
              <span className="ml-auto rounded-full bg-[#007db6] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                {messageCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => selectSection("settings")}
            className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors ${
              section === "settings" ? "bg-[#eaf5fb] font-bold text-[#0b5e86]" : "text-[#3c4c58] hover:bg-[#f2f5f8] hover:text-[#007db6]"
            }`}
          >
            {section === "settings" && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#007db6]" />}
            <SettingsGearIcon className={`h-4 w-4 ${section === "settings" ? "text-[#007db6]" : "text-[#7a8894]"}`} />
            Settings & security
          </button>
        </div>
      </nav>

      <div className="border-t border-[#eef1f4] p-4">
        <p className="text-[10.5px] text-[#8a97a1]">
          Last sign-in: today {signInTimeLabel} · {sessionLocationLabel}
        </p>
        <div className="mt-2.5 flex items-center justify-between">
          <a href="#" className="text-[11px] font-bold text-[#007db6] hover:underline">
            ← Public site
          </a>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#cdd7de] px-3 py-1.5 text-[11px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
          >
            <LogOutIcon className="h-3 w-3" /> Sign out
          </button>
        </div>
      </div>
    </div>
  );

  if (hydratingInitial && allAccounts.length === 0 && allTransactions.length === 0) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f2f5f8] font-sans text-[#12242f]">
        <header className="border-b border-[#e2e7ec] bg-white px-6 py-4">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between">
            <img src="/boc-logo-dark.svg" alt="Banc of California" className="h-8 w-auto" />
            <span className="text-[11.5px] font-semibold text-[#5b6770]">Encrypted cloud sync</span>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-md rounded-2xl border border-[#e2e7ec] bg-white p-8 text-center shadow-[0_12px_36px_rgba(1,26,41,0.06)]">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-[3px] border-[#d5dde3] border-t-[#007db6]" />
            <p className="mt-5 font-display text-[17px] font-bold text-[#12242f]">
              Syncing your accounts &amp; transaction ledger…
            </p>
            <p className="mt-1.5 text-[12.5px] text-[#5b6770]">
              Retrieving live balances, profile settings, and complete activity history for this device.
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (isProfileLocked) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f2f5f8] font-sans text-[#12242f]">
        <header className="border-b border-[#e2e7ec] bg-white px-6 py-4">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between">
            <img src="/boc-logo-dark.svg" alt="Banc of California" className="h-8 w-auto" />
            <button type="button" onClick={handleSignOut} className="text-[12px] font-bold text-[#007db6] hover:underline">
              Return to Sign In
            </button>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-lg rounded-2xl border border-[#f0c4c2] bg-white p-8 shadow-[0_12px_36px_rgba(1,26,41,0.08)]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fdecec] text-[#b3261e]">
              <ShieldIcon className="h-6 w-6" />
            </div>
            <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#b3261e]">
              Security Hold · Access Restricted
            </p>
            <h1 className="mt-1.5 font-display text-[22px] font-bold text-[#011a29]">
              Your online banking access is temporarily locked
            </h1>
            <p className="mt-3 text-[13.5px] leading-relaxed text-[#51606c]">
              Banc of California Client Services has temporarily restricted online access for{" "}
              <strong className="text-[#12242f]">{activeCustomer.name}</strong>. Account balances, transfers, and wire
              initiation are paused until your profile is verified and restored.
            </p>
            <div className="mt-5 rounded-xl bg-[#f7f9fa] p-4 text-[12.5px] text-[#3c4c58]">
              <p className="font-bold text-[#12242f]">Need immediate assistance?</p>
              <p className="mt-1">
                Call Client Services at{" "}
                <a href="tel:+18777702262" className="font-bold text-[#007db6] hover:underline">
                  877-770-BANC (2262)
                </a>{" "}
                (24/7) for immediate account recovery support.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-full bg-[#007db6] px-6 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                Back to Sign In
              </button>
              <a
                href="#"
                className="rounded-full border border-[#cdd7de] px-6 py-2.5 text-[12px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Banc of California Home
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const hasSignedInCustomer = Boolean(
    activeCustomer.id || activeCustomer.email || activeCustomer.name !== "Account Holder",
  );

  if (!hasSignedInCustomer) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f2f5f8] font-sans text-[#12242f]">
        <header className="border-b border-[#e2e7ec] bg-white px-6 py-4">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between">
            <a href="#">
              <img src="/boc-logo-dark.svg" alt="Banc of California" className="h-8 w-auto" />
            </a>
            <div className="flex items-center gap-4">
              <a href="#/signin" className="text-[12px] font-bold text-[#007db6] hover:underline">
                Sign In
              </a>
              <a href="#/open-account" className="text-[12px] font-bold text-[#51606c] hover:underline">
                Open an Account
              </a>
            </div>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-md rounded-2xl border border-[#e2e7ec] bg-white p-8 text-center shadow-[0_8px_28px_rgba(1,26,41,0.06)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf5fb] text-[#007db6]">
              <ShieldIcon className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-[20px] font-bold text-[#011a29]">
              Sign in to view your accounts
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[#51606c]">
              Sign in with your Banc of California User ID, open a new online banking account, or provision a customer profile in the Admin Console.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <a
                href="#/signin"
                className="rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                Sign In
              </a>
              <a
                href="#/open-account"
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-[12px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Open an Account
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f2f5f8] font-sans text-[#12242f]">
        <header className="border-b border-[#e2e7ec] bg-white px-6 py-4">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between">
            <img src="/boc-logo-dark.svg" alt="Banc of California" className="h-8 w-auto" />
            <div className="flex items-center gap-4">
              <a href="#/admin" className="text-[12px] font-bold text-[#007db6] hover:underline">
                Admin Console
              </a>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-[12px] font-bold text-[#51606c] hover:underline"
              >
                Sign Out
              </button>
            </div>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-md rounded-2xl border border-[#e2e7ec] bg-white p-8 text-center shadow-[0_8px_28px_rgba(1,26,41,0.06)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf5fb] text-[#007db6]">
              <LandmarkIcon className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-[20px] font-bold text-[#011a29]">
              No accounts provisioned yet
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[#51606c]">
              There are currently no active accounts for{" "}
              <strong className="text-[#12242f]">{activeCustomer.name}</strong>. Open an account or provision one in the Admin Console to populate this dashboard.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <a
                href="#/open-account"
                className="rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                Open an Account
              </a>
              <a
                href="#/admin/accounts"
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-[12px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Admin Console
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="banking-app flex min-h-screen flex-col text-[#12242f]">
      <DemoBanner />

      <TransferRestrictionBanner restriction={transferRestriction} onOpenMessages={() => setMessagesOpen(true)} />

      {/* Mobile app (below lg) */}
      <div className="lg:hidden">
        <MobileApp
          section={section}
          accounts={accounts}
          transactions={transactions}
          onOpenModal={setModal}
          onOpenMessages={() => setMessagesOpen(true)}
          onExecuteTransfer={executeTransfer}
          onSignOut={handleSignOut}
        />
      </div>

      {/* Desktop app (lg and up) */}
      <div className="hidden lg:flex lg:min-h-screen lg:flex-col">
        {/* Top app bar */}
        <header className="sticky top-0 z-40 border-b border-[#e2e7ec] bg-white">
          <div className="mx-auto flex h-[62px] max-w-[1560px] items-center gap-3 px-4 sm:px-5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle navigation"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] lg:hidden"
            >
              {mobileNavOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
            </button>

            <a href="#" aria-label="Banc of California home" className="flex shrink-0 items-center">
              <img src="/boc-logo-dark.svg" alt="Banc of California" className="h-8 w-auto sm:h-9" />
            </a>

            {/* Global search */}
            <div className="relative mx-auto hidden w-full max-w-md md:block">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a97a1]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => {
                  if (searchBlurTimer.current) window.clearTimeout(searchBlurTimer.current);
                  setSearchFocus(true);
                }}
                onBlur={() => {
                  searchBlurTimer.current = window.setTimeout(() => setSearchFocus(false), 160);
                }}
                placeholder="Search accounts & transactions"
                className="h-10 w-full rounded-full border border-[#d5dde3] bg-[#f4f6f8] pl-10 pr-4 text-[13px] outline-none transition-colors placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:bg-white focus:ring-2 focus:ring-[#007db6]/15"
              />
              {searchFocus && searchResults && (
                <div className="boc-pop absolute left-0 right-0 top-full mt-2 max-h-96 overflow-y-auto rounded-xl border border-[#e2e7ec] bg-white py-2 shadow-2xl">
                  {searchResults.acctHits.length === 0 && searchResults.txHits.length === 0 && (
                    <p className="px-4 py-3 text-[12.5px] text-[#7a8894]">No matches for “{search}”.</p>
                  )}
                  {searchResults.acctHits.length > 0 && (
                    <>
                      <p className="px-4 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a97a1]">
                        Accounts
                      </p>
                      {searchResults.acctHits.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectSection(a.id)}
                          className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[#f2f8fc]"
                        >
                          <span className="text-[#007db6]">{accountIcon(a)}</span>
                          <span className="flex-1 text-[12.5px] font-semibold text-[#12242f]">{a.name}</span>
                          <span className="text-[11.5px] font-bold tabular-nums text-[#51606c]">
                            {formatCurrency(sidebarValue(a))}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                  {searchResults.txHits.length > 0 && (
                    <>
                      <p className="px-4 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a97a1]">
                        Transactions
                      </p>
                      {searchResults.txHits.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectSection(t.accountId)}
                          className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[#f2f8fc]"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold text-[#12242f]">
                              {t.merchant}
                            </span>
                            <span className="text-[10.5px] text-[#8a97a1]">
                              {t.date} · {accounts.find((a) => a.id === t.accountId)?.shortName}
                            </span>
                          </span>
                          <span
                            className={`text-[12px] font-bold tabular-nums ${
                              t.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"
                            }`}
                          >
                            {formatCurrency(t.amount, true)}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2 md:ml-0">
              <button
                type="button"
                onClick={() => setMessagesOpen(true)}
                aria-label="Messages"
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] hover:text-[#007db6]"
              >
                <ChatIcon className="h-5 w-5" />
                {messageCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#007db6] px-1 text-[9px] font-bold text-white">
                    {messageCount}
                  </span>
                )}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const opening = !notifOpen;
                    setNotifOpen(opening);
                    setProfileOpen(false);
                    if (opening) {
                      setReadNotifIds(visibleNotifications.map((n) => n.id));
                    }
                  }}
                  aria-label={`Alerts, ${visibleNotifications.filter((n) => !readNotifIds.includes(n.id)).length} unread`}
                  className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#3c4c58] transition-colors hover:bg-[#f2f5f8] hover:text-[#007db6]"
                >
                  <BellRingIcon className="h-5 w-5" />
                  {visibleNotifications.some((n) => !readNotifIds.includes(n.id)) && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#e2711d]" />
                  )}
                </button>
                {notifOpen && (
                  <div className="boc-pop absolute right-0 top-full mt-2 w-80 rounded-xl border border-[#e2e7ec] bg-white py-1 shadow-2xl">
                    <p className="border-b border-[#eef1f4] px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                      Alerts ({visibleNotifications.length})
                    </p>
                    {visibleNotifications.length === 0 ? (
                      <p className="px-4 py-4 text-[12px] text-[#7a8894]">No active alerts for your accounts.</p>
                    ) : (
                      visibleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => selectSection(n.target)}
                          className="block w-full px-4 py-3 text-left transition-colors hover:bg-[#f2f8fc]"
                        >
                          <span className="flex items-center gap-2">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${n.urgent ? "bg-[#e2711d]" : "bg-[#007db6]"}`} />
                            <span className="text-[12.5px] font-bold text-[#12242f]">{n.title}</span>
                          </span>
                          <span className="mt-0.5 block pl-4 text-[11px] text-[#7a8894]">{n.desc}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(!profileOpen);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition-colors hover:bg-[#f2f5f8]"
                  aria-label="Profile menu"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0b3450] font-display text-[11px] font-bold text-white">
                    {customerInitials(activeCustomer.name)}
                  </span>
                  <span className="hidden text-left sm:block">
                    <span className="block text-[12px] font-bold leading-tight text-[#12242f]">
                      {activeCustomer.name}
                    </span>
                    <span className="block text-[10px] leading-tight text-[#8a97a1]">Online Banking</span>
                  </span>
                </button>
                {profileOpen && (
                  <div className="boc-pop absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-[#e2e7ec] bg-white py-1.5 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => selectSection("settings")}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[12.5px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f8fc] hover:text-[#007db6]"
                    >
                      <SettingsGearIcon className="h-4 w-4" /> Settings & security
                    </button>
                    <a
                      href="#/admin"
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[12.5px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f8fc] hover:text-[#007db6]"
                    >
                      <GridIcon className="h-4 w-4" /> Admin console
                      <span className="ml-auto rounded-full bg-[#fff6dc] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#9b6d00]">
                        Staff
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={resetDemoData}
                      className="flex w-full items-center gap-2.5 border-t border-[#eef1f4] px-4 py-2.5 text-left text-[12.5px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f8fc] hover:text-[#b3261e]"
                    >
                      <RefreshIcon className="h-4 w-4" /> Reset account data
                    </button>
                    <a
                      href="#/locations"
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[12.5px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f8fc] hover:text-[#007db6]"
                    >
                      <BuildingIcon className="h-4 w-4" /> Locations & hours
                    </a>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2.5 border-t border-[#eef1f4] px-4 py-2.5 text-left text-[12.5px] font-semibold text-[#3c4c58] transition-colors hover:bg-[#f2f8fc] hover:text-[#007db6]"
                    >
                      <LogOutIcon className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1560px] flex-1">
          {/* Desktop sidebar */}
          <aside className="hidden w-[276px] shrink-0 border-r border-[#e2e7ec] lg:block">
            <div className="sticky top-[62px] h-[calc(100vh-62px)]">{sidebar}</div>
          </aside>

          {/* Mobile drawer */}
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 flex bg-[#0c1c26]/45 lg:hidden" onClick={() => setMobileNavOpen(false)}>
              <div className="boc-drawer h-full w-[290px] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                {sidebar}
              </div>
            </div>
          )}

          <main className="min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-8 lg:pt-6">
            <div key={section} className="anim-fade">
              {(() => {
                const activeAcc = accounts.find((a) => a.id === section);
                const isBusinessSection = activeAcc?.group === "business";
                if (!isBusinessSection) return null;
                const bizDeposits = accounts
                  .filter((a) => a.group === "business" && a.kind === "deposit")
                  .reduce((s, a) => s + a.balance, 0);
                const bizCreditAvail = accounts
                  .filter((a) => a.group === "business" && a.kind === "credit")
                  .reduce((s, a) => s + a.available, 0);
                return (
                  <div className="mb-6 hidden rounded-2xl bg-gradient-to-r from-[#001b2c] via-[#042a42] to-[#083b5c] px-6 py-4 text-white shadow-[0_8px_24px_rgba(1,26,41,0.14)] lg:flex lg:items-center lg:justify-between lg:gap-6">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-full bg-[#30bced]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7ed3f2]">
                          Commercial Treasury Web
                        </span>
                        <span className="text-[11px] font-semibold text-white/60">
                          Dual-Control Active · Positive Pay Enabled
                        </span>
                      </div>
                      <p className="mt-1.5 truncate font-display text-[17px] font-bold tracking-tight">
                        {activeAcc?.entityName || activeCustomer.name || "Business Banking"}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-6 border-l border-white/15 pl-6">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/55">
                          Business Liquidity
                        </p>
                        <p className="font-display text-[16px] font-bold tabular-nums text-white">
                          {formatCurrency(bizDeposits)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/55">
                          Available Credit
                        </p>
                        <p className="font-display text-[16px] font-bold tabular-nums text-[#7ed3f2]">
                          {formatCurrency(bizCreditAvail)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 pl-2">
                        <button
                          type="button"
                          onClick={() => setModal({ kind: "wire", accountId: activeAcc?.id ?? primaryBusinessDepositId })}
                          className="rounded-full bg-[#007db6] px-4 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-[#0094d6]"
                        >
                          Initiate Wire
                        </button>
                        <button
                          type="button"
                          onClick={() => setModal({ kind: "transfer", defaultFrom: activeAcc?.id })}
                          className="rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-white/20"
                        >
                          ACH / Transfer
                        </button>
                        <button
                          type="button"
                          onClick={() => setMessagesOpen(true)}
                          className="rounded-full border border-white/25 px-3.5 py-2 text-[11.5px] font-bold text-white/90 transition-colors hover:bg-white/10"
                        >
                          Banker
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {section === "overview" && (
                <OverviewView
                  accounts={accounts}
                  transactions={transactions}
                  onSelectAccount={selectSection}
                  onOpenModal={setModal}
                  onOpenMessages={() => setMessagesOpen(true)}
                />
              )}
              {section === "payments" && (
                <BillPayView accounts={accounts} transactions={transactions} onExecuteTransfer={executeTransfer} />
              )}
              {section === "settings" && <SecuritySettingsView onOpenModal={setModal} />}

              {section !== "overview" &&
                section !== "payments" &&
                section !== "settings" &&
                (() => {
                  const matchedAcc =
                    accounts.find((a) => a.id === section) ??
                    (section === "business-checking"
                      ? accounts.find((a) => a.group === "business" && a.kind === "deposit")
                      : undefined);
                  if (!matchedAcc) {
                    return (
                      <OverviewView
                        accounts={accounts}
                        transactions={transactions}
                        onSelectAccount={selectSection}
                        onOpenModal={setModal}
                        onOpenMessages={() => setMessagesOpen(true)}
                      />
                    );
                  }
                  return renderCustomAccountView(
                    matchedAcc,
                    getTransactions(matchedAcc.id),
                    setModal,
                    executeTransfer,
                  );
                })()}
            </div>
          </main>
        </div>

        {/* Compact institutional footer */}
        <footer className="mt-auto border-t border-[#dfe5ea] bg-white">
          <div className="mx-auto flex min-h-[56px] max-w-[1560px] flex-col items-start justify-center gap-2 px-4 text-[10.5px] sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-bold uppercase tracking-[0.12em] text-[#7a8894]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldIcon className="h-3.5 w-3.5 text-[#007db6]" /> Member FDIC
              </span>
              <span className="inline-flex items-center gap-2">
                <EqualHousingMark className="h-5 w-5" /> Equal Housing Lender
              </span>
              <span>Routing 122 238 200</span>
            </div>
            <p className="text-[#8a97a1]">© {new Date().getFullYear()} Banc of California · Online banking</p>
          </div>
        </footer>
      </div>

      {transferHoldNotice && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-[80] w-[min(92vw,520px)] -translate-x-1/2 rounded-xl border border-[#e8d3a8] bg-[#fffdf7] p-4 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f6e3bd] text-[#8a5a13]">
              <AlertTriangleIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-[#12242f]">Transfer not sent</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[#5f4410]">{transferHoldNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setTransferHoldNotice(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-full p-1 text-[#8a5a13] hover:bg-[#f6e3bd]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <MessagesDrawer open={messagesOpen} onClose={() => setMessagesOpen(false)} />

      {modal && (
        <TransferModal
          modal={modal}
          accounts={accounts}
          onClose={() => setModal(null)}
          onExecute={executeTransfer}
        />
      )}
    </div>
  );
}
