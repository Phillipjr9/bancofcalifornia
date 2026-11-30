import { useState } from "react";
import {
  formatCurrency,
  RELATIONSHIP_BANKERS,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { BuildingIcon, CheckCircleIcon, MailIcon, PhoneIcon } from "../icons";
import { TransferIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

export function CommercialLoanView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [inquirySent, setInquirySent] = useState(false);

  const original = account.originalPrincipal ?? 950000;
  const remaining = account.balance;
  const repaid = Math.max(0, original - remaining);
  const repaidPct = Math.min(100, (repaid / original) * 100);
  const appraisedValue = 1450000;
  const ltv = (remaining / appraisedValue) * 100;
  const banker = RELATIONSHIP_BANKERS.cre;

  return (
    <div className="space-y-6">
      <AccountHeaderBanner
        account={account}
        accentLabel="Commercial Real Estate · SBA 504"
        rightStats={[
          { label: "Fixed Rate", value: `${(account.apr ?? 6.65).toFixed(2)}%`, sub: "Matures Jun 01, 2038" },
          { label: "Monthly P&I", value: "$7,940.00", sub: "Next draft Mar 01, 2026" },
          { label: "Current LTV", value: `${ltv.toFixed(1)}%`, sub: "Appraised $1.45M" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: "commercial-loan",
                  fromId: "business-checking",
                  suggestedAmount: 7940,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Make Loan Payment from Business Checking
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: "commercial-loan",
                  fromId: "business-checking",
                  suggestedAmount: 15000,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <BuildingIcon className="h-4 w-4 text-[#007db6]" />
              Make Extra Principal Curtailment
            </button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Left: Amortization & Collateral + Ledger */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Collateral & Amortization Progress
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  Irvine Industrial Park — Unit 4B (Owner-Occupied Warehouse)
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xs bg-[#e6f4ea] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#16794a]">
                <CheckCircleIcon className="h-3.5 w-3.5" /> In Good Standing
              </span>
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#011a29]">
                  Principal Repaid: {formatCurrency(repaid)} ({repaidPct.toFixed(1)}%)
                </span>
                <span className="font-semibold text-[#5b6770]">
                  Original Note: {formatCurrency(original)}
                </span>
              </div>
              <div className="mt-2 h-3.5 w-full overflow-hidden rounded-full bg-[#e5eaee]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#001b2c] via-[#007db6] to-[#30bced]"
                  style={{ width: `${repaidPct}%` }}
                />
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Property Appraisal
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(appraisedValue)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">18,400 sq ft cold-storage</p>
              </div>
              <div className="rounded-sm bg-[#eef7fb] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Estimated Equity
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#007db6]">
                  {formatCurrency(appraisedValue - remaining)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">Loan-to-Value: {ltv.toFixed(1)}%</p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Prepayment Schedule
                </p>
                <p className="mt-1 font-display text-xl font-black text-[#011a29]">Step-Down</p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">No penalty after Year 5</p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title="Commercial Real Estate Loan History"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: Compliance Checklist + CRE Banker + Statements */}
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
              Loan Documentation & Covenants
            </p>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
              Annual Compliance Status
            </h3>
            <dl className="mt-4 divide-y divide-[#edf1f4] text-xs">
              {[
                { k: "Commercial Hazard & Liability COI", v: "Verified thru Nov 2026" },
                { k: "2025 CPA Reviewed Financials", v: "Received Jan 28, 2026" },
                { k: "DSCR Covenant (Min 1.25x)", v: "2.40x — Compliant" },
                { k: "Owner-Occupancy Requirement", v: "100% Occupied" },
              ].map((row) => (
                <div key={row.k} className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#5b6770]">{row.k}</dt>
                  <dd className="inline-flex items-center gap-1 font-bold text-[#16794a]">
                    <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />
                    {row.v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Dedicated CRE Banker */}
          <div className="overflow-hidden rounded-sm border border-[#dce3e8] bg-white shadow-xs">
            <div className="bg-[#516f82] px-5 py-4 text-white">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#cde8f5]">
                Commercial Real Estate Team
              </p>
              <div className="mt-3 flex items-center gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#30bced] bg-[#001b2c] font-display text-sm font-black text-white">
                  {banker.initials}
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold leading-tight">{banker.name}</h3>
                  <p className="text-[11px] text-white/80">{banker.title}</p>
                </div>
              </div>
            </div>
            <div className="space-y-2.5 p-5 text-xs">
              <p className="text-[11px] font-semibold text-[#5b6770]">{banker.office}</p>
              <div className="flex items-center gap-2 font-bold text-[#011a29]">
                <PhoneIcon className="h-3.5 w-3.5 text-[#007db6]" />
                <span>{banker.phone}</span>
              </div>
              <div className="flex items-center gap-2 text-[#5b6770]">
                <MailIcon className="h-3.5 w-3.5 text-[#007db6]" />
                <span className="truncate">{banker.email}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInquirySent(true);
                  setTimeout(() => setInquirySent(false), 2600);
                }}
                className="mt-2 w-full rounded-sm bg-[#001b2c] py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#007db6]"
              >
                {inquirySent ? "Payoff Quote Requested" : "Request Official Payoff Quote"}
              </button>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} />
        </div>
      </div>
    </div>
  );
}
