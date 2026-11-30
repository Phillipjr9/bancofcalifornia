import { useState } from "react";
import {
  formatCurrency,
  MORTGAGE_ESCROW_ITEMS,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { CalendarIcon, CheckCircleIcon, ShieldIcon } from "../icons";
import { HomeLoanIcon, TransferIcon, TrendingUpIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

export function PersonalMortgageView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [extraMonthly, setExtraMonthly] = useState(300);
  const [autoPayOn, setAutoPayOn] = useState(true);

  const original = account.originalPrincipal ?? 540000;
  const remaining = account.balance;
  const principalPaid = Math.max(0, original - remaining);
  const paidPct = Math.min(100, (principalPaid / original) * 100);
  const apr = account.apr ?? 6.125;
  const monthlyRate = apr / 100 / 12;
  const basePI = 3250 - 520; // illustrative P&I portion vs escrow

  // Calculate months remaining with vs without extra principal
  const calcPayoff = (extra: number) => {
    let bal = remaining;
    let totalInterest = 0;
    let m = 0;
    const pmt = basePI + extra;
    while (bal > 0.01 && m < 420) {
      const interest = bal * monthlyRate;
      const princ = Math.min(bal, pmt - interest);
      if (princ <= 0) break;
      bal -= princ;
      totalInterest += interest;
      m++;
    }
    return { months: m, totalInterest };
  };

  const baseline = calcPayoff(0);
  const accelerated = calcPayoff(extraMonthly);
  const monthsSaved = Math.max(0, baseline.months - accelerated.months);
  const interestSaved = Math.max(0, baseline.totalInterest - accelerated.totalInterest);

  return (
    <div className="space-y-6">
      {/* 1. Banner */}
      <AccountHeaderBanner
        account={account}
        accentLabel="30-Year Fixed Home Mortgage"
        rightStats={[
          { label: "Interest Rate", value: `${apr.toFixed(3)}% Fixed`, sub: "319 payments left" },
          { label: "Next Payment Due", value: "$3,250.00", sub: "AutoPay Mar 20, 2026" },
          { label: "Escrow Balance", value: "$6,420.15", sub: "Tax & Hazard Insurance" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: "mortgage",
                  fromId: "checking",
                  suggestedAmount: 3250,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Make Mortgage Payment
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: "mortgage",
                  fromId: "checking",
                  suggestedAmount: 1000,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <HomeLoanIcon className="h-4 w-4 text-[#007db6]" />
              Apply Principal-Only Payment
            </button>
          </>
        }
      />

      {/* 2. Workspace */}
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Left: Amortization Progress + Payment Breakdown + Ledger */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Loan Paydown & Home Equity
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  {paidPct.toFixed(1)}% of Original {formatCurrency(original)} Principal Paid
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xs bg-[#e6f4ea] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#16794a]">
                <CheckCircleIcon className="h-3.5 w-3.5" /> On-Time History
              </span>
            </div>

            <div className="mt-4 h-3.5 w-full overflow-hidden rounded-full bg-[#e5eaee]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#007db6] to-[#30bced] transition-all duration-500"
                style={{ width: `${paidPct}%` }}
              />
            </div>

            {/* Monthly Payment Breakdown */}
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-sm bg-[#eef7fb] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Principal (Next Pmt)
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  $864.41
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">Builds equity directly</p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Interest (6.125%)
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  $1,865.59
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">1098 Tax Deductible*</p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Escrow (Tax & Ins)
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  $520.00
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">Orange County Tax + Hazard</p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title="Mortgage Payment & Escrow Ledger"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: Extra Principal Payoff Calculator + Escrow Summary + AutoPay + Statements */}
        <div className="space-y-6">
          {/* Interactive Extra Principal Simulator */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Early Payoff Planner
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Extra Principal Calculator
                </h3>
              </div>
              <TrendingUpIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 rounded-sm bg-[#001b2c] p-5 text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7ed3f2]">
                Estimated Interest Saved
              </p>
              <p className="mt-1 font-display text-3xl font-black tabular-nums text-[#3ee089]">
                {formatCurrency(interestSaved)}
              </p>
              <p className="mt-2 text-xs text-white/75">
                Shaves{" "}
                <strong className="text-white">
                  {Math.floor(monthsSaved / 12)} yrs {monthsSaved % 12} mos
                </strong>{" "}
                off your 30-year schedule
              </p>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#011a29]">Extra Monthly Principal</span>
                <span className="font-mono font-extrabold text-[#007db6]">
                  +{formatCurrency(extraMonthly)}/mo
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1500}
                step={50}
                value={extraMonthly}
                onChange={(e) => setExtraMonthly(Number(e.target.value))}
                className="mt-2 w-full accent-[#007db6]"
              />
              <div className="mt-1 flex justify-between text-[10px] font-semibold text-[#5b6770]">
                <span>$0</span>
                <span>+$1,500/mo</span>
              </div>
            </div>
          </div>

          {/* Escrow Account Summary */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Tax & Insurance Impound
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Escrow Summary
                </h3>
              </div>
              <ShieldIcon className="h-5 w-5 text-[#007db6]" />
            </div>
            <ul className="mt-3.5 divide-y divide-[#edf1f4] text-xs">
              {MORTGAGE_ESCROW_ITEMS.map((item) => (
                <li key={item.label} className="py-2.5">
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-[#011a29]">{item.label}</span>
                    <span className="shrink-0 font-mono font-extrabold text-[#007db6]">{item.value}</span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-[#5b6770]">{item.note}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* AutoPay Status */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="h-5 w-5 text-[#007db6]" />
                <div>
                  <p className="text-xs font-extrabold text-[#011a29]">Monthly AutoPay</p>
                  <p className="text-[10.5px] text-[#5b6770]">Drafts Essential Checking •••• 4821 on the 20th</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoPayOn}
                onClick={() => setAutoPayOn(!autoPayOn)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  autoPayOn ? "bg-[#007db6]" : "bg-[#c6d1d8]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    autoPayOn ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} />
        </div>
      </div>
    </div>
  );
}
