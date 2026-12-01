import { useEffect, useState } from "react";
import {
  formatCurrency,
  MORTGAGE_ESCROW_ITEMS,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { getCachedStateValue, hasHydrationAttempted, setCachedStateValue, syncKeyToDatabase } from "../../lib/dbSync";
import { CalendarIcon, CheckCircleIcon, ShieldIcon } from "../icons";
import { HomeLoanIcon, TransferIcon, TrendingUpIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

const MORTGAGE_AUTOPAY_KEY = "boc-mortgage-autopay-v1";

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
  const [autoPayOn, setAutoPayOn] = useState(() =>
    Boolean(getCachedStateValue<boolean>(MORTGAGE_AUTOPAY_KEY, false)),
  );

  useEffect(() => {
    const refresh = () => {
      setAutoPayOn(Boolean(getCachedStateValue<boolean>(MORTGAGE_AUTOPAY_KEY, false)));
    };
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const toggleAutoPay = () => {
    const next = !autoPayOn;
    setAutoPayOn(next);
    if (setCachedStateValue(MORTGAGE_AUTOPAY_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(MORTGAGE_AUTOPAY_KEY, next);
    }
  };

  const remaining = Math.max(0, account.balance);
  const original = account.originalPrincipal && account.originalPrincipal > 0 ? account.originalPrincipal : Math.max(remaining, 1);
  const principalPaid = Math.max(0, original - remaining);
  const paidPct = original > 0 ? Math.min(100, (principalPaid / original) * 100) : 0;
  const apr = account.apr ?? 6.125;
  const monthlyRate = apr / 100 / 12;
  const basePI =
    remaining > 0 && monthlyRate > 0
      ? Math.round(((original * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -360))) * 100) / 100
      : 0;
  const nextInterestPart = Math.round(remaining * monthlyRate * 100) / 100;
  const nextPrincipalPart = Math.max(0, Math.round((basePI - nextInterestPart) * 100) / 100);

  const calcPayoff = (extra: number) => {
    let bal = remaining;
    let totalInterest = 0;
    let m = 0;
    const pmt = basePI + extra;
    while (bal > 0.01 && m < 420 && pmt > 0) {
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

  const nextDue = (() => {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  })();

  return (
    <div className="space-y-6">
      <AccountHeaderBanner
        account={account}
        accentLabel="30-Year Fixed Home Mortgage"
        rightStats={[
          { label: "Interest Rate", value: `${apr.toFixed(3)}% Fixed`, sub: `${baseline.months} est. payments left` },
          { label: "Monthly P&I", value: formatCurrency(basePI), sub: remaining > 0 ? `Next due ${nextDue}` : "Paid in full" },
          { label: "Principal Paid", value: formatCurrency(principalPaid), sub: `${paidPct.toFixed(1)}% of original note` },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: account.id,
                  suggestedAmount: basePI || remaining,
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
                  targetId: account.id,
                  suggestedAmount: Math.min(remaining, 1000),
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

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Loan Paydown & Home Equity
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  {paidPct.toFixed(1)}% of Original {formatCurrency(account.originalPrincipal ?? remaining)} Principal Paid
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xs bg-[#e6f4ea] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#16794a]">
                <CheckCircleIcon className="h-3.5 w-3.5" /> Active Loan
              </span>
            </div>

            <div className="mt-4 h-3.5 w-full overflow-hidden rounded-full bg-[#e5eaee]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#007db6] to-[#30bced] transition-all duration-500"
                style={{ width: `${paidPct}%` }}
              />
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-sm bg-[#eef7fb] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Principal (Next Pmt)
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(nextPrincipalPart)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">Builds equity directly</p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Interest ({apr.toFixed(3)}%)
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(nextInterestPart)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">1098 Tax Deductible*</p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Est. Monthly P&I
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(basePI)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">30-year fixed schedule</p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title="Mortgage Payment Ledger"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        <div className="space-y-6">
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
                off your schedule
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

          {MORTGAGE_ESCROW_ITEMS.length > 0 && (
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
          )}

          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="h-5 w-5 text-[#007db6]" />
                <div>
                  <p className="text-xs font-extrabold text-[#011a29]">Monthly AutoPay</p>
                  <p className="text-[10.5px] text-[#5b6770]">
                    {autoPayOn ? "Enabled for monthly payment draft" : "Turn on to draft monthly payment automatically"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoPayOn}
                onClick={toggleAutoPay}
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

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />
        </div>
      </div>
    </div>
  );
}
