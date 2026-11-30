import { useState } from "react";
import {
  formatCurrency,
  RELATIONSHIP_BANKERS,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { CheckCircleIcon, MailIcon, PhoneIcon } from "../icons";
import { LandmarkIcon, TransferIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import type { ActionModalKind } from "./TransferModal";

export function BusinessCreditView({
  account,
  transactions,
  onOpenModal,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
}) {
  const [contactSent, setContactSent] = useState(false);

  const limit = account.creditLimit ?? 250000;
  const drawn = account.balance;
  const available = account.available;
  const utilization = Math.min(100, (drawn / limit) * 100);
  const apr = account.apr ?? 7.25;
  const monthlyInterest = (drawn * (apr / 100)) / 12;
  const officer = RELATIONSHIP_BANKERS.credit;

  return (
    <div className="space-y-6">
      <AccountHeaderBanner
        account={account}
        accentLabel="Commercial Revolving Credit Line"
        rightStats={[
          { label: "Total Credit Limit", value: formatCurrency(limit), sub: "Maturity Dec 31, 2027" },
          { label: "Current APR", value: `${apr.toFixed(2)}%`, sub: "Prime + 0.50% Variable" },
          { label: "Next Interest Due", value: formatCurrency(monthlyInterest), sub: "Auto-draft Mar 15, 2026" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "credit-draw", mode: "draw" })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <LandmarkIcon className="h-4 w-4" />
              Request Working Capital Draw
            </button>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "credit-draw", mode: "repay" })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <TransferIcon className="h-4 w-4 text-[#007db6]" />
              Make Principal Repayment
            </button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Left: Utilization Bar + Draw/Repayment Ledger */}
        <div className="space-y-6">
          {/* Credit Facility Utilization Panel */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Revolving Credit Utilization
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-[#011a29]">
                  {utilization.toFixed(1)}% of {formatCurrency(limit)} Facility Drawn
                </h2>
              </div>
              <span
                className={`rounded-xs px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                  utilization < 50
                    ? "bg-[#e6f4ea] text-[#16794a]"
                    : utilization < 80
                      ? "bg-[#fff6dc] text-[#9b6d00]"
                      : "bg-[#fdecec] text-[#b3261e]"
                }`}
              >
                {utilization < 50 ? "Healthy Utilization" : utilization < 80 ? "Moderate Usage" : "High Usage"}
              </span>
            </div>

            <div className="mt-5 h-4 w-full overflow-hidden rounded-sm bg-[#e5eaee]">
              <div
                className="h-full bg-gradient-to-r from-[#007db6] to-[#30bced] transition-all duration-500"
                style={{ width: `${utilization}%` }}
              />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Principal Drawn
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(drawn)}
                </p>
              </div>
              <div className="rounded-sm bg-[#eef7fb] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#007db6]">
                  Available to Draw
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#007db6]">
                  {formatCurrency(available)}
                </p>
              </div>
              <div className="rounded-sm bg-[#f4f7f9] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">
                  Est. Monthly Interest
                </p>
                <p className="mt-1 font-display text-xl font-black tabular-nums text-[#011a29]">
                  {formatCurrency(monthlyInterest)}
                </p>
              </div>
            </div>
          </div>

          <TransactionLedger
            title="Draw & Repayment History"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: Covenant Status + Loan Officer + Statements */}
        <div className="space-y-6">
          {/* Loan Terms & Covenants */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
              Facility Compliance
            </p>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
              Credit Agreement Summary
            </h3>
            <dl className="mt-4 divide-y divide-[#edf1f4] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Borrower Entity</dt>
                <dd className="font-bold text-[#011a29]">Golden Coast Provisions LLC</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Rate Index</dt>
                <dd className="font-bold text-[#011a29]">WSJ Prime + 0.50%</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Maturity / Renewal</dt>
                <dd className="font-bold text-[#011a29]">Dec 31, 2027</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Annual 30-Day Clean-Down</dt>
                <dd className="inline-flex items-center gap-1 font-bold text-[#16794a]">
                  <CheckCircleIcon className="h-3.5 w-3.5" /> Satisfied
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#5b6770]">Debt Service Coverage</dt>
                <dd className="inline-flex items-center gap-1 font-bold text-[#16794a]">
                  <CheckCircleIcon className="h-3.5 w-3.5" /> 2.4x (Min 1.25x)
                </dd>
              </div>
            </dl>
          </div>

          {/* Commercial Loan Officer Card */}
          <div className="overflow-hidden rounded-sm border border-[#dce3e8] bg-white shadow-xs">
            <div className="bg-[#001b2c] px-5 py-4 text-white">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#7ed3f2]">
                Commercial Credit Officer
              </p>
              <div className="mt-3 flex items-center gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#fcb900] bg-[#007db6] font-display text-sm font-black text-white">
                  {officer.initials}
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold leading-tight">{officer.name}</h3>
                  <p className="text-[11px] text-white/75">{officer.title}</p>
                </div>
              </div>
            </div>
            <div className="space-y-2.5 p-5 text-xs">
              <p className="text-[11px] font-semibold text-[#5b6770]">{officer.office}</p>
              <div className="flex items-center gap-2 font-bold text-[#011a29]">
                <PhoneIcon className="h-3.5 w-3.5 text-[#007db6]" />
                <span>{officer.phone}</span>
              </div>
              <div className="flex items-center gap-2 text-[#5b6770]">
                <MailIcon className="h-3.5 w-3.5 text-[#007db6]" />
                <span className="truncate">{officer.email}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setContactSent(true);
                  setTimeout(() => setContactSent(false), 2600);
                }}
                className="mt-2 w-full rounded-sm bg-[#007db6] py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#00608c]"
              >
                {contactSent ? "Line Increase Inquiry Sent" : "Request Credit Limit Review"}
              </button>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} />
        </div>
      </div>
    </div>
  );
}
