import { useState } from "react";
import {
  formatCurrency,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { ShieldIcon } from "../icons";
import { RefreshIcon, SlidersIcon, TransferIcon, TrendingUpIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

export function BusinessSavingsView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [autoSweep, setAutoSweep] = useState(true);
  const [operatingPeg, setOperatingPeg] = useState(250000);
  const [icsCoverage, setIcsCoverage] = useState(true);

  const apy = account.apy ?? 4.15;
  const estAnnualYield = account.balance * (apy / 100);
  const estMonthlyYield = estAnnualYield / 12;

  const reserves = [
    { name: "Federal & CA Tax Escrow", amount: Math.round(account.balance * 0.34), color: "#007db6" },
    { name: "Cold-Chain Equipment CapEx", amount: Math.round(account.balance * 0.41), color: "#30bced" },
    { name: "Seasonal Working Capital Cushion", amount: Math.round(account.balance * 0.25), color: "#516f82" },
  ];

  return (
    <div className="space-y-6">
      <AccountHeaderBanner
        account={account}
        accentLabel="Commercial Money Market"
        rightStats={[
          { label: "Commercial Yield", value: `${apy.toFixed(2)}% APY*`, sub: "Tier 3 ($250k+ balance)" },
          { label: "Est. Monthly Yield", value: formatCurrency(estMonthlyYield), sub: `${formatCurrency(estAnnualYield)} / yr` },
          { label: "FDIC Coverage", value: icsCoverage ? "ICS Network" : "Standard $250k", sub: "100% Insured Coverage" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "transfer",
                  defaultFrom: "business-checking",
                  defaultTo: "business-savings",
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Transfer From Operating
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "transfer",
                  defaultFrom: "business-savings",
                  defaultTo: "business-checking",
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <TransferIcon className="h-4 w-4 text-[#007db6]" />
              Liquidate to Business Checking
            </button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Left: Reserve Distribution + Activity */}
        <div className="space-y-6">
          {/* Reserve Breakdown */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Treasury Liquidity Map
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  Commercial Reserve Allocation
                </h2>
              </div>
              <TrendingUpIcon className="h-5 w-5 text-[#007db6]" />
            </div>

            {/* Stacked Progress Bar */}
            <div className="mt-5 flex h-4 w-full overflow-hidden rounded-sm bg-[#e9ebed]">
              {reserves.map((r) => (
                <div
                  key={r.name}
                  style={{
                    width: `${(r.amount / Math.max(account.balance, 1)) * 100}%`,
                    backgroundColor: r.color,
                  }}
                  title={`${r.name}: ${formatCurrency(r.amount)}`}
                />
              ))}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {reserves.map((r) => (
                <div key={r.name} className="rounded-sm border border-[#e5eaee] bg-[#fafcfd] p-4">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: r.color }} />
                    <p className="text-[11px] font-extrabold text-[#011a29]">{r.name}</p>
                  </div>
                  <p className="mt-2 font-display text-lg font-black tabular-nums text-[#011a29]">
                    {formatCurrency(r.amount)}
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-[#5b6770]">
                    {Math.round((r.amount / Math.max(account.balance, 1)) * 100)}% of reserve
                  </p>
                </div>
              ))}
            </div>
          </div>

          <TransactionLedger
            title="Money Market & Sweep Activity"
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
                  Sweep idle funds above target from Checking •••• 9340
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoSweep}
                onClick={() => setAutoSweep(!autoSweep)}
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
                min={100000}
                max={400000}
                step={25000}
                value={operatingPeg}
                onChange={(e) => setOperatingPeg(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#007db6]"
              />
              <p className="mt-2 text-[11px] text-[#5b6770]">
                Balances in Business Checking above {formatCurrency(operatingPeg)} sweep nightly at
                6:00 PM PT into this 4.15% APY reserve.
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
              Automatically place commercial reserve balances above $250,000 across participating
              FDIC-insured institutions while keeping a single Banc of California statement.
            </p>
            <div className="mt-4 flex items-center justify-between rounded-sm border border-[#c4e6d2] bg-[#f4fbf7] px-3.5 py-2.5 text-xs">
              <span className="font-bold text-[#16794a]">
                {icsCoverage ? "ICS Multi-Million Coverage Active" : "Standard $250,000 Coverage"}
              </span>
              <button
                type="button"
                onClick={() => setIcsCoverage(!icsCoverage)}
                className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[#007db6] hover:underline"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                Toggle
              </button>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} />
        </div>
      </div>
    </div>
  );
}
