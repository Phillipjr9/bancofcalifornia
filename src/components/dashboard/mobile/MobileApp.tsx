import { useEffect, useMemo, useState } from "react";
import { formatCurrency, type AccountRecord, type TransactionItem } from "../../../data/dashboardData";
import {
  formatLedgerDateLabel,
  resolveActiveCustomer,
  resolveSessionLocationLabel,
  type ActiveCustomerIdentity,
} from "../../../lib/activeCustomer";
import type { ActionModalKind, TransferPayload } from "../TransferModal";
import {
  EXTERNAL_ACCOUNTS_KEY,
  getLinkedExternalAccounts,
  type LinkedExternalAccount,
} from "../../../lib/externalAccounts";
import { navigate, type AccountId, type DashboardSection } from "../../../lib/router";
import { ArrowLeftIcon, ArrowRight, CardIcon, ChatIcon, CloseIcon } from "../../icons";
import {
  BellRingIcon,
  FileTextIcon,
  LogOutIcon,
  SettingsGearIcon,
  TransferIcon,
} from "../DashboardIcons";
import { SecuritySettingsView } from "../SecuritySettingsView";
import {
  DepositScreen,
  PaymentScreen,
  MobileTransferScreen,
  AlertsScreen,
  DeliveryScreen,
} from "./MobileFlows";
import { CorpCardApp } from "./MobileCorporateCard";
import { BancCard } from "../BancCard";

type MobileScreen =
  | "home"
  | "account"
  | "transfer"
  | "deposit"
  | "payment"
  | "alerts"
  | "delivery"
  | "settings"
  | "corp";

const MOBILE_DISPLAY_NAMES: Record<string, string> = {
  "business-savings": "HIGH YIELD MONEY MARKET-",
  checking: "VALUE PERSONAL CHECKING-",
  cd: "12M FIXED PERSONAL CD-",
  savings: "HIGH YIELD SAVINGS-",
  "business-checking": "BUSINESS ADVANTAGE CHECKING-",
  "business-card": "BANCEDGE COMMERCIAL CARD-",
  "business-credit": "COMMERCIAL LINE OF CREDIT-",
  mortgage: "30YR FIXED HOME MORTGAGE-",
  "commercial-loan": "COMMERCIAL REAL ESTATE LOAN-",
};

