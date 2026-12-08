import { readPublishedRates } from "../../lib/rates";
import { useEffect, useState } from "react";
import {
  formatCurrency,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import { ShieldIcon } from "../icons";
import { RefreshIcon, SlidersIcon, TransferIcon, TrendingUpIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

const BIZ_SWEEP_PREFS_KEY = "boc-biz-sweep-prefs-v1";

export function BusinessSavingsView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const initial = getCachedStateValue<{
    autoSweep?: boolean;
    operatingPeg?: number;
    icsCoverage?: boolean;
  }>(BIZ_SWEEP_PREFS_KEY, {});
  const [autoSweep, setAutoSweep] = useState(Boolean(initial.autoSweep));
  const [operatingPeg, setOperatingPeg] = useState(initial.operatingPeg ?? 250000);
  const [icsCoverage, setIcsCoverage] = useState(initial.icsCoverage !== false);

  useEffect(() => {
    const refresh = () => {
      const next = getCachedStateValue<{
        autoSweep?: boolean;
        operatingPeg?: number;
        icsCoverage?: boolean;
      }>(BIZ_SWEEP_PREFS_KEY, {});
      setAutoSweep(Boolean(next.autoSweep));
      setOperatingPeg(next.operatingPeg ?? 250000);
      setIcsCoverage(next.icsCoverage !== false);
    };
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const persist = (patch: { autoSweep?: boolean; operatingPeg?: number; icsCoverage?: boolean }) => {
    const next = { autoSweep, operatingPeg, icsCoverage, ...patch };
    if (patch.autoSweep !== undefined) setAutoSweep(patch.autoSweep);
    if (patch.operatingPeg !== undefined) setOperatingPeg(patch.operatingPeg);
    if (patch.icsCoverage !== undefined) setIcsCoverage(patch.icsCoverage);
    if (setCachedStateValue(BIZ_SWEEP_PREFS_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(BIZ_SWEEP_PREFS_KEY, next);
    }
  };

  const apy = account.apy ?? readPublishedRates().moneyMarket;
  const estAnnualYield = Math.max(0, account.balance) * (apy / 100);
  const estMonthlyYield = estAnnualYield / 12;

  return (
    <div className="space-y-6">
      <AccountHeaderBanner
        account={account}
        accentLabel="Commercial Money Market"
        rightStats={[
          { label: "Commercial Yield", value: `${apy.toFixed(2)}% APY*`, sub: "Compounded monthly" },
          { label: "Est. Monthly Yield", value: formatCurrency(estMonthlyYield), sub: `${formatCurrency(estAnnualYield)} / yr` },
          { label: "FDIC Coverage", value: icsCoverage ? "ICS Network" : "Standard $250k", sub: "FDIC Insured" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "transfer",
                  defaultTo: account.id,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Transfer Into Reserve
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "transfer",
                  defaultFrom: account.id,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <TransferIcon className="h-4 w-4 text-[#007db6]" />
              Transfer to Operating
            </button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Left: Reserve Summary + Activity */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Treasury Liquidity Summary
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  {account.name} ({account.mask})
                </h2>
              </div>
              <TrendingUpIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-sm border border-[#e5eaee] bg-[#fafcfd] p-4">
                <p className="text-[11px] font-extrabold text-[#5b6770]">Available Liquidity</p>
                <p className="mt-2 font-display text-lg font-black tabular-nums text-[#011a29]">
                  {formatCurrency(account.available)}
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-[#5b6770]">Same-day internal transfer</p>
              </div>
              <div className="rounded-sm border border-[#e5eaee] bg-[#fafcfd] p-4">
                <p className="text-[11px] font-extrabold text-[#5b6770]">Projected 12-Mo Interest</p>
                <p className="mt-2 font-display text-lg font-black tabular-nums text-[#007db6]">
                  {formatCurrency(estAnnualYield)}
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-[#5b6770]">At {apy.toFixed(2)}% APY*</p>
              </div>
              <div className="rounded-sm border border-[#e5eaee] bg-[#fafcfd] p-4">
                <p className="text-[11px] font-extrabold text-[#5b6770]">Ledger Activity</p>
                <p className="mt-2 font-display text-lg font-black tabular-nums text-[#011a29]">
                  {transactions.length}
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-[#5b6770]">Recorded items</p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title={`${account.name} Activity`}
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: Treasury Sweep Configuration + ICS FDIC Protection + Statements */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Automated Liquidity
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Nightly Treasury Sweep Rules
                </h3>
              </div>
              <SlidersIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-sm border border-[#e5eaee] bg-[#f8fafb] p-3.5">
              <div>
                <p className="text-xs font-bold text-[#011a29]">Excess Balance Auto-Sweep</p>
                <p className="text-[10.5px] text-[#5b6770]">
                  {autoSweep
                    ? "Sweep idle funds above operating target from linked business checking"
                    : "Turn on to automatically sweep excess operating funds nightly"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoSweep}
                onClick={() => persist({ autoSweep: !autoSweep })}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  autoSweep ? "bg-[#007db6]" : "bg-[#c6d1d8]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    autoSweep ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>

            <div className={`mt-4 rounded-sm bg-[#f4f7f9] p-4 ${!autoSweep ? "opacity-50" : ""}`}>
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#011a29]">Operating Peg Floor</span>
                <span className="font-mono font-extrabold text-[#007db6]">
                  {formatCurrency(operatingPeg)}
                </span>
              </div>
              <input
                type="range"
                disabled={!autoSweep}
                min={50000}
                max={400000}
                step={25000}
                value={operatingPeg}
                onChange={(e) => persist({ operatingPeg: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[#007db6]"
              />
              <p className="mt-2 text-[11px] text-[#5b6770]">
                Operating balances above {formatCurrency(operatingPeg)} sweep nightly at 6:00 PM PT into this {apy.toFixed(2)}% APY reserve.
              </p>
            </div>
          </div>

          {/* IntraFi ICS Network */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Deposit Protection
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  IntraFi® ICS Extended FDIC
                </h3>
              </div>
              <ShieldIcon className="h-5 w-5 text-[#16794a]" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#5b6770]">
              Automatically place commercial reserve balances above $250,000 across participating FDIC-insured institutions while keeping a single Banc of California statement.
            </p>
            <div className="mt-4 flex items-center justify-between rounded-sm border border-[#c4e6d2] bg-[#f4fbf7] px-3.5 py-2.5 text-xs">
              <span className="font-bold text-[#16794a]">
                {icsCoverage ? "ICS Multi-Million Coverage Active" : "Standard $250,000 Coverage"}
              </span>
              <button
                type="button"
                onClick={() => persist({ icsCoverage: !icsCoverage })}
                className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[#007db6] hover:underline"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                Toggle
              </button>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />
        </div>
      </div>
    </div>
  );
}
