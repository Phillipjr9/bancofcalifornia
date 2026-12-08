import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  formatCurrency,
  type AccountRecord,
  type TransactionItem,
} from "../../data/dashboardData";
import { formatLedgerDateLabel, localIsoDate } from "../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import type { AccountId } from "../../lib/router";
import { CheckCircleIcon, SearchIcon } from "../icons";
import { FileTextIcon, SendIcon } from "./DashboardIcons";
import { getActiveTransferRestriction } from "../../lib/accessRestrictions";
import type { TransferPayload } from "./TransferModal";
import { AnimatedSuccessCheck, TransactionProcessingState } from "./TransactionAnimations";

type Payee = {
  id: string;
  name: string;
  acct: string;
  delivery: string;
  category: string;
};

const BILLPAY_PAYEES_KEY = "boc-billpay-payees-v1";
const BILLPAY_SCHEDULED_KEY = "boc-billpay-scheduled-v1";

const INITIAL_PAYEES: Payee[] = [];

type Scheduled = {
  id: string;
  payeeName: string;
  fromId: AccountId;
  amount: number;
  date: string;
  frequency: string;
};

const INITIAL_SCHEDULED: Scheduled[] = [];

export function BillPayView({
  accounts,
  transactions,
  onExecuteTransfer,
}: {
  accounts: AccountRecord[];
  transactions: TransactionItem[];
  onExecuteTransfer: (p: TransferPayload) => void;
}) {
  const depositAccounts = accounts.filter((a) => a.kind === "deposit" && a.id !== "cd");
  const [payees, setPayees] = useState<Payee[]>(() => {
    const cached = getCachedStateValue<Payee[]>(BILLPAY_PAYEES_KEY, INITIAL_PAYEES);
    return Array.isArray(cached) ? cached : INITIAL_PAYEES;
  });
  const [scheduled, setScheduled] = useState<Scheduled[]>(() => {
    const cached = getCachedStateValue<Scheduled[]>(BILLPAY_SCHEDULED_KEY, INITIAL_SCHEDULED);
    return Array.isArray(cached) ? cached : INITIAL_SCHEDULED;
  });
  const [payeeId, setPayeeId] = useState(() => payees[0]?.id ?? "");
  const [fromId, setFromId] = useState<AccountId>(depositAccounts[0]?.id ?? "checking");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [deliverBy, setDeliverBy] = useState(() => localIsoDate());

  useEffect(() => {
    const refreshFromStore = () => {
      const nextPayees = getCachedStateValue<Payee[]>(BILLPAY_PAYEES_KEY, INITIAL_PAYEES);
      if (Array.isArray(nextPayees)) {
        setPayees(nextPayees);
      }
      const nextScheduled = getCachedStateValue<Scheduled[]>(BILLPAY_SCHEDULED_KEY, INITIAL_SCHEDULED);
      if (Array.isArray(nextScheduled)) {
        setScheduled(nextScheduled);
      }
    };
    window.addEventListener("boc-db-hydrated", refreshFromStore);
    window.addEventListener("storage", refreshFromStore);
    return () => {
      window.removeEventListener("boc-db-hydrated", refreshFromStore);
      window.removeEventListener("storage", refreshFromStore);
    };
  }, []);

  const persistPayees = (next: Payee[]) => {
    setPayees(next);
    if (setCachedStateValue(BILLPAY_PAYEES_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(BILLPAY_PAYEES_KEY, next);
    }
  };

  const persistScheduled = (next: Scheduled[]) => {
    setScheduled(next);
    if (setCachedStateValue(BILLPAY_SCHEDULED_KEY, next) || hasHydrationAttempted()) {
      syncKeyToDatabase(BILLPAY_SCHEDULED_KEY, next);
    }
  };
  const [frequency, setFrequency] = useState("One Time");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<"now" | "schedule" | null>(null);
  const [confirmStage, setConfirmStage] = useState<"review" | "processing" | "done">("review");
  const [newPayeeName, setNewPayeeName] = useState("");
  const [newPayeeAcct, setNewPayeeAcct] = useState("");

  const payee = payees.find((p) => p.id === payeeId) ?? payees[0];
  const fromAcc = accounts.find((a) => a.id === fromId) ?? depositAccounts[0];
  const parsed = Number.parseFloat(amount);
  const valid =
    Boolean(payee) && !Number.isNaN(parsed) && parsed > 0 && parsed <= (fromAcc?.available ?? 0);

  const visiblePayees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payees;
    return payees.filter((p) => `${p.name} ${p.category}`.toLowerCase().includes(q));
  }, [payees, search]);

  const history = useMemo(
    () =>
      transactions.filter(
        (t) => t.method === "Payment" && t.merchant.startsWith("Bill Pay"),
      ),
    [transactions],
  );

  const transferHold = getActiveTransferRestriction();

  const payNow = (e: FormEvent) => {
    e.preventDefault();
    if (transferHold.restricted) {
      setNotice(transferHold.reason);
      return;
    }
    if (!valid || !payee) return;
    setConfirmStage("review");
    setConfirmMode("now");
  };

  const executePay = () => {
    if (!valid || !payee) return;
    onExecuteTransfer({
      fromId,
      toId: "external",
      amount: parsed,
      memo: memo.trim() || `Bill payment · ${frequency}`,
      merchantLabel: `Bill Pay — ${payee.name}`,
      method: "Payment",
    });
    setNotice(
      `${formatCurrency(parsed)} paid to ${payee.name} from ${fromAcc.shortName}. Confirmation #BOC-${Math.floor(100000 + Math.random() * 899999)}.`,
    );
    setMemo("");
  };

  const schedulePayment = () => {
    if (transferHold.restricted) {
      setNotice(transferHold.reason);
      return;
    }
    if (!valid || !payee) return;
    setConfirmStage("review");
    setConfirmMode("schedule");
  };

  const executeSchedule = () => {
    if (!valid || !payee) return;
    persistScheduled([
      {
        id: `sch-${Date.now()}`,
        payeeName: payee.name,
        fromId,
        amount: parsed,
        date: formatLedgerDateLabel(deliverBy),
        frequency,
      },
      ...scheduled,
    ]);
    setNotice(
      `${formatCurrency(parsed)} to ${payee.name} scheduled (${frequency.toLowerCase()}). It will appear here until processed.`,
    );
  };

  const runConfirmedBillPay = () => {
    setConfirmStage("processing");
    window.setTimeout(() => {
      if (confirmMode === "now") executePay();
      else executeSchedule();
      setConfirmStage("done");
    }, 1950);
  };

  const addPayee = (e: FormEvent) => {
    e.preventDefault();
    const name = newPayeeName.trim();
    if (!name) return;
    const digits = newPayeeAcct.replace(/\D/g, "").slice(-4) || "0000";
    const created: Payee = {
      id: `pay-${Date.now()}`,
      name,
      acct: `*${digits}`,
      delivery: "3 days to deliver",
      category: "Custom",
    };
    persistPayees([created, ...payees]);
    setPayeeId(created.id);
    setNewPayeeName("");
    setNewPayeeAcct("");
    setNotice(`Payee “${name}” added. You can pay them right away.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="boc-pop relative overflow-hidden rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)] sm:p-7">
        <div
          className="absolute inset-x-0 top-0 h-1"
          style={{ background: "linear-gradient(90deg, #007db6 0%, #30bced 100%)" }}
          aria-hidden
        />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#007db6]">
              Bill Pay Center
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold text-[#12242f] sm:text-[1.7rem]">
              Pay bills & manage payees
            </h1>
            <p className="mt-1 max-w-xl text-[12.5px] text-[#5b6770]">
              Send one-time or recurring payments to utilities, landlords, and vendors. Payments
              debit your account immediately.
            </p>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <p className="font-display text-xl font-bold tabular-nums text-[#12242f]">{payees.length}</p>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Payees</p>
            </div>
            <div>
              <p className="font-display text-xl font-bold tabular-nums text-[#12242f]">{scheduled.length}</p>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Scheduled</p>
            </div>
            <div>
              <p className="font-display text-xl font-bold tabular-nums text-[#12242f]">{history.length}</p>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Paid</p>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <p className="flex items-center gap-2 rounded-lg border-l-4 border-[#1e7b45] bg-[#f4fbf7] px-4 py-3 text-[12.5px] font-semibold text-[#176338]">
          <CheckCircleIcon className="h-4.5 w-4.5 shrink-0" />
          {notice}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        {/* Left: pay form + payees */}
        <div className="space-y-6">
          <form
            onSubmit={payNow}
            className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]"
          >
            <h2 className="font-display text-[15px] font-bold text-[#12242f]">Make a payment</h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                  Payee
                </span>
                <select
                  value={payeeId}
                  onChange={(e) => setPayeeId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#d5dde3] bg-white px-3 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6]"
                >
                  {payees.length === 0 ? (
                    <option value="">Add a payee below to begin</option>
                  ) : (
                    payees.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.acct})
                      </option>
                    ))
                  )}
                </select>
                {payee ? (
                  <span className="mt-1 block text-[11px] text-[#7a8894]">{payee.delivery}</span>
                ) : (
                  <span className="mt-1 block text-[11px] text-[#7a8894]">
                    Add your first biller in the Payees card below.
                  </span>
                )}
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                  Pay from
                </span>
                <select
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value as AccountId)}
                  className="h-11 w-full rounded-lg border border-[#d5dde3] bg-white px-3 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6]"
                >
                  {depositAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.shortName} ({a.mask}) — {formatCurrency(a.available)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                  Amount
                </span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-bold text-[#7a8894]">$</span>
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                    className="h-11 w-full rounded-lg border border-[#d5dde3] pl-7 pr-3 font-display text-[14px] font-bold tabular-nums text-[#12242f] outline-none focus:border-[#007db6]"
                  />
                </div>
                {!valid && parsed > 0 && payee && fromAcc && (
                  <span className="mt-1 block text-[11px] font-semibold text-[#b3261e]">
                    Exceeds available balance in {fromAcc.shortName}.
                  </span>
                )}
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                  Deliver by
                </span>
                <input
                  type="date"
                  value={deliverBy}
                  onChange={(e) => setDeliverBy(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#d5dde3] px-3 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                  Frequency
                </span>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#d5dde3] bg-white px-3 text-[13px] font-semibold text-[#12242f] outline-none focus:border-[#007db6]"
                >
                  {["One Time", "Weekly", "Biweekly", "Monthly"].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#51606c]">
                  Memo (optional)
                </span>
                <input
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="Invoice #402"
                  className="h-11 w-full rounded-lg border border-[#d5dde3] px-3 text-[13px] text-[#12242f] outline-none placeholder:text-[#a9b6bf] focus:border-[#007db6]"
                />
              </label>
            </div>

            {transferHold.restricted && (
              <div role="alert" className="mt-5 rounded-xl border border-[#e8d3a8] bg-[#fdf6e8] p-3.5">
                <p className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-[#8a5a13]">
                  Bill pay paused by Banc of California
                </p>
                <p className="mt-1 text-[12px] font-semibold leading-relaxed text-[#5f4410]">
                  {transferHold.reason}
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={!valid || transferHold.restricted}
                className="inline-flex items-center gap-2 rounded-full bg-[#007db6] px-6 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SendIcon className="h-4 w-4" />
                {transferHold.restricted ? "Bill pay paused" : "Pay now"}
              </button>
              <button
                type="button"
                onClick={schedulePayment}
                disabled={!valid}
                className="rounded-full border border-[#007db6] px-6 py-2.5 text-[12px] font-bold text-[#007db6] transition-colors hover:bg-[#eaf5fb] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Schedule for later
              </button>
            </div>
          </form>

          {/* Payees */}
          <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-[15px] font-bold text-[#12242f]">Your payees</h2>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a97a1]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search payees…"
                  className="h-9 w-52 rounded-full border border-[#d5dde3] bg-[#f4f6f8] pl-8 pr-3 text-[12px] outline-none focus:border-[#007db6] focus:bg-white"
                />
              </div>
            </div>
            <ul className="mt-3 divide-y divide-[#f0f3f6]">
              {visiblePayees.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setPayeeId(p.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors ${
                      p.id === payeeId ? "bg-[#eaf5fb]" : "hover:bg-[#f7fbfe]"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef2f5] text-[#51606c]">
                      <FileTextIcon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold text-[#12242f]">{p.name}</span>
                      <span className="block text-[11px] text-[#7a8894]">
                        {p.acct} · {p.category} · {p.delivery}
                      </span>
                    </span>
                    {p.id === payeeId && (
                      <span className="shrink-0 rounded-full bg-[#007db6] px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white">
                        Selected
                      </span>
                    )}
                  </button>
                </li>
              ))}
              {visiblePayees.length === 0 && (
                <li className="py-6 text-center text-[12px] text-[#7a8894]">No payees match “{search}”.</li>
              )}
            </ul>

            <form onSubmit={addPayee} className="mt-4 grid gap-2 border-t border-[#f0f3f6] pt-4 sm:grid-cols-[1fr_130px_auto]">
              <input
                value={newPayeeName}
                onChange={(e) => setNewPayeeName(e.target.value)}
                placeholder="New payee name"
                className="h-10 rounded-lg border border-[#d5dde3] px-3 text-[12.5px] outline-none focus:border-[#007db6]"
              />
              <input
                value={newPayeeAcct}
                onChange={(e) => setNewPayeeAcct(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="Acct #"
                inputMode="numeric"
                className="h-10 rounded-lg border border-[#d5dde3] px-3 font-mono text-[12.5px] outline-none focus:border-[#007db6]"
              />
              <button
                type="submit"
                className="h-10 rounded-full bg-[#001b2c] px-5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#007db6]"
              >
                + Add payee
              </button>
            </form>
          </div>
        </div>

        {/* Right: scheduled + history */}
        <div className="space-y-6">
          <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <h2 className="font-display text-[15px] font-bold text-[#12242f]">Scheduled payments</h2>
            <ul className="mt-3 divide-y divide-[#f0f3f6]">
              {scheduled.map((s) => {
                const from = accounts.find((a) => a.id === s.fromId);
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-bold text-[#12242f]">{s.payeeName}</p>
                      <p className="text-[11px] text-[#7a8894]">
                        {s.date} · {s.frequency} · from {from?.shortName ?? s.fromId}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-display text-[13.5px] font-bold tabular-nums text-[#12242f]">
                        {formatCurrency(s.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          persistScheduled(scheduled.filter((x) => x.id !== s.id));
                          setNotice(`Scheduled payment to ${s.payeeName} canceled.`);
                        }}
                        className="text-[10.5px] font-bold uppercase tracking-wider text-[#b3261e] hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  </li>
                );
              })}
              {scheduled.length === 0 && (
                <li className="py-5 text-center text-[12px] text-[#7a8894]">Nothing scheduled.</li>
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
            <h2 className="font-display text-[15px] font-bold text-[#12242f]">Recent bill payments</h2>
            <ul className="mt-3 divide-y divide-[#f0f3f6]">
              {history.slice(0, 6).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-bold text-[#12242f]">
                      {t.merchant.replace(/^Bill Pay — /, "")}
                    </p>
                    <p className="text-[11px] text-[#7a8894]">
                      {t.date} · {t.reference}
                    </p>
                  </div>
                  <span className="shrink-0 font-display text-[13.5px] font-bold tabular-nums text-[#12242f]">
                    {formatCurrency(Math.abs(t.amount))}
                  </span>
                </li>
              ))}
              {history.length === 0 && (
                <li className="py-5 text-center text-[12px] text-[#7a8894]">
                  Payments you send will appear here.
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Review & confirm */}
      {confirmMode && payee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#001b2c]/70 p-4 backdrop-blur-xs"
          onClick={() => setConfirmMode(null)}
        >
          <div
            className="anim-modal w-full max-w-md rounded-2xl border-t-4 border-[#007db6] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {confirmStage === "processing" ? (
              <TransactionProcessingState
                kind="payment"
                title={confirmMode === "now" ? "Dispatching bill payment…" : "Scheduling bill payment…"}
                subtitle={`${fromAcc.shortName} → ${payee.name}`}
                fromLabel={fromAcc.shortName}
                toLabel={payee.name}
                amountLabel={formatCurrency(parsed || 0)}
              />
            ) : confirmStage === "done" ? (
              <div className="anim-stage py-4 text-center">
                <AnimatedSuccessCheck />
                <h3 className="mt-4 font-display text-lg font-extrabold text-[#12242f]">
                  {confirmMode === "now" ? "Bill payment sent!" : "Payment scheduled!"}
                </h3>
                <p className="mt-1.5 text-xs text-[#5b6770]">
                  <strong className="text-[#12242f]">{formatCurrency(parsed || 0)}</strong> to {payee.name} from {fromAcc.shortName}.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmMode(null)}
                  className="press mt-6 w-full rounded-full bg-[#007db6] py-3 text-xs font-bold text-white hover:bg-[#00608c]"
                >
                  Done
                </button>
              </div>
            ) : (
            <>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Paid</p>
            <h3 className="mt-1 font-display text-lg font-extrabold text-[#12242f]">
              {confirmMode === "now" ? "Confirm bill payment" : "Confirm scheduled payment"}
            </h3>

            <div className="mt-4 rounded-xl bg-[#001b2c] p-4 text-center text-white">
              <p className="font-display text-2xl font-black tabular-nums">{formatCurrency(parsed || 0)}</p>
              <p className="mt-0.5 text-[11px] text-white/60">to {payee.name}</p>
            </div>

            <dl className="mt-4 divide-y divide-[#eef1f4] text-[12.5px]">
              {(
                [
                  ["Payee", `${payee.name} (${payee.acct})`],
                  ["Pay from", `${fromAcc.shortName} (${fromAcc.mask})`],
                  ["Deliver by", deliverBy],
                  ["Frequency", frequency],
                  ["Delivery estimate", payee.delivery],
                  ...(memo.trim() ? [["Memo", memo.trim()]] : []),
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[#7a8894]">{k}</dt>
                  <dd className="max-w-[62%] text-right font-bold text-[#12242f]">{v}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-3 text-center text-[11px] text-[#7a8894]">
              Nothing is final until you confirm.
            </p>

            <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                className="rounded-full border border-[#cdd7de] py-3 text-xs font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                ← Back to edit
              </button>
              <button
                type="button"
                onClick={runConfirmedBillPay}
                className="rounded-full bg-[#007db6] py-3 text-xs font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                {confirmMode === "now"
                  ? `Confirm Payment · ${formatCurrency(parsed || 0)}`
                  : `Confirm Schedule · ${formatCurrency(parsed || 0)}`}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setConfirmMode(null)}
              className="mt-2.5 w-full py-1 text-[11.5px] font-bold text-[#7a8894] transition-colors hover:text-[#b3261e]"
            >
              Cancel
            </button>
            </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
