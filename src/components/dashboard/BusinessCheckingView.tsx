import { CheckServicesCard } from "./CheckServicesCard";
import { AnimatedSuccessCheck, TransactionProcessingState } from "./TransactionAnimations";
import { useEffect, useMemo, useState } from "react";
import {
  formatCurrency,
  INITIAL_BUSINESS_APPROVALS,
  INITIAL_POSITIVE_PAY,
  TEAM_SIGNERS,
  type AccountRecord,
  type PendingBusinessApproval,
  type PositivePayException,
  type TransactionItem,
} from "../../data/dashboardData";
import { buildRollingCashFlow, parseLedgerTimestamp, resolveActiveCustomer } from "../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import { CheckCircleIcon, ShieldIcon } from "../icons";
import {
  AlertTriangleIcon,
  LandmarkIcon,
  SendIcon,
  TransferIcon,
  UploadIcon,
  UsersIcon,
} from "./DashboardIcons";
import {
  AccountHeaderBanner,
  CashFlowChart,
  StatementsCard,
  TransactionLedger,
} from "./DashboardShared";
import type { ActionModalKind, TransferPayload } from "./TransferModal";

const ADMIN_EXCEPTIONS_KEY = "banc-admin:exceptions-v2";
const ADMIN_APPROVALS_KEY = "banc-admin:approvals-v2";

