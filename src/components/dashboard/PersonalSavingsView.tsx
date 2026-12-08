import { readPublishedRates } from "../../lib/rates";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  formatCurrency,
  INITIAL_SAVINGS_GOALS,
  type AccountRecord,
  type SavingsGoal,
  type TransactionItem,
} from "../../data/dashboardData";
import { parseLedgerTimestamp } from "../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import { PiggyIcon, ShieldIcon } from "../icons";
import { PlusIcon, RefreshIcon, TransferIcon, TrendingUpIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

const SAVINGS_GOALS_KEY = "boc-savings-goals-v1";
const SAVINGS_PREFS_KEY = "boc-savings-prefs-v1";

export function PersonalSavingsView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [goals, setGoals] = useState<SavingsGoal[]>(() =>
    getCachedStateValue<SavingsGoal[]>(SAVINGS_GOALS_KEY, INITIAL_SAVINGS_GOALS),
  );
  const [addingGoal, setAddingGoal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTarget, setNewTarget] = useState("15000");

  // APY simulator state
  const [monthlyDeposit, setMonthlyDeposit] = useState(1500);
  const [months, setMonths] = useState(24);

  // Auto-save toggles (default off unless enabled by user)
  const initialPrefs = getCachedStateValue<{ monthlyAutoSave?: boolean; roundUps?: boolean }>(
    SAVINGS_PREFS_KEY,
    {},
  );
  const [monthlyAutoSave, setMonthlyAutoSave] = useState(Boolean(initialPrefs.monthlyAutoSave));
  const [roundUps, setRoundUps] = useState(Boolean(initialPrefs.roundUps));

  useEffect(() => {
    const refresh = () => {
      setGoals(getCachedStateValue<SavingsGoal[]>(SAVINGS_GOALS_KEY, INITIAL_SAVINGS_GOALS));
      const prefs = getCachedStateValue<{ monthlyAutoSave?: boolean; roundUps?: boolean }>(
        SAVINGS_PREFS_KEY,
        {},
      );
      setMonthlyAutoSave(Boolean(prefs.monthlyAutoSave));
      setRoundUps(Boolean(prefs.roundUps));
    };
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const persistPrefs = (nextMonthly: boolean, nextRoundUps: boolean) => {
    setMonthlyAutoSave(nextMonthly);
    setRoundUps(nextRoundUps);
    const payload = { monthlyAutoSave: nextMonthly, roundUps: nextRoundUps };
    if (setCachedStateValue(SAVINGS_PREFS_KEY, payload) || hasHydrationAttempted()) {
      syncKeyToDatabase(SAVINGS_PREFS_KEY, payload);
    }
  };

  const apy = account.apy ?? readPublishedRates().savings;
  const monthlyRate = apy / 100 / 12;

  // Compound interest projection
  const startingPrincipal = Math.max(0, account.balance);
  let projected = startingPrincipal;
  for (let m = 0; m < months; m++) {
    projected = (projected + monthlyDeposit) * (1 + monthlyRate);
  }
  const totalPrincipalAdded = monthlyDeposit * months;
  const projectedInterest = Math.max(0, projected - startingPrincipal - totalPrincipalAdded);
  const annualYieldEstimate = Math.max(0, account.balance) * (apy / 100);

  const ytdInterest = useMemo(() => {
    const curYear = new Date().getUTCFullYear();
    return transactions
      .filter((t) => {
        if (t.accountId !== account.id || t.amount <= 0) return false;
        const isInterest =
          t.method === "Interest" ||
          t.category.toLowerCase().includes("interest") ||
          t.merchant.toLowerCase().includes("interest");
        if (!isInterest) return false;
        const ts = parseLedgerTimestamp(t.date);
        return ts ? new Date(ts).getUTCFullYear() === curYear : true;
      })
      .reduce((s, t) => s + t.amount, 0);
  }, [transactions, account.id]);

  const nextCreditLabel = useMemo(() => {
    const now = new Date();
    const mEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
    return mEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }, []);

  const addGoal = (e: FormEvent) => {
    e.preventDefault();
    const targetNum = Number.parseFloat(newTarget);
    if (!newName.trim() || Number.isNaN(targetNum) || targetNum <= 0) return;
    const targetDt = new Date();
    targetDt.setUTCFullYear(targetDt.getUTCFullYear() + 1);
    const nextGoals: SavingsGoal[] = [
      ...goals,
      {
        id: `g-${Date.now()}`,
        name: newName.trim(),
        target: targetNum,
        saved: 0,
        targetDate: targetDt.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }),
        monthlyAuto: 250,
      },
    ];
    setGoals(nextGoals);
    if (setCachedStateValue(SAVINGS_GOALS_KEY, nextGoals) || hasHydrationAttempted()) {
      syncKeyToDatabase(SAVINGS_GOALS_KEY, nextGoals);
    }
    setNewName("");
    setNewTarget("15000");
    setAddingGoal(false);
  };

  return (
    <div className="space-y-6">
      {/* 1. Account Banner */}
      <AccountHeaderBanner
        account={account}
        accentLabel="High-Yield Savings"
        rightStats={[
          { label: "Current Yield", value: `${apy.toFixed(2)}% APY*`, sub: "Compounded daily" },
          { label: "Interest Earned YTD", value: formatCurrency(ytdInterest), sub: `Next credit ${nextCreditLabel}` },
          { label: "Est. 12-Mo Interest", value: formatCurrency(annualYieldEstimate), sub: "At current balance" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "transfer", defaultTo: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Deposit to Savings
            </button>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "transfer", defaultFrom: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <TransferIcon className="h-4 w-4 text-[#007db6]" />
              Transfer From Savings
            </button>
          </>
        }
      />

      {/* 2. Workspace Grid */}
      <div className="grid gap-6 xl:grid-cols-[1.45fr_1.05fr]">
        {/* Left: Savings Goals + Ledger */}
        <div className="space-y-6">
          {/* Savings Goals Tracker */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Dedicated Goal Buckets
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  Personal Savings Goals
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingGoal(!addingGoal)}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#001b2c] px-3.5 py-2 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#007db6]"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                {addingGoal ? "Cancel" : "New Goal"}
              </button>
            </div>

            {addingGoal && (
              <form
                onSubmit={addGoal}
                className="mt-4 grid gap-3 rounded-sm border border-[#c9d4dc] bg-[#f4f7f9] p-4 sm:grid-cols-[1fr_140px_auto]"
              >
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Goal name (e.g. Solar Upgrade)"
                  className="h-10 rounded-sm border border-[#cfd8de] bg-white px-3 text-xs text-[#011a29] outline-none focus:border-[#007db6]"
                  required
                />
                <input
                  type="number"
                  min="100"
                  step="100"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  placeholder="Target $"
                  className="h-10 rounded-sm border border-[#cfd8de] bg-white px-3 font-mono text-xs font-bold text-[#011a29] outline-none focus:border-[#007db6]"
                  required
                />
                <button
                  type="submit"
                  className="h-10 rounded-sm bg-[#007db6] px-4 text-[11px] font-extrabold uppercase tracking-wider text-white hover:bg-[#00608c]"
                >
                  Save Goal
                </button>
              </form>
            )}

            <div className="mt-5 space-y-4">
              {goals.map((g) => {
                const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
                return (
                  <div
                    key={g.id}
                    className="rounded-sm border border-[#e5eaee] bg-[#fafcfd] p-4 transition-colors hover:border-[#007db6]/50"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PiggyIcon className="h-4 w-4 text-[#007db6]" />
                        <h3 className="text-sm font-extrabold text-[#011a29]">{g.name}</h3>
                      </div>
                      <p className="text-xs font-extrabold tabular-nums text-[#011a29]">
                        {formatCurrency(g.saved)}{" "}
                        <span className="font-semibold text-[#5b6770]">/ {formatCurrency(g.target)}</span>
                      </p>
                    </div>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#e3eaef]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#007db6] to-[#30bced] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5b6770]">
                      <span className="font-bold text-[#007db6]">{pct}% funded</span>
                      <span>
                        Target {g.targetDate} · Auto-save {formatCurrency(g.monthlyAuto)}/mo
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <TransactionLedger
            title="Savings & Dividend History"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: APY Growth Calculator + Auto-Save Rules + Statements */}
        <div className="space-y-6">
          {/* Interactive Compounding APY Growth Simulator */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Yield Projection
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  {apy.toFixed(2)}% APY Growth Simulator
                </h3>
              </div>
              <TrendingUpIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 rounded-sm bg-[#001b2c] p-5 text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7ed3f2]">
                Projected Balance in {months} Months
              </p>
              <p className="mt-1 font-display text-3xl font-black tabular-nums text-white">
                {formatCurrency(projected)}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-white/55">Deposits Added</p>
                  <p className="mt-0.5 font-bold tabular-nums">{formatCurrency(totalPrincipalAdded)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-white/55">Interest Earned</p>
                  <p className="mt-0.5 font-extrabold tabular-nums text-[#3ee089]">
                    +{formatCurrency(projectedInterest)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#011a29]">Monthly Contribution</span>
                  <span className="font-mono font-extrabold text-[#007db6]">
                    {formatCurrency(monthlyDeposit)}/mo
                  </span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={5000}
                  step={100}
                  value={monthlyDeposit}
                  onChange={(e) => setMonthlyDeposit(Number(e.target.value))}
                  className="mt-2 w-full accent-[#007db6]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#011a29]">Time Horizon</span>
                  <span className="font-mono font-extrabold text-[#007db6]">{months} Months</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={60}
                  step={6}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="mt-2 w-full accent-[#007db6]"
                />
              </div>
            </div>
          </div>

          {/* Auto-Save Rules */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Automated Savings
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Auto-Save Rules
                </h3>
              </div>
              <RefreshIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-sm border border-[#e5eaee] p-3.5">
                <div>
                  <p className="text-xs font-bold text-[#011a29]">Monthly Auto-Transfer</p>
                  <p className="text-[10.5px] text-[#5b6770]">
                    {monthlyAutoSave
                      ? "Recurring monthly transfer from linked deposit account"
                      : "Turn on to schedule automatic monthly savings transfers"}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={monthlyAutoSave}
                  onClick={() => persistPrefs(!monthlyAutoSave, roundUps)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    monthlyAutoSave ? "bg-[#007db6]" : "bg-[#c6d1d8]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                      monthlyAutoSave ? "translate-x-4.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-sm border border-[#e5eaee] p-3.5">
                <div>
                  <p className="text-xs font-bold text-[#011a29]">Debit Card Round-Ups</p>
                  <p className="text-[10.5px] text-[#5b6770]">Sweep spare change into savings weekly</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={roundUps}
                  onClick={() => persistPrefs(monthlyAutoSave, !roundUps)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    roundUps ? "bg-[#007db6]" : "bg-[#c6d1d8]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                      roundUps ? "translate-x-4.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />

          <div className="flex items-start gap-3 rounded-sm border border-[#d6e9f2] bg-[#eef7fb] p-4 text-[11px] text-[#2c5266]">
            <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#007db6]" />
            <span>
              *APY is provided for account planning. Balances up to $250,000 per depositor are insured by the FDIC.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
