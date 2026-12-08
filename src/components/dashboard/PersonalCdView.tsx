import { readPublishedRates } from "../../lib/rates";
import { useEffect, useMemo, useState } from "react";
import {
  formatCurrency,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { formatLedgerDateLabel, localIsoDate, parseLedgerTimestamp } from "../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import { CalendarIcon, CheckCircleIcon, ShieldIcon } from "../icons";
import { ClockIcon, TrendingUpIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";

type MaturityOption = "auto-renew" | "payout-all" | "payout-interest";

const CD_MATURITY_PLAN_KEY = "boc-cd-maturity-plan-v1";

export function PersonalCdView({
  account,
  transactions,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
}) {
  const [maturityPlan, setMaturityPlan] = useState<MaturityOption>(() =>
    getCachedStateValue<MaturityOption>(CD_MATURITY_PLAN_KEY, "auto-renew"),
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setMaturityPlan(getCachedStateValue<MaturityOption>(CD_MATURITY_PLAN_KEY, "auto-renew"));
    };
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const apy = account.apy ?? readPublishedRates().cd;

  const termMetrics = useMemo(() => {
    const now = Date.now();
    const openedIso = account.openedDate || localIsoDate();
    const openTs = parseLedgerTimestamp(openedIso) || now;
    const defaultMat = new Date(openTs);
    defaultMat.setUTCFullYear(defaultMat.getUTCFullYear() + 1);
    const matTs = account.maturityDate ? parseLedgerTimestamp(account.maturityDate) || defaultMat.getTime() : defaultMat.getTime();
    const totalDays = Math.max(1, Math.round((matTs - openTs) / 86_400_000));
    const elapsedDays = Math.min(totalDays, Math.max(0, Math.round((now - openTs) / 86_400_000)));
    const remainingDays = Math.max(0, totalDays - elapsedDays);
    const pct = Math.min(100, Math.round((elapsedDays / totalDays) * 1000) / 10);
    const openedLabel = formatLedgerDateLabel(openedIso);
    const maturityLabel = account.maturityDate
      ? formatLedgerDateLabel(account.maturityDate)
      : formatLedgerDateLabel(defaultMat.toISOString().slice(0, 10));
    return { totalDays, elapsedDays, remainingDays, pct, openedLabel, maturityLabel };
  }, [account.openedDate, account.maturityDate]);

  const interestFromLedger = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.accountId === account.id &&
            t.amount > 0 &&
            (t.method === "Interest" || t.category.toLowerCase().includes("interest")),
        )
        .reduce((s, t) => s + t.amount, 0),
    [transactions, account.id],
  );

  const originalDeposit =
    account.originalPrincipal && account.originalPrincipal > 0
      ? account.originalPrincipal
      : Math.max(0, Math.round((account.balance - interestFromLedger) * 100) / 100);
  const accruedToDate = Math.max(0, Math.round((account.balance - originalDeposit) * 100) / 100);
  const projectedMaturityValue = Math.round(originalDeposit * (1 + apy / 100) * 100) / 100;
  const remainingInterest = Math.max(0, Math.round((projectedMaturityValue - account.balance) * 100) / 100);
  const earlyPenalty = Math.round(originalDeposit * (apy / 100) * (90 / 365) * 100) / 100;
  const todayFormatted = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const savePlan = (next: MaturityOption) => {
    setMaturityPlan(next);
    if (setCachedStateValue(CD_MATURITY_PLAN_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(CD_MATURITY_PLAN_KEY, next);
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* 1. Banner */}
      <AccountHeaderBanner
        account={account}
        accentLabel="Fixed-Rate Certificate of Deposit"
        rightStats={[
          { label: "Locked Rate", value: `${apy.toFixed(2)}% APY*`, sub: "Guaranteed until maturity" },
          { label: "Interest Earned", value: `+${formatCurrency(accruedToDate)}`, sub: "Compounded quarterly" },
          { label: "Maturity Date", value: termMetrics.maturityLabel, sub: `${termMetrics.remainingDays} days remaining` },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#/open-account"
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TrendingUpIcon className="h-4 w-4" />
              Open Additional CD
            </a>
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#dbe3e9] bg-[#f4f6f8] px-3.5 py-2 text-[11px] font-semibold text-[#51606c]">
              <ClockIcon className="h-4 w-4 text-[#fcb900]" />
              10-Day Grace Period Starts {termMetrics.maturityLabel}
            </span>
          </div>
        }
      />

      {/* 2. Workspace */}
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Left: Term Progress + CD Ledger */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Certificate Term Progress
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  {termMetrics.elapsedDays} of {termMetrics.totalDays} Days Elapsed ({termMetrics.pct}%)
                </h2>
              </div>
              <span className="rounded-xs bg-[#eef7fb] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#007db6]">
                {termMetrics.remainingDays} Days to Maturity
              </span>
            </div>

            <div className="mt-5 h-3.5 w-full overflow-hidden rounded-full bg-[#e5eaee]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#007db6] to-[#30bced]"
                style={{ width: `${termMetrics.pct}%` }}
              />
            </div>

            <div className="mt-2 flex justify-between text-[11px] font-semibold text-[#5b6770]">
              <span>Opened {termMetrics.openedLabel}</span>
              <span>Today · {todayFormatted}</span>
              <span className="font-bold text-[#011a29]">Matures {termMetrics.maturityLabel}</span>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Opening Principal
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(originalDeposit)}
                </p>
              </div>
              <div className="rounded-sm bg-[#eef7fb] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Projected Value at Maturity
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#007db6]">
                  {formatCurrency(projectedMaturityValue)}
                </p>
              </div>
              <div className="rounded-sm bg-[#f4fbf7] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#16794a]">
                  Remaining Yield to Accrue
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#16794a]">
                  +{formatCurrency(remainingInterest)}
                </p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title="Certificate Interest & Funding Ledger"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: Maturity Instructions + Early Withdrawal Disclosure + Statements */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  {termMetrics.maturityLabel} Disposition
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Maturity Instructions
                </h3>
              </div>
              <CalendarIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 space-y-2.5">
              {(
                [
                  {
                    id: "auto-renew",
                    title: "Auto-Renew Principal + Interest",
                    desc: "Roll full balance into a new 12-Month CD at the prevailing rate.",
                  },
                  {
                    id: "payout-interest",
                    title: "Renew Principal, Payout Interest",
                    desc: `Keep ${formatCurrency(originalDeposit)} in a new CD; transfer earned interest to your checking account.`,
                  },
                  {
                    id: "payout-all",
                    title: "Close & Transfer Full Proceeds",
                    desc: "Deposit principal + interest into a linked deposit account at maturity.",
                  },
                ] as const
              ).map((opt) => {
                const active = maturityPlan === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => savePlan(opt.id)}
                    className={`flex w-full items-start gap-3 rounded-sm border p-3.5 text-left transition-all ${
                      active
                        ? "border-[#007db6] bg-[#f2fafd] ring-1 ring-[#007db6]"
                        : "border-[#e5eaee] bg-white hover:border-[#007db6]/50"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        active ? "border-[#007db6] bg-[#007db6]" : "border-[#b9c6cc]"
                      }`}
                    >
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-[#011a29]">{opt.title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#5b6770]">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {savedNotice && (
              <p className="mt-3 flex items-center gap-1.5 rounded-sm bg-[#e6f4ea] px-3 py-2 text-xs font-bold text-[#16794a]">
                <CheckCircleIcon className="h-4 w-4" />
                Maturity preference saved
              </p>
            )}
          </div>

          {/* Early Withdrawal Estimator */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
              Term Terms & Disclosures
            </p>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
              Early Withdrawal Estimate
            </h3>
            <dl className="mt-3.5 divide-y divide-[#edf1f4] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Early Withdrawal Rule</dt>
                <dd className="font-bold text-[#011a29]">90 Days Simple Interest</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Est. Penalty Today</dt>
                <dd className="font-mono font-bold text-[#b3261e]">-{formatCurrency(earlyPenalty)}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Net Early Closeout Value</dt>
                <dd className="font-mono font-extrabold text-[#011a29]">
                  {formatCurrency(Math.max(0, account.balance - earlyPenalty))}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex items-start gap-2 rounded-sm bg-[#eef7fb] p-3 text-[11px] text-[#2c5266]">
              <ShieldIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007db6]" />
              <span>FDIC-insured up to applicable limits. Penalty waived during 10-day grace window.</span>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />
        </div>
      </div>
    </div>
  );
}
