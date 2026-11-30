import { BancCard } from "./BancCard";
import { useState } from "react";
import {
  formatCurrency,
  INITIAL_EMPLOYEE_CARDS,
  type AccountRecord,
  type EmployeeCard,
  type TransactionItem,
} from "../../data/dashboardData";
import { navigate } from "../../lib/router";
import { CheckCircleIcon, LockKeyIcon } from "../icons";
import { AwardIcon, SnowflakeIcon, TransferIcon } from "./DashboardIcons";
import { AccountHeaderBanner, StatementsCard, TransactionLedger } from "./DashboardShared";
import { AnimatedSuccessCheck, TransactionProcessingState } from "./TransactionAnimations";
import { CorpCardApp } from "./mobile/MobileCorporateCard";
import type { ActionModalKind, TransferPayload } from "./TransferModal";

export function BusinessCardView({
  account,
  transactions,
  onOpenModal,
  onExecuteTransfer,
}: {
  account: AccountRecord;
  transactions: TransactionItem[];
  onOpenModal: (m: ActionModalKind) => void;
  onExecuteTransfer: (payload: TransferPayload) => void;
}) {
  const [empCards, setEmpCards] = useState<EmployeeCard[]>(INITIAL_EMPLOYEE_CARDS);
  const [rewardPoints, setRewardPoints] = useState(148920);
  const [redeemedNotice, setRedeemedNotice] = useState(false);
  const [confirmingRedeem, setConfirmingRedeem] = useState(false);
  const [redeemStage, setRedeemStage] = useState<null | "processing" | "done">(null);

  const limit = account.creditLimit ?? 75000;
  const utilization = Math.min(100, (account.balance / limit) * 100);
  const cashValue = rewardPoints / 100; // 1 pt = $0.01

  const toggleFreeze = (id: string) => {
    setEmpCards((prev) => prev.map((c) => (c.id === id ? { ...c, frozen: !c.frozen } : c)));
  };

  const redeemPoints = () => {
    if (rewardPoints < 50000) return;
    setConfirmingRedeem(false);
    setRedeemStage("processing");
    window.setTimeout(() => {
      const creditAmount = 500;
      setRewardPoints((p) => p - 50000);
      onExecuteTransfer({
        fromId: "external",
        toId: "business-card",
        amount: creditAmount,
        memo: "BancEdge® Rewards Redemption (50,000 pts)",
        merchantLabel: "BancEdge® Cash Back Statement Credit",
        method: "Reward Credit",
      });
      setRedeemStage("done");
      setRedeemedNotice(true);
      setTimeout(() => setRedeemedNotice(false), 4500);
    }, 1850);
  };

  const spendCategories = [
    { name: "Supplies & Packaging", amount: 3925.0, color: "#007db6" },
    { name: "Fleet & Fuel", amount: 2418.75, color: "#30bced" },
    { name: "Marketing & Ads", amount: 2000.0, color: "#516f82" },
    { name: "Cloud & Software", amount: 1842.5, color: "#fcb900" },
    { name: "Business Travel", amount: 1294.0, color: "#001b2c" },
  ];
  const totalCatSpend = spendCategories.reduce((s, c) => s + c.amount, 0);

  return (
    <div className="space-y-6">
      {/* 1. Banner */}
      <AccountHeaderBanner
        account={account}
        accentLabel="BancEdge® Commercial Visa"
        rightStats={[
          { label: "Credit Limit", value: formatCurrency(limit), sub: `${utilization.toFixed(1)}% utilized` },
          { label: "Rewards Points", value: rewardPoints.toLocaleString("en-US"), sub: `≈ ${formatCurrency(cashValue)} value` },
          { label: "Payment Due", value: "Mar 10, 2026", sub: "AutoPay Full Statement" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: "business-card",
                  fromId: "business-checking",
                  suggestedAmount: account.balance,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Pay Card from Business Checking
            </button>
            {confirmingRedeem ? (
              <>
                <button
                  type="button"
                  onClick={redeemPoints}
                  className="inline-flex items-center gap-2 rounded-full bg-[#7a5d00] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#5f4800]"
                >
                  <AwardIcon className="h-4 w-4" />
                  Confirm: Redeem 50,000 pts for $500?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingRedeem(false)}
                  className="rounded-full border border-[#cdd7de] px-4 py-2.5 text-[12px] font-bold text-[#5b6770] transition-colors hover:border-[#b3261e] hover:text-[#b3261e]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={rewardPoints < 50000}
                onClick={() => setConfirmingRedeem(true)}
                className="inline-flex items-center gap-2 rounded-full border border-[#e8d48a] bg-[#fdf3cb] px-5 py-2.5 text-[12px] font-bold text-[#7a5d00] transition-colors hover:bg-[#fcb900] hover:text-[#12242f] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <AwardIcon className="h-4 w-4" />
                Redeem $500 Statement Credit (50k pts)
              </button>
            )}
          </>
        }
      />

      {redeemedNotice && (
        <div className="flex items-center gap-2 rounded-sm border-l-4 border-[#16794a] bg-[#f4fbf7] px-5 py-3 text-xs font-bold text-[#16794a]">
          <CheckCircleIcon className="h-4 w-4" />
          50,000 BancEdge® points redeemed! A $500.00 statement credit has been posted to your card balance.
        </div>
      )}

      {/* 2. Workspace */}
      <div className="grid gap-6 xl:grid-cols-[1.45fr_1.05fr]">
        {/* Left: Interactive Corporate Card 6954 Portal (Overview / Budgets / Virtual Cards / Transactions) + Employee Cards */}
        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl border border-[#dce3e8] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-[#e8ecf1] bg-[#f8fafc] px-5 py-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Interactive Card App · Corporate Card 6954
                </p>
                <p className="text-xs font-semibold text-[#5b6770]">
                  Includes Overview, Budgets, Virtual Cards, Transactions &amp; Home → User Dashboard
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("#/dashboard")}
                className="rounded-full bg-[#092238] px-3.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#007db6]"
              >
                ← User Dashboard
              </button>
            </div>
            <div className="mx-auto max-w-[440px] border-x border-[#edf1f5]">
              <CorpCardApp
                onGoHome={() => navigate("#/dashboard")}
                transactions={transactions}
                onOpenModal={onOpenModal}
                defaultTab="transactions"
                embeddedInFrame
              />
            </div>
          </div>
          {/* Employee Card Controls */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <img
                  src="/real/Logo_BancEdge_Gradient-v1.svg"
                  alt="BancEdge"
                  className="mb-1 h-7 w-auto object-contain"
                />
                <h2 className="font-display text-lg font-extrabold text-[#011a29]">
                  Employee Cards & Monthly Spend Caps ({empCards.length})
                </h2>
              </div>
              <img
                src="/real/BancEdge-CC-Icon-v1-tight.svg"
                alt=""
                className="h-9 w-9 object-contain"
              />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {empCards.map((c) => {
                const pct = Math.min(100, Math.round((c.monthSpend / c.monthlyLimit) * 100));
                return (
                  <div
                    key={c.id}
                    className={`rounded-sm border p-4 transition-all ${
                      c.frozen
                        ? "border-[#f0c4c2] bg-[#fef7f7]"
                        : "border-[#e5eaee] bg-[#fafcfd] hover:border-[#007db6]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-[#011a29]">{c.holder}</p>
                        <p className="text-[11px] text-[#5b6770]">{c.role}</p>
                      </div>
                      <span className="rounded-xs bg-[#001b2c] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        •••• {c.last4}
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-bold tabular-nums text-[#011a29]">
                          {formatCurrency(c.monthSpend)} spent
                        </span>
                        <span className="font-semibold text-[#5b6770]">
                          Cap {formatCurrency(c.monthlyLimit)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#e5eaee]">
                        <div
                          className={`h-full rounded-full ${c.frozen ? "bg-[#b3261e]" : "bg-[#007db6]"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between pt-1">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider ${
                          c.frozen ? "text-[#b3261e]" : "text-[#16794a]"
                        }`}
                      >
                        {c.frozen ? (
                          <>
                            <SnowflakeIcon className="h-3 w-3" /> Frozen
                          </>
                        ) : (
                          <>
                            <span className="h-1.5 w-1.5 rounded-full bg-[#16794a]" /> Active
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFreeze(c.id)}
                        className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider transition-colors ${
                          c.frozen
                            ? "bg-[#007db6] text-white hover:bg-[#00608c]"
                            : "border border-[#cfd8de] bg-white text-[#011a29] hover:border-[#b3261e] hover:text-[#b3261e]"
                        }`}
                      >
                        <LockKeyIcon className="h-3 w-3" />
                        {c.frozen ? "Unlock Card" : "Freeze Card"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <TransactionLedger
            title="BancEdge® Card Transactions (All Employee Cards)"
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right: Visual Commercial Card + Spend Breakdown + Rewards Vault + Statements */}
        <div className="space-y-6">
          {/* Metallic Commercial Card Preview */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
              Commercial Card Program
            </p>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
              BancEdge® Rewards Visa
            </h3>

            <div className="mt-4">
              <BancCard holder="Account Holder" last4="3091" expiry="08/29" variant="commercial" productLabel="commercial" />
            </div>

            {/* Category Spend Breakdown */}
            <div className="mt-5">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#5b6770]">
                Cycle Spend by Category
              </p>
              <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-sm bg-[#e5eaee]">
                {spendCategories.map((c) => (
                  <div
                    key={c.name}
                    style={{ width: `${(c.amount / totalCatSpend) * 100}%`, backgroundColor: c.color }}
                    title={`${c.name}: ${formatCurrency(c.amount)}`}
                  />
                ))}
              </div>
              <ul className="mt-3.5 space-y-2 text-xs">
                {spendCategories.map((c) => (
                  <li key={c.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold text-[#011a29]">
                      <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: c.color }} />
                      {c.name}
                    </span>
                    <span className="font-mono font-bold text-[#011a29]">{formatCurrency(c.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <StatementsCard accountName={`${account.name} ${account.mask}`} />
        </div>
      </div>

      {redeemStage && (
        <div
          className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-[#001b2c]/70 p-4 backdrop-blur-xs"
          onClick={() => redeemStage === "done" && setRedeemStage(null)}
        >
          <div
            className="anim-modal w-full max-w-md rounded-2xl border-t-4 border-[#fcb900] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {redeemStage === "processing" ? (
              <TransactionProcessingState
                kind="reward"
                title="Redeeming BancEdge® rewards…"
                subtitle="Applying $500.00 statement credit to card •••• 3091"
                amountLabel="$500.00"
              />
            ) : (
              <div className="anim-stage py-4 text-center">
                <AnimatedSuccessCheck />
                <h3 className="mt-4 font-display text-lg font-extrabold text-[#12242f]">
                  $500.00 Statement Credit Applied!
                </h3>
                <p className="mt-1.5 text-xs text-[#5b6770]">
                  50,000 BancEdge® points redeemed. Your statement balance has been updated immediately.
                </p>
                <button
                  type="button"
                  onClick={() => setRedeemStage(null)}
                  className="press mt-6 w-full rounded-full bg-[#007db6] py-3 text-xs font-bold text-white hover:bg-[#00608c]"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
