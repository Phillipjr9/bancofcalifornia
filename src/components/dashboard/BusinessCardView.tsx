import { BancCard } from "./BancCard";
import { useEffect, useMemo, useState } from "react";
import {
  formatCurrency,
  type AccountRecord,
  type EmployeeCard,
  type TransactionItem,
} from "../../data/dashboardData";
import { customerIdentityTokens, parseLedgerTimestamp, resolveActiveCustomer } from "../../lib/activeCustomer";
import { getCachedStateValue, hasHydrationAttempted, setCachedStateValue, syncKeyToDatabase } from "../../lib/dbSync";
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
  const generatedEmployeeCards = useMemo<EmployeeCard[]>(() => {
    const active = resolveActiveCustomer();
    const ownerTokens = new Set(customerIdentityTokens(active, { includeName: false }));
    const adminCards = getCachedStateValue<EmployeeCard[]>("banc-admin:cards-v2", []);
    // Match on any identity form (id, email, username) so a card issued to this
    // customer is never hidden just because the session resolved a different shape.
    const customerAdminCards = Array.isArray(adminCards)
      ? adminCards.filter(
          (c) => !c.customerId || ownerTokens.has(c.customerId.trim().toLowerCase()),
        )
      : [];
    if (customerAdminCards.length > 0) {
      return customerAdminCards;
    }

    const grouped = new Map<string, EmployeeCard>();
    for (const tx of transactions) {
      if (!tx.cardholder) continue;
      const holderRaw = tx.cardholder;
      const holder = holderRaw.replace(/\s*\(.*?\)\s*$/, "").trim() || active.name || "Cardholder";
      const last4 = holderRaw.match(/(\d{4})\)?\s*$/)?.[1] ?? account.mask.replace(/\D/g, "").slice(-4);
      const id = `${holder}-${last4}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");
      const existing = grouped.get(id);
      const spendDelta = tx.amount < 0 ? Math.abs(tx.amount) : 0;
      if (existing) {
        existing.monthSpend = Math.round((existing.monthSpend + spendDelta) * 100) / 100;
        continue;
      }
      grouped.set(id, {
        id,
        holder,
        role: "Cardholder",
        last4,
        monthlyLimit: 5000,
        monthSpend: Math.round(spendDelta * 100) / 100,
        frozen: false,
      });
    }

    return Array.from(grouped.values())
      .map((card) => ({
        ...card,
        monthlyLimit: Math.max(2500, Math.ceil((card.monthSpend * 1.8 || 2500) / 500) * 500),
      }))
      .sort((a, b) => b.monthSpend - a.monthSpend);
  }, [transactions, account.mask]);

  const [empCards, setEmpCards] = useState<EmployeeCard[]>(generatedEmployeeCards);
  const [redeemedPoints, setRedeemedPoints] = useState(() =>
    getCachedStateValue<number>(`boc-redeemed-pts:${account.id}`, 0),
  );
  const [redeemedNotice, setRedeemedNotice] = useState(false);
  const [confirmingRedeem, setConfirmingRedeem] = useState(false);
  const [redeemStage, setRedeemStage] = useState<null | "processing" | "done">(null);

  const earnedPoints = useMemo(() => {
    const spend = transactions
      .filter((t) => t.amount < 0)
      .reduce((s, t) => s + Math.abs(t.amount), 0);
    return Math.round(spend * 2);
  }, [transactions]);

  const rewardPoints = Math.max(0, earnedPoints - redeemedPoints);

  useEffect(() => {
    setEmpCards((prev) =>
      generatedEmployeeCards.map((card) => {
        const existing = prev.find((p) => p.id === card.id);
        return existing
          ? { ...card, frozen: existing.frozen, monthlyLimit: existing.monthlyLimit }
          : card;
      }),
    );
  }, [generatedEmployeeCards]);

  const limit = account.creditLimit && account.creditLimit > 0 ? account.creditLimit : Math.max(account.available + account.balance, 1);
  const utilization = Math.min(100, (account.balance / limit) * 100);
  const cashValue = rewardPoints / 100; // 1 pt = $0.01
  const cardLast4 = account.mask.replace(/\D/g, "").slice(-4) || account.fullAccountNumber.replace(/\D/g, "").slice(-4) || "0000";
  const cardExpiry = useMemo(() => {
    const ts = account.openedDate ? parseLedgerTimestamp(account.openedDate) : Date.now();
    const d = new Date(ts || Date.now());
    return `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String((d.getUTCFullYear() + 4) % 100).padStart(2, "0")}`;
  }, [account.openedDate]);
  const nextDueLabel = useMemo(() => {
    const now = new Date();
    const due = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 10));
    return due.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  }, []);

  const toggleFreeze = (id: string) => {
    setEmpCards((prev) => prev.map((c) => (c.id === id ? { ...c, frozen: !c.frozen } : c)));
  };

  const redeemPoints = () => {
    if (rewardPoints < 50000) return;
    setConfirmingRedeem(false);
    setRedeemStage("processing");
    window.setTimeout(() => {
      const creditAmount = 500;
      const nextRedeemed = redeemedPoints + 50000;
      setRedeemedPoints(nextRedeemed);
      const key = `boc-redeemed-pts:${account.id}`;
      if (setCachedStateValue(key, nextRedeemed) || hasHydrationAttempted()) {
        syncKeyToDatabase(key, nextRedeemed);
      }
      onExecuteTransfer({
        fromId: "external",
        toId: account.id,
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

  const spendCategories = useMemo(() => {
    const palette = ["#007db6", "#30bced", "#516f82", "#fcb900", "#001b2c", "#7a5d00"];
    const grouped = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.amount >= 0) continue;
      const key = tx.category || "Uncategorized";
      grouped.set(key, (grouped.get(key) ?? 0) + Math.abs(tx.amount));
    }

    return Array.from(grouped.entries())
      .map(([name, amount], idx) => ({
        name,
        amount: Math.round(amount * 100) / 100,
        color: palette[idx % palette.length],
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [transactions]);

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
          { label: "Payment Due", value: account.balance > 0 ? nextDueLabel : "No balance due", sub: account.balance > 0 ? "Statement cycle open" : "$0.00 balance" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "pay-liability",
                  targetId: account.id,
                  suggestedAmount: account.balance,
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <TransferIcon className="h-4 w-4" />
              Pay Card Balance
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
        {/* Left: Interactive Corporate Card Portal (Overview / Budgets / Virtual Cards / Transactions) + Employee Cards */}
        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl border border-[#dce3e8] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-[#e8ecf1] bg-[#f8fafc] px-5 py-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Interactive Card App · {account.shortName} {cardLast4}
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
                account={account}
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
              <BancCard
                holder={account.entityName || resolveActiveCustomer().name || "Account Holder"}
                last4={cardLast4}
                expiry={cardExpiry}
                variant="commercial"
                productLabel="commercial"
              />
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
                    style={{ width: `${totalCatSpend > 0 ? (c.amount / totalCatSpend) * 100 : 0}%`, backgroundColor: c.color }}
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

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />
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
                subtitle={`Applying $500.00 statement credit to card ${account.mask}`}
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