export function BusinessCheckingView({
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
  const [exceptions, setExceptions] = useState<PositivePayException[]>(() =>
    getCachedStateValue<PositivePayException[]>(ADMIN_EXCEPTIONS_KEY, INITIAL_POSITIVE_PAY),
  );
  const [approvals, setApprovals] = useState<PendingBusinessApproval[]>(() =>
    getCachedStateValue<PendingBusinessApproval[]>(ADMIN_APPROVALS_KEY, INITIAL_BUSINESS_APPROVALS),
  );
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [wireReleaseModal, setWireReleaseModal] = useState<{ item: PendingBusinessApproval; stage: "processing" | "done" } | null>(null);

  useEffect(() => {
    const refresh = () => {
      setExceptions(
        getCachedStateValue<PositivePayException[]>(ADMIN_EXCEPTIONS_KEY, INITIAL_POSITIVE_PAY),
      );
      setApprovals(
        getCachedStateValue<PendingBusinessApproval[]>(ADMIN_APPROVALS_KEY, INITIAL_BUSINESS_APPROVALS),
      );
    };
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("boc-treasury-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("boc-treasury-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const persistExceptions = (next: PositivePayException[]) => {
    setExceptions(next);
    if (setCachedStateValue(ADMIN_EXCEPTIONS_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(ADMIN_EXCEPTIONS_KEY, next);
    }
    window.dispatchEvent(new Event("boc-treasury-updated"));
  };

  const persistApprovals = (next: PendingBusinessApproval[]) => {
    setApprovals(next);
    if (setCachedStateValue(ADMIN_APPROVALS_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(ADMIN_APPROVALS_KEY, next);
    }
    window.dispatchEvent(new Event("boc-treasury-updated"));
  };

  const pendingExceptionsCount = exceptions.filter((e) => e.decision === "pending").length;
  const pendingApprovalsCount = approvals.filter((a) => a.status === "pending").length;
  const pendingLedgerOutbound = transactions
    .filter((t) => t.accountId === account.id && t.status === "Pending")
    .reduce((sum, t) => sum + t.amount, 0);
  const pendingApprovalOutbound = approvals
    .filter((a) => a.status === "pending")
    .reduce((sum, a) => sum - a.amount, 0);
  const pendingOutbound = pendingLedgerOutbound !== 0
    ? pendingLedgerOutbound
    : pendingApprovalOutbound;
  const pendingWireCount = approvals.filter((a) => a.status === "pending" && a.type === "Wire").length;

  const cashFlow = useMemo(() => buildRollingCashFlow(transactions, [account.id]), [transactions, account.id]);
  const currentMonthItems = useMemo(() => {
    const now = new Date();
    const curY = now.getUTCFullYear();
    const curM = now.getUTCMonth();
    return transactions.filter((t) => {
      if (t.accountId !== account.id) return false;
      const ts = parseLedgerTimestamp(t.date);
      if (!ts) return false;
      const d = new Date(ts);
      return d.getUTCFullYear() === curY && d.getUTCMonth() === curM;
    }).length;
  }, [transactions, account.id]);
  const itemAllowance = 500;
  const itemPct = Math.min(100, Math.round((currentMonthItems / itemAllowance) * 1000) / 10);
  const signers = useMemo(() => {
    if (TEAM_SIGNERS.length > 0) return TEAM_SIGNERS;
    const active = resolveActiveCustomer();
    const signerName = account.entityName || active.name;
    if (!signerName || signerName === "Account Holder") return [];
    return [
      {
        name: signerName,
        role: "Primary Authorized Signer",
        access: "Full Treasury & Wire Access",
        wireLimit: "Dual-Control Policy",
        active: true,
      },
    ];
  }, [account.entityName]);

  const decideException = (id: string, decision: "approved" | "returned") => {
    persistExceptions(exceptions.map((ex) => (ex.id === id ? { ...ex, decision } : ex)));
    setConfirmingKey(null);
  };

  const handleApproval = (item: PendingBusinessApproval, action: "approved" | "rejected") => {
    setConfirmingKey(null);
    if (action === "rejected") {
      persistApprovals(approvals.map((a) => (a.id === item.id ? { ...a, status: "rejected" } : a)));
      return;
    }
    setWireReleaseModal({ item, stage: "processing" });
    window.setTimeout(() => {
      const latestApprovals = getCachedStateValue<PendingBusinessApproval[]>(
        ADMIN_APPROVALS_KEY,
        approvals,
      );
      persistApprovals(
        latestApprovals.map((a) => (a.id === item.id ? { ...a, status: "approved" } : a)),
      );
      onExecuteTransfer({
        fromId: account.id,
        toId: "external",
        amount: item.amount,
        memo: `Dual-Control Approved · Initiated by ${item.initiatedBy}`,
        merchantLabel: item.title,
        method: item.type === "Wire" ? "Wire" : "Transfer",
      });
      setWireReleaseModal({ item, stage: "done" });
    }, 1950);
  };

  return (
    <div className="space-y-6">
      {/* 1. Business Operating Account Banner */}
      <AccountHeaderBanner
        account={account}
        accentLabel="Business Advantage Checking"
        rightStats={[
          { label: "Pending Outbound", value: formatCurrency(pendingOutbound), sub: `${pendingWireCount} wire${pendingWireCount === 1 ? "" : "s"} in flight` },
          { label: "Included Items", value: `${currentMonthItems} / ${itemAllowance}`, sub: `${Math.max(0, currentMonthItems - itemAllowance)} overage items this cycle` },
          { label: "Treasury Controls", value: "Dual Control", sub: "Positive Pay Active" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "wire", accountId: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full bg-[#007db6] px-5 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
            >
              <SendIcon className="h-4 w-4" />
              Initiate Wire / ACH
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal({
                  kind: "transfer",
                  defaultFrom: account.id,
                  defaultTo: "business-savings",
                })
              }
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <TransferIcon className="h-4 w-4 text-[#007db6]" />
              Sweep to Money Market
            </button>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "deposit", accountId: account.id })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#cdd7de] bg-white px-5 py-2.5 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
            >
              <UploadIcon className="h-4 w-4 text-[#007db6]" />
              Remote Check Deposit
            </button>
            <button
              type="button"
              onClick={() => onOpenModal({ kind: "credit-draw", mode: "draw" })}
              className="inline-flex items-center gap-2 rounded-sm rounded-full border border-[#e8d48a] bg-[#fdf3cb] px-5 py-2.5 text-[12px] font-bold text-[#7a5d00] transition-colors hover:bg-[#fcb900] hover:text-[#12242f]"
            >
              <LandmarkIcon className="h-4 w-4" />
              Draw Credit Line
            </button>
          </>
        }
      />

      {/* 2. Treasury Alert Strip if pending Positive Pay or Dual Control items exist */}
      {(pendingExceptionsCount > 0 || pendingApprovalsCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border-l-4 border-[#ff6900] bg-[#fff7f0] px-5 py-3.5 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <AlertTriangleIcon className="h-5 w-5 shrink-0 text-[#ff6900]" />
            <p className="font-semibold text-[#011a29]">
              <strong className="font-extrabold">Action Required before 2:00 PM PT Cutoff:</strong>{" "}
              {pendingExceptionsCount} Positive Pay check exception
              {pendingExceptionsCount === 1 ? "" : "s"} and {pendingApprovalsCount} dual-control
              payment approval{pendingApprovalsCount === 1 ? "" : "s"} awaiting review.
            </p>
          </div>
          <span className="rounded-xs bg-[#ff6900]/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#b84b00]">
            Treasury Priority
          </span>
        </div>
      )}

      {/* 3. Main Commercial Workspace */}
      <div className="grid gap-6 xl:grid-cols-[1.55fr_0.95fr]">
        {/* Left Column: Positive Pay + Dual-Control Approvals + Cash Flow + Commercial Ledger */}
        <div className="space-y-6">
          {/* Dual-Control Pending Approvals & Positive Pay side-by-side on large screens */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Positive Pay Fraud Protection */}
            <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#ff6900]">
                    Positive Pay Fraud Defense
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                    Check Exceptions ({pendingExceptionsCount})
                  </h2>
                </div>
                <ShieldIcon className="h-5 w-5 text-[#007db6]" />
              </div>

              <div className="mt-4 space-y-3">
                {exceptions.length === 0 && (
                  <p className="rounded-sm bg-[#f8fafb] px-3.5 py-5 text-center text-xs font-semibold text-[#5b6770]">
                    No Positive Pay check exceptions awaiting review.
                  </p>
                )}
                {exceptions.map((ex) => (
                  <div
                    key={ex.id}
                    className={`rounded-sm border p-3.5 text-xs ${
                      ex.decision === "pending"
                        ? "border-[#ffd2b3] bg-[#fffaf6]"
                        : ex.decision === "returned"
                          ? "border-[#f0c4c2] bg-[#fef5f5]"
                          : "border-[#c4e6d2] bg-[#f4fbf7]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-extrabold text-[#011a29]">
                        Check #{ex.checkNumber}
                      </span>
                      <span className="font-extrabold tabular-nums text-[#011a29]">
                        {formatCurrency(ex.amount)}
                      </span>
                    </div>
                    <p className="mt-1 font-bold text-[#011a29]">{ex.payee}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#5b6770]">{ex.reason}</p>
                    <p className="mt-1 text-[10px] font-semibold text-[#7a8994]">{ex.presentedDate}</p>

                    {ex.decision === "pending" ? (
                      confirmingKey === `pp-${ex.id}-returned` || confirmingKey === `pp-${ex.id}-approved` ? (
                        <div className="mt-3 rounded-md border border-[#007db6]/40 bg-[#eef7fb] p-2.5">
                          <p className="text-[11px] font-bold text-[#011a29]">
                            {confirmingKey.endsWith("returned")
                              ? `Confirm return of check #${ex.checkNumber} for ${formatCurrency(ex.amount)}? The check will be blocked.`
                              : `Confirm paying check #${ex.checkNumber} for ${formatCurrency(ex.amount)} despite the exception?`}
                          </p>
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                decideException(
                                  ex.id,
                                  confirmingKey.endsWith("returned") ? "returned" : "approved",
                                )
                              }
                              className={`flex-1 rounded-sm py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-white ${
                                confirmingKey.endsWith("returned")
                                  ? "bg-[#b3261e] hover:bg-[#8d1d17]"
                                  : "bg-[#007db6] hover:bg-[#00608c]"
                              }`}
                            >
                              {confirmingKey.endsWith("returned") ? "Confirm Return" : "Confirm Payment"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingKey(null)}
                              className="rounded-sm border border-[#c9d4dc] bg-white px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#5b6770]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmingKey(`pp-${ex.id}-returned`)}
                            className="flex-1 rounded-sm bg-[#b3261e] py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#8d1d17]"
                          >
                            Return (Block)
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingKey(`pp-${ex.id}-approved`)}
                            className="flex-1 rounded-sm border border-[#007db6] bg-white py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#007db6] transition-colors hover:bg-[#eef7fb]"
                          >
                            Pay Check
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="mt-2.5 flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider">
                        <CheckCircleIcon
                          className={`h-3.5 w-3.5 ${
                            ex.decision === "returned" ? "text-[#b3261e]" : "text-[#16794a]"
                          }`}
                        />
                        <span className={ex.decision === "returned" ? "text-[#b3261e]" : "text-[#16794a]"}>
                          {ex.decision === "returned"
                            ? "Marked Return — Check Blocked"
                            : "Authorized to Pay"}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Dual-Control Pending Wires & ACH Queue */}
            <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                    Dual-Control Treasury Queue
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                    Pending Approvals ({pendingApprovalsCount})
                  </h2>
                </div>
                <SendIcon className="h-5 w-5 text-[#007db6]" />
              </div>

              <div className="mt-4 space-y-3">
                {approvals.length === 0 && (
                  <p className="rounded-sm bg-[#f8fafb] px-3.5 py-5 text-center text-xs font-semibold text-[#5b6770]">
                    No pending dual-control approvals in queue.
                  </p>
                )}
                {approvals.map((ap) => (
                  <div
                    key={ap.id}
                    className={`rounded-sm border p-3.5 text-xs ${
                      ap.status === "pending"
                        ? "border-[#dce3e8] bg-[#f8fafb]"
                        : ap.status === "approved"
                          ? "border-[#c4e6d2] bg-[#f4fbf7]"
                          : "border-[#e5e9eb] bg-[#f4f5f6] opacity-75"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-xs bg-[#001b2c] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-white">
                        {ap.type}
                      </span>
                      <span className="font-extrabold tabular-nums text-[#011a29]">
                        {formatCurrency(ap.amount)}
                      </span>
                    </div>
                    <p className="mt-2 font-bold text-[#011a29]">{ap.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#5b6770]">
                      Initiated by {ap.initiatedBy}
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold text-[#007db6]">{ap.dueDate}</p>

                    {ap.status === "pending" ? (
                      confirmingKey === `ap-${ap.id}-approved` || confirmingKey === `ap-${ap.id}-rejected` ? (
                        <div className="mt-3 rounded-md border border-[#007db6]/40 bg-[#eef7fb] p-2.5">
                          <p className="text-[11px] font-bold text-[#011a29]">
                            {confirmingKey.endsWith("approved")
                              ? `Confirm releasing ${formatCurrency(ap.amount)}? Funds will post to the ledger immediately.`
                              : `Confirm rejecting this ${ap.type.toLowerCase()}? It returns to ${ap.initiatedBy.split(" (")[0]}.`}
                          </p>
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleApproval(ap, confirmingKey.endsWith("approved") ? "approved" : "rejected")
                              }
                              className={`flex-1 rounded-sm py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-white ${
                                confirmingKey.endsWith("approved")
                                  ? "bg-[#007db6] hover:bg-[#00608c]"
                                  : "bg-[#b3261e] hover:bg-[#8d1d17]"
                              }`}
                            >
                              {confirmingKey.endsWith("approved") ? "Confirm Release" : "Confirm Rejection"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingKey(null)}
                              className="rounded-sm border border-[#c9d4dc] bg-white px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#5b6770]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmingKey(`ap-${ap.id}-approved`)}
                            className="flex-1 rounded-sm bg-[#007db6] py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#00608c]"
                          >
                            Approve & Release
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingKey(`ap-${ap.id}-rejected`)}
                            className="rounded-sm border border-[#c9d4dc] bg-white px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#5b6770] hover:border-[#b3261e] hover:text-[#b3261e]"
                          >
                            Reject
                          </button>
                        </div>
                      )
                    ) : (
                      <p
                        className={`mt-2.5 text-[10.5px] font-extrabold uppercase tracking-wider ${
                          ap.status === "approved" ? "text-[#16794a]" : "text-[#5b6770]"
                        }`}
                      >
                        {ap.status === "approved"
                          ? "Released & Posted to Ledger"
                          : "Rejected by Dual Approver"}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Commercial Operating Cash Flow */}
          <CashFlowChart
            title="Commercial Operating Cash Flow"
            subtitle={`Rolling 6-month operating activity · ${account.name} ${account.mask}`}
            data={cashFlow}
          />

          {/* Commercial Transaction Ledger */}
          <TransactionLedger
            title={`${account.name} Operating Ledger`}
            transactions={transactions}
            accountMask={account.mask}
          />
        </div>

        {/* Right Column: Signers + Fee Tracker + Checks + Statements */}
        <div className="space-y-6">
          {/* Monthly Transaction Allowance & Analysis */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
              Fee Waiver & Usage Meter
            </p>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
              Monthly Transaction Allowance
            </h3>
            <div className="mt-4">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#011a29]">
                  {currentMonthItems} of {itemAllowance} free items used
                </span>
                <span className="font-extrabold text-[#16794a]">{itemPct}%</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#e5eaee]">
                <div className="h-full rounded-full bg-[#007db6]" style={{ width: `${itemPct}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-[#5b6770]">
                Unlimited electronic ACH credits &amp; merchant settlements included.
              </p>
            </div>
          </div>

          {/* Authorized Signers & Team Controls */}
          <div className="rounded-sm border border-[#dce3e8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                  Entitlements & Governance
                </p>
                <h3 className="mt-0.5 font-display text-base font-extrabold text-[#011a29]">
                  Authorized Signers
                </h3>
              </div>
              <UsersIcon className="h-5 w-5 text-[#007db6]" />
            </div>
            {signers.length === 0 ? (
              <p className="mt-3 text-xs text-[#5b6770]">No authorized signers configured yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-[#edf1f4] text-xs">
                {signers.map((member) => (
                  <li key={member.name} className="py-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#011a29]">{member.name}</span>
                      <span className="rounded-xs bg-[#eef7fb] px-2 py-0.5 text-[10px] font-bold text-[#007db6]">
                        {member.wireLimit}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#5b6770]">
                      {member.role} · {member.access}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <CheckServicesCard account={account} transactions={transactions} />

          <StatementsCard accountName={`${account.name} ${account.mask}`} openedDate={account.openedDate} />
        </div>
      </div>

      {wireReleaseModal && (
        <div
          className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-[#001b2c]/70 p-4 backdrop-blur-xs"
          onClick={() => wireReleaseModal.stage === "done" && setWireReleaseModal(null)}
        >
          <div
            className="anim-modal w-full max-w-md rounded-2xl border-t-4 border-[#007db6] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {wireReleaseModal.stage === "processing" ? (
              <TransactionProcessingState
                kind={wireReleaseModal.item.type === "Wire" ? "wire" : "transfer"}
                title={
                  wireReleaseModal.item.type === "Wire"
                    ? "Releasing dual-control Fedwire…"
                    : "Releasing ACH supplier batch…"
                }
                subtitle={wireReleaseModal.item.title}
                fromLabel={account.shortName}
                toLabel={wireReleaseModal.item.title.replace(/^Domestic Wire — |^Vendor /, "")}
                amountLabel={formatCurrency(wireReleaseModal.item.amount)}
              />
            ) : (
              <div className="anim-stage py-4 text-center">
                <AnimatedSuccessCheck />
                <h3 className="mt-4 font-display text-lg font-extrabold text-[#12242f]">
                  {wireReleaseModal.item.type} Released!
                </h3>
                <p className="mt-1.5 text-xs text-[#5b6770]">
                  <strong className="text-[#12242f]">{formatCurrency(wireReleaseModal.item.amount)}</strong>{" "}
                  approved under Dual Control and posted to {account.shortName} {account.mask}.
                </p>
                <button
                  type="button"
                  onClick={() => setWireReleaseModal(null)}
                  className="press mt-6 w-full rounded-full bg-[#007db6] py-3 text-xs font-bold text-white hover:bg-[#00608c]"
                >
                  Return to Treasury Queue
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
