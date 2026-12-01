import { BancCard } from "./BancCard";
import { useEffect, useState } from "react";
import {
  formatCurrency,
  PERSONAL_CASHFLOW,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { resolveActiveCustomer } from "../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import { CalendarIcon, CardIcon, LockKeyIcon, ShieldIcon } from "../icons";
import {
  GlobeIcon,
  SendIcon,
  TransferIcon,
  UploadIcon,
  ZapBoltIcon,
} from "./DashboardIcons";
import {
  AccountHeaderBanner,
  CashFlowChart,
  StatementsCard,
  TransactionLedger,
} from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

const DEBIT_CARD_CONTROLS_KEY = "boc-debit-card-controls-v1";

export function PersonalCheckingView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const initialControls = getCachedStateValue<{
    cardFrozen?: boolean;
    contactless?: boolean;
    travelNotice?: boolean;
    dailyLimit?: number;
  }>(DEBIT_CARD_CONTROLS_KEY, {});
  const [cardFrozen, setCardFrozen] = useState(Boolean(initialControls.cardFrozen));
  const [contactless, setContactless] = useState(initialControls.contactless !== false);
  const [travelNotice, setTravelNotice] = useState(Boolean(initialControls.travelNotice));
  const [dailyLimit, setDailyLimit] = useState(initialControls.dailyLimit ?? 2500);
  const [holderName, setHolderName] = useState(() => resolveActiveCustomer().name || "Account Holder");

  useEffect(() => {
    const refresh = () => {
      const next = getCachedStateValue<{
        cardFrozen?: boolean;
        contactless?: boolean;
        travelNotice?: boolean;
        dailyLimit?: number;
      }>(DEBIT_CARD_CONTROLS_KEY, {});
      setCardFrozen(Boolean(next.cardFrozen));
      setContactless(next.contactless !== false);
      setTravelNotice(Boolean(next.travelNotice));
      setDailyLimit(next.dailyLimit ?? 2500);
      setHolderName(resolveActiveCustomer().name || "Account Holder");
    };
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("boc-profile-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("boc-profile-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const persistControls = (patch: {
    cardFrozen?: boolean;
    contactless?: boolean;
    travelNotice?: boolean;
    dailyLimit?: number;
  }) => {
    const next = {
      cardFrozen,
      contactless,
      travelNotice,
      dailyLimit,
      ...patch,
    };
    if (patch.cardFrozen !== undefined) setCardFrozen(patch.cardFrozen);
    if (patch.contactless !== undefined) setContactless(patch.contactless);
    if (patch.travelNotice !== undefined) setTravelNotice(patch.travelNotice);
    if (patch.dailyLimit !== undefined) setDailyLimit(patch.dailyLimit);
    if (setCachedStateValue(DEBIT_CARD_CONTROLS_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(DEBIT_CARD_CONTROLS_KEY, next);
    }
  };

  const pendingTransactions = transactions.filter((t) => t.accountId === account.id && t.status === "Pending");
  const pendingTotal = pendingTransactions.reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="space-y-6">
      {/* 1. Account Header Banner */}
      <AccountHeaderBanner
        account={account}
        accentLabel="Personal Checking"
        rightStats={[
          { label: "Pending Items", value: formatCurrency(pendingTotal), sub: `${pendingTransactions.length} pending hold${pendingTransactions.length === 1 ? "" : "s"}` },
          { label: "Monthly Fee", value: account.monthlyFee, sub: "No overdraft fees" },
          { label: "ATM Network", value: "55,000+", sub: "Fee-free Allpoint ATMs" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "transfer", defaultFrom: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Transfer Money
            </button>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "zelle", accountId: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <ZapBoltIcon className="h-4 w-4 text-[#fcb900]" />
              Send with Zelle®
            </button>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "deposit", accountId: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <UploadIcon className="h-4 w-4 text-[#007db6]" />
              Mobile Check Deposit
            </button>
          </>
        }
      />

      {/* 2. Main Split Workspace */}
      <div className="grid gap-6 xl:grid-cols-[1.55fr_0.95fr]">
        {/* Left Column: Cash Flow + Ledger */}
        <div className="space-y-6">
          <CashFlowChart
            title="Personal Inflows vs. Monthly Spending"
            subtitle="Rolling 6-month checking activity · Essential Checking •••• 4821"
            data={PERSONAL_CASHFLOW}
          />

          <TransactionLedger
            title="Essential Checking Activity"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right Column: Debit Card Controls + Scheduled Bills + Statements */}
        <div className="space-y-6">
          {/* Debit Card Control Center */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Debit Card Controls
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Banc of California Debit
                </h3>
              </div>
              <span
                className={`rounded-xs px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  cardFrozen ? "bg-[#fdecec] text-[#b3261e]" : "bg-[#e6f4ea] text-[#16794a]"
                }`}
              >
                {cardFrozen ? "Locked" : "Active"}
              </span>
            </div>

            {/* Visual Card — Banc of California debit card */}
            <div className="mt-4">
              <BancCard
                holder={holderName}
                last4={account.mask.replace(/\D/g, "").slice(-4) || "4821"}
                expiry="08/29"
                frozen={cardFrozen}
                productLabel="debit"
              />
            </div>

            {/* Interactive Controls */}
            <div className="mt-5 space-y-3">
              <ToggleControl
                icon={<LockKeyIcon className="h-4 w-4 text-[#007db6]" />}
                label="Lock Debit Card"
                sub="Blocks new card purchases immediately"
                checked={cardFrozen}
                onChange={() => persistControls({ cardFrozen: !cardFrozen })}
                danger
              />
              <ToggleControl
                icon={<CardIcon className="h-4 w-4 text-[#007db6]" />}
                label="Contactless & Digital Wallets"
                sub="Apple Pay & Tap-to-Pay enabled"
                checked={contactless}
                onChange={() => persistControls({ contactless: !contactless })}
              />
              <ToggleControl
                icon={<GlobeIcon className="h-4 w-4 text-[#007db6]" />}
                label="International Travel Mode"
                sub="Prevent travel fraud declines abroad"
                checked={travelNotice}
                onChange={() => persistControls({ travelNotice: !travelNotice })}
              />

              {/* Daily Spend Limit Slider */}
              <div className="rounded-sm bg-[#f4f7f9] p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#011a29]">Daily Purchase Limit</span>
                  <span className="font-mono font-extrabold text-[#007db6]">
                    {formatCurrency(dailyLimit)}
                  </span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={5000}
                  step={250}
                  value={dailyLimit}
                  onChange={(e) => persistControls({ dailyLimit: Number(e.target.value) })}
                  className="mt-2.5 w-full accent-[#007db6]"
                />
                <div className="mt-1 flex justify-between text-[10px] font-semibold text-[#5b6770]">
                  <span>$500</span>
                  <span>$5,000 max</span>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Scheduled AutoPays */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Bill Pay & AutoPay
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Upcoming Scheduled Bills
                </h3>
              </div>
              <CalendarIcon className="h-5 w-5 text-[#007db6]" />
            </div>
            <ul className="mt-4 divide-y divide-[#edf1f4] text-xs">
              {[
                { name: "Cox Fiber Internet", date: "Mar 03, 2026", amount: 89.99 },
                { name: "Auto-Save to Savings •••• 7104", date: "Mar 11, 2026", amount: 1500.0 },
                { name: "Pacific Coast Mortgage", date: "Mar 20, 2026", amount: 3250.0 },
              ].map((bill) => (
                <li key={bill.name} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-[#011a29]">{bill.name}</p>
                    <p className="text-[10.5px] text-[#5b6770]">{bill.date} · AutoPay</p>
                  </div>
                  <span className="font-extrabold tabular-nums text-[#011a29]">
                    {formatCurrency(bill.amount)}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "zelle", accountId: "checking" })}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-sm border border-[#cfd8de] py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#007db6] transition-colors hover:border-[#007db6] hover:bg-[#eef7fb]"
            >
              <SendIcon className="h-3.5 w-3.5" />
              Schedule One-Time Payment
            </button>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} />

          <div className="flex items-start gap-3 rounded-sm border border-[#d6e9f2] bg-[#eef7fb] p-4 text-[11px] text-[#2c5266]">
            <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#007db6]" />
            <span>
              <strong className="font-extrabold text-[#011a29]">Zero Liability Protection:</strong>{" "}
              You are never responsible for unauthorized debit card transactions reported promptly.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleControl({
  icon,
  label,
  sub,
  checked,
  onChange,
  danger = false,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  checked: boolean;
  onChange: () => void;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-sm border border-[#e8edf0] px-3.5 py-2.5">
      <div className="flex items-center gap-2.5">
        {icon}
        <div>
          <p className="text-xs font-bold text-[#011a29]">{label}</p>
          <p className="text-[10.5px] text-[#5b6770]">{sub}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? (danger ? "bg-[#b3261e]" : "bg-[#007db6]") : "bg-[#c6d1d8]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-4.5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}
