import {
  formatCurrency,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { formatLedgerDateLabel, resolveActiveCustomer } from "../../lib/activeCustomer";
import { BuildingIcon, CheckCircleIcon } from "../icons";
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
  const remaining = Math.max(0, account.balance);
  const original = account.originalPrincipal && account.originalPrincipal > 0 ? account.originalPrincipal : Math.max(remaining, 1);
  const repaid = Math.max(0, original - remaining);
  const repaidPct = original > 0 ? Math.min(100, (repaid / original) * 100) : 0;
  const apr = account.apr ?? 6.65;
  const monthlyRate = apr / 100 / 12;
  const termMonths = 240;
  const monthlyPI =
    remaining > 0 && monthlyRate > 0
      ? Math.round(((original * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -termMonths))) * 100) / 100
      : 0;
  const borrowerName = account.entityName || resolveActiveCustomer().name || "Borrower";
  const maturityLabel = account.maturityDate ? formatLedgerDateLabel(account.maturityDate) : "20-Year Term";
  const nextDue = (() => {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  })();

  return (
    <div className="space-y-6">
      <AccountHeaderBanner
        account={account}
        accentLabel="Commercial Real Estate · Term Loan"
        rightStats={[
          { label: "Fixed Rate", value: `${apr.toFixed(2)}%`, sub: `Term · ${maturityLabel}` },
          { label: "Est. Monthly P&I", value: formatCurrency(monthlyPI), sub: remaining > 0 ? `Next due ${nextDue}` : "Paid in full" },
          { label: "Principal Repaid", value: `${repaidPct.toFixed(1)}%`, sub: formatCurrency(repaid) },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: account.id,
                  suggestedAmount: monthlyPI || remaining,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Make Loan Payment
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: account.id,
                  suggestedAmount: Math.min(remaining, 10000),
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
        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Amortization Progress
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  {account.name} · {borrowerName}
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
                  Original Note: {formatCurrency(account.originalPrincipal ?? remaining)}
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
                  Remaining Principal
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(remaining)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">Note {account.mask}</p>
              </div>
              <div className="rounded-sm bg-[#eef7fb] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Principal Paid to Date
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#007db6]">
                  {formatCurrency(repaid)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">{repaidPct.toFixed(1)}% retired</p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Interest Rate
                </p>
                <p className="mt-1 font-display text-xl font-black text-[#011a29]">{apr.toFixed(2)}%</p>
                <p className="mt-0.5 text-[10.5px] text-[#5b6770]">Fixed commercial rate</p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title="Commercial Loan Payment History"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        <div className="space-y-6">
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
              Loan Documentation & Terms
            </p>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
              Servicing Summary
            </h3>
            <dl className="mt-4 divide-y divide-[#edf1f4] text-xs">
              {[
                { k: "Borrower", v: borrowerName },
                { k: "Account Number", v: account.mask },
                { k: "Opened Date", v: account.openedDate ? formatLedgerDateLabel(account.openedDate) : "Active" },
                { k: "Standing", v: "Current" },
              ].map((row) => (
                <div key={row.k} className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#5b6770]">{row.k}</dt>
                  <dd className="inline-flex items-center gap-1 font-bold text-[#011a29]">
                    {row.v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />
        </div>
      </div>
    </div>
  );
}