export function MobileApp({
  section,
  accounts,
  transactions,
  onOpenModal,
  onOpenMessages,
  onExecuteTransfer,
  onSignOut,
  embeddedInFrame = false,
}: {
  section?: DashboardSection;
  accounts: AccountRecord[];
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
  onOpenMessages: () => void;
  onExecuteTransfer: (p: TransferPayload) => void;
  onSignOut: () => void;
  embeddedInFrame?: boolean;
}) {
  const [screen, setScreen] = useState<MobileScreen>(
    section === "business-card" ? "corp" : "home",
  );
  const [selectedId, setSelectedId] = useState<AccountId>("checking");
  const [moreOpen, setMoreOpen] = useState(false);

  // Sync with route changes when user clicks a specific account link
  useEffect(() => {
    if (!section) return;
    if (section === "overview") {
      setScreen("home");
    } else if (section === "business-card") {
      if (accounts.some((a) => a.id === "business-card")) {
        setScreen("corp");
      } else {
        setScreen("home");
      }
    } else if (section === "payments") {
      setScreen("payment");
    } else if (section === "settings") {
      setScreen("settings");
    } else if (accounts.some((a) => a.id === section)) {
      setSelectedId(section);
      setScreen("account");
    } else if (section === "business-checking") {
      const bizFallback = accounts.find((a) => a.group === "business" && a.kind === "deposit");
      if (bizFallback) {
        setSelectedId(bizFallback.id);
        setScreen("account");
      } else {
        setScreen("home");
      }
    } else {
      setScreen("home");
    }
  }, [section, accounts]);

  // Preserve preferred order for standard IDs, and include all admin-provisioned accounts
  const preferredOrder = [
    "business-savings",
    "checking",
    "cd",
    "savings",
    "business-checking",
    "business-card",
    "business-credit",
    "mortgage",
    "commercial-loan",
  ];
  const orderedAccounts: AccountRecord[] = [
    ...preferredOrder
      .map((id) => accounts.find((a) => a.id === id))
      .filter((a): a is AccountRecord => Boolean(a)),
    ...accounts.filter((a) => !preferredOrder.includes(a.id)),
  ];

  const selected = orderedAccounts.find((a) => a.id === selectedId) ?? orderedAccounts[0];

  const openZelle = () => {
    const preferredFrom =
      selected?.kind === "deposit"
        ? selected.id
        : orderedAccounts.find((a) => a.kind === "deposit")?.id ?? "checking";
    onOpenModal({ kind: "zelle", accountId: preferredFrom });
  };

  const openAccount = (id: AccountId) => {
    if (id === "business-card") {
      setScreen("corp");
      return;
    }
    setSelectedId(id);
    setScreen("account");
  };

  const goToUserDashboard = () => {
    setScreen("home");
    if (window.location.hash && window.location.hash !== "#/dashboard") {
      navigate("#/dashboard");
    }
  };

  const cycleAccount = (dir: 1 | -1) => {
    const idx = orderedAccounts.findIndex((a) => a.id === selectedId);
    const next = orderedAccounts[(idx + dir + orderedAccounts.length) % orderedAccounts.length];
    setSelectedId(next.id);
  };

  const corpCardAccount = orderedAccounts.find(
    (a) => a.id === "business-card" || a.name.toLowerCase().includes("card"),
  );
  const hasCorpCard = Boolean(corpCardAccount);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {screen === "corp" && hasCorpCard ? (
        <CorpCardApp
          onGoHome={goToUserDashboard}
          account={corpCardAccount}
          accounts={orderedAccounts}
          transactions={transactions}
          onOpenModal={onOpenModal}
          onOpenClassicBanking={(targetScreen, acctId) => {
            if (acctId) setSelectedId(acctId);
            if (targetScreen === "home") {
              goToUserDashboard();
            } else {
              setScreen(targetScreen);
            }
          }}
          defaultTab="transactions"
          embeddedInFrame={embeddedInFrame}
        />
      ) : (
        <>
          {screen === "home" && (
            <>
              <MobileHeader
                onSignOut={onSignOut}
                onOpenCorp={hasCorpCard ? () => setScreen("corp") : () => setScreen("settings")}
              />
              <FdicStrip />
            </>
          )}
          <main className="flex-1 pb-24">
            {screen === "home" && (
              <HomeScreen
                accounts={orderedAccounts}
                onOpenAccount={openAccount}
                onOpenCorp={() => setScreen("corp")}
                onOpenAlerts={() => setScreen("alerts")}
                onOpenDelivery={() => setScreen("delivery")}
                onOpenZelle={openZelle}
                onOpenSettings={() => setScreen("settings")}
                onOpenModal={onOpenModal}
              />
            )}
            {screen === "account" && selected && (
              <AccountScreen
                account={selected}
                transactions={transactions.filter((t) => t.accountId === selected.id)}
                onBack={() => setScreen("home")}
                onCycle={cycleAccount}
                onOpenModal={onOpenModal}
              />
            )}
            {screen === "transfer" && (
              <MobileTransferScreen
                accounts={orderedAccounts}
                defaultFromId={
                  selected?.kind === "deposit" && selected.id !== "cd" ? selected.id : undefined
                }
                onExecuteTransfer={onExecuteTransfer}
                onOpenSettings={() => setScreen("settings")}
                onClose={() => setScreen("home")}
              />
            )}
            {screen === "deposit" && (
              <DepositScreen
                accounts={orderedAccounts}
                onExecuteTransfer={onExecuteTransfer}
                onClose={() => setScreen("home")}
              />
            )}
            {screen === "payment" && (
              <PaymentScreen
                accounts={orderedAccounts}
                onExecuteTransfer={onExecuteTransfer}
                onClose={() => setScreen("home")}
              />
            )}
            {screen === "alerts" && (
              <AlertsScreen accounts={orderedAccounts} onClose={() => setScreen("home")} />
            )}
            {screen === "delivery" && (
              <DeliveryScreen accounts={orderedAccounts} onClose={() => setScreen("home")} />
            )}
            {screen === "settings" && (
              <div className="boc-pop">
                <SubHeader title="Settings & Security" onBack={() => setScreen("home")} />
                <div className="px-3 py-3">
                  <SecuritySettingsView onOpenModal={onOpenModal} />
                </div>
              </div>
            )}
          </main>
          <MobileTabBar
            screen={screen}
            embeddedInFrame={embeddedInFrame}
            onAccounts={() => setScreen("home")}
            onTransfers={() => setScreen("transfer")}
            onBillPay={() => setScreen("payment")}
            onDeposit={() => setScreen("deposit")}
            onMore={() => setMoreOpen(true)}
          />
        </>
      )}

      {moreOpen && (
        <MoreSheet
          hasCorpCard={hasCorpCard}
          onClose={() => setMoreOpen(false)}
          onAlerts={() => {
            setMoreOpen(false);
            setScreen("alerts");
          }}
          onDelivery={() => {
            setMoreOpen(false);
            setScreen("delivery");
          }}
          onCorp={() => {
            setMoreOpen(false);
            setScreen("corp");
          }}
          onMessages={() => {
            setMoreOpen(false);
            onOpenMessages();
          }}
          onSettings={() => {
            setMoreOpen(false);
            setScreen("settings");
          }}
          onZelle={() => {
            setMoreOpen(false);
            openZelle();
          }}
          onSignOut={onSignOut}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Header + FDIC strip (Matches Screenshot 1 & Screenshot 3)           */
/* ------------------------------------------------------------------ */

export function MobileBrandLockup() {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/real/BOC-Gold-Rings.svg"
        alt=""
        className="h-7 w-7 shrink-0 object-contain"
      />
      <span className="font-display text-[13.5px] font-bold uppercase tracking-[0.06em] text-white">
        BANC OF CALIFORNIA
      </span>
    </div>
  );
}

function MobileHeader({
  onSignOut,
  onOpenCorp,
}: {
  onSignOut: () => void;
  onOpenCorp: () => void;
}) {
  return (
    <header className="flex h-14 items-center justify-between bg-[#083b56] px-3.5">
      <button
        type="button"
        onClick={onSignOut}
        aria-label="Sign out"
        className="flex h-10 w-10 items-center justify-center text-white transition-colors hover:text-[#7ed3f2]"
      >
        {/* Exact sign-out bracket-arrow icon from Screenshot 1 */}
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M11 4H5v16h6" />
          <path d="M20 12H9" />
          <path d="m13 8-4 4 4 4" />
        </svg>
      </button>

      <MobileBrandLockup />

      <button
        type="button"
        onClick={onOpenCorp}
        aria-label="Open card management"
        className="flex h-10 w-10 items-center justify-center text-white transition-colors hover:text-[#7ed3f2]"
      >
        <CardIcon className="h-6 w-6" />
      </button>
    </header>
  );
}

export function FdicStrip() {
  return (
    <div className="flex items-center gap-2.5 border-b border-[#e2e6ea] bg-white px-4 py-2.5">
      <img
        src="/real/US-FDIC-Logo-Navy.svg"
        alt="FDIC"
        className="h-4 w-auto shrink-0 object-contain"
      />
      <span className="truncate text-[11.5px] italic text-[#12242f]">
        FDIC-Insured - Backed by the full faith and credit of the U.S. Government
      </span>
    </div>
  );
}

export function SubHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  return (
    <header className="flex h-14 items-center justify-between bg-[#083b56] px-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Go back"
        className="flex h-10 w-10 items-center justify-center text-white transition-colors hover:text-[#7ed3f2]"
      >
        <ArrowLeftIcon className="h-6 w-6" />
      </button>
      <h1 className="font-display text-[16px] font-bold text-white">{title}</h1>
      <div className="flex h-10 min-w-10 items-center justify-end">{right}</div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Home screen (Matches Screenshot 1)                                  */
/* ------------------------------------------------------------------ */

function HomeScreen({
  accounts,
  onOpenAccount,
  onOpenCorp,
  onOpenAlerts,
  onOpenDelivery,
  onOpenZelle,
  onOpenSettings,
  onOpenModal,
}: {
  accounts: AccountRecord[];
  onOpenAccount: (id: AccountId) => void;
  onOpenCorp: () => void;
  onOpenAlerts: () => void;
  onOpenDelivery: () => void;
  onOpenZelle: () => void;
  onOpenSettings: () => void;
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [activeCustomer, setActiveCustomer] = useState<ActiveCustomerIdentity>(() =>
    resolveActiveCustomer(),
  );
  const [linkedExternalAccounts, setLinkedExternalAccounts] = useState<LinkedExternalAccount[]>(() =>
    getLinkedExternalAccounts(),
  );

  useEffect(() => {
    const refreshAll = () => {
      setLinkedExternalAccounts(getLinkedExternalAccounts());
      setActiveCustomer(resolveActiveCustomer());
    };
    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === EXTERNAL_ACCOUNTS_KEY ||
        event.key === "boc-active-customer" ||
        event.key === "banc-admin:customers-v2"
      ) {
        refreshAll();
      }
    };
    window.addEventListener("boc-external-accounts-updated", refreshAll);
    window.addEventListener("boc-db-hydrated", refreshAll);
    window.addEventListener("boc-profile-updated", refreshAll);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("boc-external-accounts-updated", refreshAll);
      window.removeEventListener("boc-db-hydrated", refreshAll);
      window.removeEventListener("boc-profile-updated", refreshAll);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const visible = showAll ? accounts : accounts.slice(0, 5);
  const firstName = activeCustomer.name.split(" ")[0] || "Account Holder";

  return (
    <div className="boc-pop">
      <div className="h-2 bg-[#f0f2f4]" aria-hidden />

      <div className="px-4 pt-3.5">
        <h1 className="text-[19px] font-bold text-[#12242f]">Welcome, {firstName}</h1>
        <p className="mt-0.5 text-[13.5px] text-[#5b6770]">
          Last Login: {new Date().toLocaleDateString("en-US")} · {resolveSessionLocationLabel(activeCustomer.city)}
        </p>
      </div>

      {/* TOGETHER WE WIN® Banner (Matches Screenshot 1) */}
      <div className="mx-4 mb-4 mt-3.5 flex items-center justify-center rounded-md bg-[#081d30] px-4 py-11 shadow-xs">
        <p className="text-center font-display text-[23px] leading-none tracking-[0.03em]">
          <span className="font-light text-[#1d8bc6]">TOGETHER</span>{" "}
          <span className="font-extrabold text-white">WE WIN</span>
          <sup className="ml-0.5 text-[10px] font-bold text-white/85">®</sup>
        </p>
      </div>

      <div className="h-2.5 border-y border-[#e4e7eb] bg-[#f0f2f4]" aria-hidden />

      {/* Accounts list */}
      <div className="pt-4">
        <div className="flex items-center justify-between px-4 pb-2">
          <h2 className="text-[14.5px] font-bold uppercase tracking-[0.03em] text-[#5b6770]">
            ACCOUNTS
          </h2>
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="text-[14px] font-medium text-[#005a8c]"
          >
            {showAll ? "Show Less" : "View All"}
          </button>
        </div>

        <ul className="divide-y divide-[#e4e7eb]">
          {/* Dedicated Corporate Card Row when the customer holds a corporate card */}
          {accounts.some((a) => a.id === "business-card" || a.name.toLowerCase().includes("card")) && (() => {
            const cAcc = accounts.find((a) => a.id === "business-card" || a.name.toLowerCase().includes("card"))!;
            const cLast4 = cAcc.mask.replace(/\D/g, "").slice(-4) || "0000";
            return (
              <li>
                <button
                  type="button"
                  onClick={onOpenCorp}
                  className="flex w-full items-center justify-between gap-3 bg-[#f8fafc] px-4 py-4 text-left transition-colors active:bg-[#eef2f6]"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3 pr-2">
                    <span
                      className="relative flex h-7 w-11 shrink-0 items-start justify-between overflow-hidden rounded-[4px] p-1 shadow-2xs"
                      style={{
                        background:
                          "radial-gradient(circle at 38% 52%, #005c8a 0%, #003b5c 55%, #002238 100%)",
                      }}
                    >
                      <img src="/real/BOC-Gold-Rings.svg" alt="" className="h-2 w-2 object-contain" />
                      <span className="flex items-center self-end">
                        <span className="h-2 w-2 rounded-full bg-[#9ea1a5]" />
                        <span className="-ml-0.5 h-2 w-2 rounded-full bg-[#d6d8db]" />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-extrabold uppercase tracking-tight text-[#12242f]">
                        {cAcc.shortName.toUpperCase()} - {cLast4}
                      </span>
                      <span className="mt-0.5 block text-[12px] font-semibold text-[#0069a6]">
                        Virtual Cards, Budgets &amp; Transactions →
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[16px] font-medium tabular-nums text-[#12242f]">
                      {formatCurrency(cAcc.balance)}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-[#5b6770]">Current Exposure</span>
                  </span>
                </button>
              </li>
            );
          })()}

          {visible.map((acc) => {
            const isLoan = acc.kind === "loan";
            const value = isLoan || acc.id === "business-card" ? acc.balance : acc.available;
            const displayName =
              acc.id === "checking" && acc.group === "business"
                ? "BUSINESS ADVANTAGE CHECKING-"
                : MOBILE_DISPLAY_NAMES[acc.id] ?? `${acc.name.toUpperCase()}-`;
            const balanceSub =
              acc.id === "cd" || acc.id === "savings" || isLoan || acc.id === "business-card"
                ? "Current Balance"
                : "Available Balance";
            return (
              <li key={acc.id}>
                <button
                  type="button"
                  onClick={() => onOpenAccount(acc.id)}
                  className="flex w-full items-start justify-between gap-3 px-4 py-5 text-left transition-colors active:bg-[#f4f6f8]"
                >
                  <span className="min-w-0 flex-1 pr-2">
                    <span className="block text-[14.5px] font-extrabold uppercase tracking-tight text-[#12242f]">
                      {displayName}
                    </span>
                  </span>
                  <span className="shrink-0 pt-2 text-right">
                    <span className="block text-[16px] font-medium tabular-nums text-[#12242f]">
                      {formatCurrency(value)}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[#5b6770]">{balanceSub}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="h-2.5 border-y border-[#e4e7eb] bg-[#f0f2f4]" aria-hidden />

      {/* Linked External Accounts on Mobile Home */}
      <div className="px-4 py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-bold uppercase tracking-[0.03em] text-[#5b6770]">
            LINKED EXTERNAL ACCOUNTS
          </h2>
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-[13px] font-semibold text-[#005a8c]"
          >
            + Link Account
          </button>
        </div>
        {linkedExternalAccounts.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-[#5b6770]">
            No external banks linked yet. Tap <strong>+ Link Account</strong> to connect an account for instant transfers.
          </p>
        ) : (
          <ul className="mt-2.5 divide-y divide-[#eef1f4]">
            {linkedExternalAccounts.map((ext) => (
              <li key={ext.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13.5px] font-bold text-[#12242f]">
                      {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank}
                    </p>
                    {ext.status === "Revoked" ? (
                      <span className="rounded-xs bg-[#fdecec] px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase text-[#b3261e]">
                        Revoked
                      </span>
                    ) : (
                      <span className="rounded-xs bg-[#e6f4ea] px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase text-[#16794a]">
                        Verified
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[#5b6770]">
                    {ext.accountType} •••• {ext.last4} · {ext.accountHolder}
                  </p>
                </div>
                {ext.status === "Active" ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: "transfer", defaultFrom: `ext:${ext.id}` })}
                      className="rounded-full bg-[#007db6] px-3 py-1 text-[11px] font-bold text-white"
                    >
                      Add Funds
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: "transfer", defaultTo: `ext:${ext.id}` })}
                      className="rounded-full border border-[#007db6] bg-white px-3 py-1 text-[11px] font-bold text-[#007db6]"
                    >
                      Transfer To
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-bold text-[#b3261e]">Transfers disabled</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="h-2.5 border-y border-[#e4e7eb] bg-[#f0f2f4]" aria-hidden />

      {/* Quick Shortcuts to the other Mobile Screenshots (Corporate Card, Alerts, Delivery Preferences) */}
      <div className="space-y-2.5 px-4 py-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5b6770]">
          Mobile Banking Features
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {accounts.some((a) => a.id === "business-card" || a.name.toLowerCase().includes("card")) && (
            <button
              type="button"
              onClick={onOpenCorp}
              className="rounded-lg border border-[#dce3e8] bg-[#f8fafb] px-3 py-2.5 text-left"
            >
              <span className="block text-[12px] font-bold text-[#12242f]">Corporate Card</span>
              <span className="block text-[10.5px] text-[#007db6]">Virtual cards →</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAlerts}
            className="rounded-lg border border-[#dce3e8] bg-[#f8fafb] px-3 py-2.5 text-left"
          >
            <span className="block text-[12px] font-bold text-[#12242f]">Alerts</span>
            <span className="block text-[10.5px] text-[#007db6]">Manage rules →</span>
          </button>
          <button
            type="button"
            onClick={onOpenDelivery}
            className="rounded-lg border border-[#dce3e8] bg-[#f8fafb] px-3 py-2.5 text-left"
          >
            <span className="block text-[12px] font-bold text-[#12242f]">eStatements</span>
            <span className="block text-[10.5px] text-[#007db6]">Delivery prefs →</span>
          </button>
          <button
            type="button"
            onClick={onOpenZelle}
            className="rounded-lg border border-[#dce3e8] bg-[#f8fafb] px-3 py-2.5 text-left"
          >
            <span className="block text-[12px] font-bold text-[#12242f]">Zelle®</span>
            <span className="block text-[10.5px] text-[#007db6]">Send money →</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Account detail screen (Matches Screenshot 2)                        */
/* ------------------------------------------------------------------ */

function AccountScreen({
  account,
  transactions,
  onBack,
  onCycle,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onBack: () => void;
  onCycle: (dir: 1 | -1) => void;
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [showNumbers, setShowNumbers] = useState(false);
  const [txPage, setTxPage] = useState(0);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [showCardArt, setShowCardArt] = useState(false);

  const isLoan = account.kind === "loan";
  const heroValue = isLoan || account.id === "business-card" ? account.balance : account.available;
  const heroLabel = account.kind === "deposit" ? "Available Balance" : "Current Balance";
  const displayName =
    account.id === "checking" && account.group === "business"
      ? "BUSINESS ADVANTAGE CHECKING-"
      : MOBILE_DISPLAY_NAMES[account.id] ?? `${account.name.toUpperCase()}-`;

  const sortedTransactions = useMemo(() => {
    const parseTime = (dateStr: string): number => {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr;
      const ts = Date.parse(iso);
      return Number.isNaN(ts) ? 0 : ts;
    };
    return [...transactions].sort((a, b) => {
      if (a.status === "Pending" && b.status !== "Pending") return -1;
      if (a.status !== "Pending" && b.status === "Pending") return 1;
      const diff = parseTime(b.date) - parseTime(a.date);
      return diff !== 0 ? diff : b.date.localeCompare(a.date);
    });
  }, [transactions]);

  const PAGE_SIZE = 10;
  const totalTxPages = Math.max(1, Math.ceil(sortedTransactions.length / PAGE_SIZE));
  const safeTxPage = Math.min(txPage, totalTxPages - 1);
  const txStart = safeTxPage * PAGE_SIZE;
  const pageTransactions = sortedTransactions.slice(txStart, txStart + PAGE_SIZE);
  const lastStatementDate = sortedTransactions[0]
    ? formatLedgerDateLabel(sortedTransactions[0].date)
    : "N/A";

  const selectedTxIndex = selectedTxId
    ? sortedTransactions.findIndex((tx) => tx.id === selectedTxId)
    : -1;
  const selectedTx = selectedTxIndex >= 0 ? sortedTransactions[selectedTxIndex] : null;

  const stepSelectedTx = (dir: -1 | 1) => {
    if (selectedTxIndex < 0) return;
    const nextIdx = selectedTxIndex + dir;
    if (nextIdx < 0 || nextIdx >= sortedTransactions.length) return;
    setSelectedTxId(sortedTransactions[nextIdx].id);
    setTxPage(Math.floor(nextIdx / PAGE_SIZE));
  };

  useEffect(() => {
    setTxPage(0);
    setSelectedTxId(null);
  }, [account.id]);

  return (
    <div className="boc-pop">
      <SubHeader title="Account" onBack={onBack} />

      {/* Balance hero (Matches Screenshot 2) */}
      <div
        className="relative px-4 pb-6 pt-4 text-center text-white"
        style={{
          background: "linear-gradient(180deg, #164b66 0%, #195876 100%)",
        }}
      >
        <div className="mx-auto flex max-w-[82%] items-center justify-center gap-1">
          <p className="truncate text-[13.5px] font-normal uppercase tracking-[0.03em] text-white/95">
            {displayName} *{account.mask.slice(-4)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onCycle(-1)}
          aria-label="Previous account"
          className="absolute left-3 top-1/2 -translate-y-1/2 p-2 text-white transition-opacity hover:opacity-80"
        >
          <span className="block font-display text-[24px] font-bold leading-none">«</span>
        </button>
        <button
          type="button"
          onClick={() => onCycle(1)}
          aria-label="Next account"
          className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-white transition-opacity hover:opacity-80"
        >
          <span className="block font-display text-[24px] font-bold leading-none">»</span>
        </button>

        <p className="mt-3 font-sans text-[38px] font-normal leading-none tabular-nums text-white">
          {formatCurrency(heroValue)}
        </p>
        <p className="mt-3 text-[13.5px] text-white/90">{heroLabel}</p>
      </div>

      <p className="border-b border-[#d8dde2] bg-[#f0f2f4] px-4 py-2.5 text-[13px] text-[#5b6770]">
        Note: Available balance includes memo posted activity.
      </p>

      {/* TRANSACTION HISTORY */}
      <div className="pt-4">
        <div className="flex items-center justify-between px-4">
          <div>
            <h2 className="text-[14.5px] font-bold uppercase tracking-[0.03em] text-[#5b6770]">
              TRANSACTION HISTORY
            </h2>
            {sortedTransactions.length > 0 && (
              <p className="text-[11.5px] text-[#7a8894]">
                Showing {txStart + 1}–{Math.min(txStart + PAGE_SIZE, sortedTransactions.length)} of {sortedTransactions.length.toLocaleString()}
              </p>
            )}
          </div>
          {sortedTransactions.length > PAGE_SIZE && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTxPage((p) => Math.max(0, p - 1))}
                disabled={safeTxPage === 0}
                className="rounded-full border border-[#cdd7de] px-3 py-1 text-[12px] font-bold text-[#3c4c58] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setTxPage((p) => Math.min(totalTxPages - 1, p + 1))}
                disabled={safeTxPage >= totalTxPages - 1}
                className="rounded-full bg-[#007db6] px-3 py-1 text-[12px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {pageTransactions.length === 0 ? (
          <p className="px-4 py-9 text-center text-[14.5px] font-bold text-[#12242f]">
            You have no transactions
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[#eef1f4]">
            {pageTransactions.map((tx) => (
              <li key={tx.id}>
                <button
                  type="button"
                  onClick={() => setSelectedTxId(tx.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-[#12242f]">
                    {tx.merchant}
                  </span>
                  <span className="block text-[11.5px] text-[#8a97a1]">
                    {formatLedgerDateLabel(tx.date)} · {tx.method}
                    {tx.status === "Pending" ? " · Pending" : ""}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-[14px] font-bold tabular-nums ${
                    tx.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"
                  }`}
                >
                  {formatCurrency(tx.amount, true)}
                </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c1c26]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setSelectedTxId(null)}
        >
          <div
            className="boc-pop w-full max-w-md rounded-t-2xl bg-white p-6 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007db6]">Transaction details</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#12242f]">{selectedTx.merchant}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxId(null)}
                aria-label="Close details"
                className="rounded-full p-1.5 text-[#5b6770] transition-colors hover:bg-[#eef2f5] hover:text-[#12242f]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 rounded-xl bg-[#f4f6f8] p-4 text-center">
              <p
                className={`font-display text-3xl font-extrabold tabular-nums ${
                  selectedTx.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"
                }`}
              >
                {formatCurrency(selectedTx.amount, true)}
              </p>
              <p className="mt-1 text-[12px] font-semibold text-[#5b6770]">
                {selectedTx.status} · {formatLedgerDateLabel(selectedTx.date)}
              </p>
            </div>

            <dl className="mt-5 divide-y divide-[#f0f3f6] text-[13px]">
              {[
                ["Reference", selectedTx.reference],
                ["Method", selectedTx.method],
                ["Category", selectedTx.category],
                ...(selectedTx.memo ? [["Memo", selectedTx.memo]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[#7a8894]">{k}</dt>
                  <dd className="text-right font-semibold text-[#12242f]">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => stepSelectedTx(-1)}
                disabled={selectedTxIndex <= 0}
                className="rounded-full border border-[#cdd7de] px-3 py-1.5 text-[11px] font-bold text-[#3c4c58] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => stepSelectedTx(1)}
                disabled={selectedTxIndex < 0 || selectedTxIndex >= sortedTransactions.length - 1}
                className="rounded-full bg-[#007db6] px-3 py-1.5 text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="h-2.5 border-y border-[#e4e7eb] bg-[#f0f2f4]" aria-hidden />

      {/* ACCOUNT & ROUTING NUMBERS (Matches Screenshot 2 + masked *digits) */}
      <div className="px-4 py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[14.5px] font-bold uppercase tracking-[0.03em] text-[#5b6770]">
            ACCOUNT & ROUTING NUMBERS
          </h2>
          <button
            type="button"
            onClick={() => setShowNumbers(!showNumbers)}
            className="text-[14px] font-medium text-[#005a8c]"
          >
            {showNumbers ? "Hide" : "Show"}
          </button>
        </div>

        <dl className="mt-5 space-y-4">
          <div className="grid grid-cols-2 items-center">
            <dt className="text-[14px] text-[#5b6770]">Account Number</dt>
            <dd className="font-sans text-[14px] font-bold text-[#12242f]">
              {showNumbers ? account.fullAccountNumber : `*${account.mask.slice(-4)}`}
            </dd>
          </div>
          <div className="grid grid-cols-2 items-center">
            <dt className="text-[14px] text-[#5b6770]">Routing Number</dt>
            <dd className="font-sans text-[14px] font-bold text-[#12242f]">
              {showNumbers ? account.routingNumber : "*8200"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="h-2.5 border-y border-[#e4e7eb] bg-[#f0f2f4]" aria-hidden />

      {/* ACCOUNT SUMMARY (Matches Screenshot 2) */}
      <div className="px-4 py-4">
        <h2 className="text-[14.5px] font-bold uppercase tracking-[0.03em] text-[#5b6770]">
          ACCOUNT SUMMARY
        </h2>
        <dl className="mt-5 space-y-3.5">
          {[
            ["Current Balance", formatCurrency(account.balance)],
            ["Available Balance", formatCurrency(account.available)],
            ["Last Statement Date", lastStatementDate],
            ["Last Statement Balance", formatCurrency(account.balance)],
            ["Last Statement APY Earned", account.apy ? `${account.apy}%` : "0%"],
          ].map(([k, v]) => (
            <div key={k} className="grid grid-cols-2 items-center">
              <dt className="text-[14px] text-[#5b6770]">{k}</dt>
              <dd className="text-[14px] font-bold tabular-nums text-[#12242f]">{v}</dd>
            </div>
          ))}
        </dl>

        {/* Optional Debit Card Preview & Quick Actions */}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-[#eef1f4] pt-4">
          <button
            type="button"
            onClick={() => setShowCardArt(!showCardArt)}
            className="rounded-md border border-[#cdd7de] px-3 py-2 text-xs font-bold text-[#005a8c]"
          >
            {showCardArt ? "Hide Debit Card" : "View Debit Card"}
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenModal({
                kind: "transfer",
                defaultFrom: account.kind === "deposit" ? account.id : "checking",
                defaultTo: "checking",
              })
            }
            className="rounded-md bg-[#007db6] px-3.5 py-2 text-xs font-bold text-white"
          >
            Transfer Funds
          </button>
        </div>

        {showCardArt && (
          <div className="mt-4">
            <BancCard
              holder={resolveActiveCustomer().name || "Account Holder"}
              last4={account.mask.replace(/\D/g, "").slice(-4) || "0000"}
              expiry="08/29"
              variant="debit"
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom tab bar (Matches Screenshot 1, 2, 4)                         */
/* ------------------------------------------------------------------ */

function MobileTabBar({
  screen,
  embeddedInFrame = false,
  onAccounts,
  onTransfers,
  onBillPay,
  onDeposit,
  onMore,
}: {
  screen: MobileScreen;
  embeddedInFrame?: boolean;
  onAccounts: () => void;
  onTransfers: () => void;
  onBillPay: () => void;
  onDeposit: () => void;
  onMore: () => void;
}) {
  const items = [
    {
      id: "accounts",
      label: "Accounts",
      icon: AccountsTabIcon,
      active: screen === "home" || screen === "account",
      onClick: onAccounts,
    },
    {
      id: "transfers",
      label: "Transfers",
      icon: TransferIcon,
      active: screen === "transfer",
      onClick: onTransfers,
    },
    {
      id: "billpay",
      label: "Bill Pay",
      icon: BillPayTabIcon,
      active: screen === "payment",
      onClick: onBillPay,
    },
    {
      id: "deposit",
      label: "Deposit",
      icon: DepositTabIcon,
      active: screen === "deposit",
      onClick: onDeposit,
    },
    {
      id: "more",
      label: "More",
      icon: DotsIcon,
      active: screen === "alerts" || screen === "delivery" || screen === "settings",
      onClick: onMore,
    },
  ];

  return (
    <nav
      className={`${
        embeddedInFrame ? "sticky bottom-0" : "fixed inset-x-0 bottom-0"
      } z-40 border-t border-[#d8dde2] bg-white`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Primary"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {items.map((it) => (
          <li key={it.id}>
            <button
              type="button"
              onClick={it.onClick}
              aria-current={it.active ? "page" : undefined}
              className={`flex w-full flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors ${
                it.active ? "text-[#0069a6]" : "text-[#5b6770]"
              }`}
            >
              <it.icon className="h-6 w-6" />
              {it.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* Exact bottom-bar icons matching Screenshots 1, 2, 4 */
function AccountsTabIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="6" width="15" height="10" rx="1.5" />
      <circle cx="10.5" cy="11" r="2" fill="currentColor" />
      <path d="M6 19h15V9" />
    </svg>
  );
}

function BillPayTabIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 3h11v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2h11" />
      <path d="M7 3l2 1.5L11 3l2 1.5L15 3l2 1.5" />
      <path d="M10 8h5M10 12h5" />
    </svg>
  );
}

function DepositTabIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 4v11m0 0-4-4m4 4 4-4" />
      <path d="M4 15v4h16v-4" />
    </svg>
  );
}

function DotsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}

function MoreSheet({
  hasCorpCard,
  onClose,
  onAlerts,
  onDelivery,
  onCorp,
  onMessages,
  onSettings,
  onZelle,
  onSignOut,
}: {
  hasCorpCard: boolean;
  onClose: () => void;
  onAlerts: () => void;
  onDelivery: () => void;
  onCorp: () => void;
  onMessages: () => void;
  onSettings: () => void;
  onZelle: () => void;
  onSignOut: () => void;
}) {
  const rows = [
    { label: "Alerts (Account & Service)", icon: BellRingIcon, onClick: onAlerts },
    { label: "Delivery Preferences (eStatements)", icon: FileTextIcon, onClick: onDelivery },
    { label: "Send with Zelle®", icon: TransferIcon, onClick: onZelle },
    ...(hasCorpCard ? [{ label: "Corporate & Virtual Cards", icon: CardIcon, onClick: onCorp }] : []),
    { label: "Messages", icon: ChatIcon, onClick: onMessages },
    { label: "Settings & Security", icon: SettingsGearIcon, onClick: onSettings },
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-[#0c1c26]/45" onClick={onClose}>
      <div
        className="boc-pop w-full rounded-t-2xl bg-white p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
        style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d5dde3]" aria-hidden />
        <ul className="divide-y divide-[#f0f3f6]">
          {rows.map((r) => (
            <li key={r.label}>
              <button
                type="button"
                onClick={r.onClick}
                className="flex w-full items-center gap-3 px-2 py-3.5 text-left text-[14.5px] font-semibold text-[#12242f] active:bg-[#f4f6f8]"
              >
                <r.icon className="h-5 w-5 text-[#007db6]" />
                {r.label}
                <ArrowRight className="ml-auto h-4 w-4 text-[#c3cdd4]" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center gap-3 px-2 py-3.5 text-left text-[14.5px] font-semibold text-[#b3261e] active:bg-[#fdecec]"
            >
              <LogOutIcon className="h-5 w-5" />
              Sign Out
            </button>
          </li>
        </ul>
        <button
          type="button"
          onClick={onClose}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-[#cdd7de] py-3 text-[13px] font-bold text-[#51606c]"
        >
          <CloseIcon className="h-4 w-4" /> Close
        </button>
      </div>
    </div>
  );
}
