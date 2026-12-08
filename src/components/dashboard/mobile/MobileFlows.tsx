import { useEffect, useState } from "react";
import { formatCurrency, type AccountRecord } from "../../../data/dashboardData";
import { resolveActiveCustomer } from "../../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../../lib/dbSync";
import type { TransferPayload } from "../TransferModal";
import type { AccountId } from "../../../lib/router";
import {
  EXTERNAL_ACCOUNTS_KEY,
  getActiveLinkedExternalAccounts,
  type LinkedExternalAccount,
} from "../../../lib/externalAccounts";
import {
  hasTransferPinForActiveCustomer,
  setInitialTransferPinForActiveCustomer,
  verifyTransferPinForActiveCustomer,
} from "../../../lib/transferPin";
import {
  getActiveTransferRestriction,
  transferRestrictionMessage,
} from "../../../lib/accessRestrictions";
import { ArrowLeftIcon, ArrowRight, CardIcon, CheckCircleIcon, ChevronDown } from "../../icons";
import { UsersIcon } from "../DashboardIcons";
import { FdicStrip, MobileBrandLockup } from "./MobileApp";
import { AnimatedSuccessCheck, TransactionProcessingState } from "../TransactionAnimations";

/**
 * Mobile bill pay (and anything else that moves money out) is refused while an
 * administrator's transfer hold is active, with the administrator's own wording.
 */
function useTransferHold(): { blocked: boolean; message: string } {
  const [hold, setHold] = useState(() => getActiveTransferRestriction());
  useEffect(() => {
    const refresh = () => setHold(getActiveTransferRestriction());
    refresh();
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("boc-profile-updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("boc-profile-updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return { blocked: hold.restricted, message: hold.reason || transferRestrictionMessage(hold) };
}

function mobileAccountOptionLabel(account: AccountRecord): string {
  if (account.id === "checking") {
    return account.group === "business"
      ? "BUSINESS ADVANTAGE CHECKING"
      : "VALUE PERSONAL CHECKING";
  }
  return account.name.toUpperCase();
}

function getActiveCustomerProfile(): { name: string; email: string } {
  const active = resolveActiveCustomer();
  return {
    name: active.name || "Account Holder",
    email: active.email || "account@bancofcal.com",
  };
}

function CameraIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 8h3l2-3h6l2 3h3v11H4V8Z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 1. DEPOSIT A CHECK (Matches Screenshot 3 + fills all missing spots) */
/* ------------------------------------------------------------------ */

/* Shared review-and-confirm sheet used by deposit, bill pay, and transfers. */
function ConfirmSheet({
  title,
  rows,
  confirmLabel,
  onConfirm,
  onBack,
}: {
  title: string;
  rows: [string, string][];
  confirmLabel: string;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <div
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#092238]/55 backdrop-blur-[1px] sm:items-center"
      onClick={onBack}
    >
      <div
        className="anim-sheet w-full max-w-md rounded-t-3xl bg-white p-5 pb-7 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d5dde3] sm:hidden" aria-hidden />
        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#007db6]">
          Review & confirm
        </p>
        <h3 className="mt-1 font-display text-lg font-extrabold text-[#12242f]">{title}</h3>
        <dl className="mt-4 divide-y divide-[#eef1f4] rounded-xl border border-[#e8eef3] px-4">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 text-[12.5px]">
              <dt className="text-[#7a8894]">{k}</dt>
              <dd className="max-w-[62%] text-right font-bold text-[#12242f]">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-center text-[11px] text-[#7a8894]">
          Nothing is final until you confirm.
        </p>
        <button
          type="button"
          onClick={onConfirm}
          className="press mt-4 w-full rounded-full bg-[#007db6] py-3.5 text-[13px] font-bold text-white shadow-[0_8px_20px_-8px_rgba(0,125,182,0.65)] active:bg-[#00608c]"
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onBack}
          className="mt-2 w-full py-2 text-[12px] font-bold text-[#51606c]"
        >
          ← Back to edit
        </button>
      </div>
    </div>
  );
}

export function DepositScreen({
  accounts,
  onExecuteTransfer,
  onClose,
}: {
  accounts: AccountRecord[];
  onExecuteTransfer: (p: TransferPayload) => void;
  onClose: () => void;
}) {
  const depositAccounts = accounts.filter((a) => a.kind === "deposit" && a.id !== "cd");
  const [accountId, setAccountId] = useState<AccountId>(depositAccounts[0]?.id ?? "checking");
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [editingAmount, setEditingAmount] = useState(false);
  const [done, setDone] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const account = accounts.find((a) => a.id === accountId) ?? depositAccounts[0];
  const parsed = Number.parseFloat(amount);
  const ready = Boolean(account && frontPreview && backPreview && !Number.isNaN(parsed) && parsed > 0 && parsed <= 2500);

  const handlePhotoChange = (side: "front" | "back", file: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (side === "front") {
      if (frontPreview) URL.revokeObjectURL(frontPreview);
      setFrontPreview(url);
    } else {
      if (backPreview) URL.revokeObjectURL(backPreview);
      setBackPreview(url);
    }
  };

  const submit = () => {
    if (!ready || !account) return;
    onExecuteTransfer({
      fromId: "external",
      toId: account.id,
      amount: parsed,
      memo: "Mobile check deposit (front & back captured)",
      merchantLabel: "Mobile Check Deposit",
      method: "Mobile Deposit",
    });
    setDone(true);
  };

  if (depositAccounts.length === 0 || !account) {
    return (
      <div className="boc-pop">
        <header className="flex h-14 items-center justify-between bg-[#083b56] px-4">
          <button type="button" onClick={onClose} className="text-[14.5px] font-medium text-white">
            CANCEL
          </button>
          <MobileBrandLockup />
          <span className="w-[74px]" aria-hidden />
        </header>
        <FdicStrip />
        <div className="px-4 py-10 text-center">
          <p className="text-[14px] font-bold text-[#12242f]">No eligible deposit account</p>
          <p className="mt-1.5 text-[13px] text-[#5b6770]">
            Open a checking or savings account first to submit a mobile check deposit.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="boc-pop">
      {confirming && (
        <ConfirmSheet
          title="Confirm check deposit"
          rows={[
            ["Deposit to", `${account.name} (${account.mask})`],
            ["Amount", formatCurrency(parsed || 0)],
            ["Check", "Front & back captured"],
            ["Receipt", getActiveCustomerProfile().email],
          ]}
          confirmLabel={`Confirm Deposit · ${formatCurrency(parsed || 0)}`}
          onConfirm={() => {
            setConfirming(false);
            setProcessing(true);
            window.setTimeout(() => {
              submit();
              setProcessing(false);
            }, 1950);
          }}
          onBack={() => setConfirming(false)}
        />
      )}
      {/* Header (Matches Screenshot 3) */}
      <header className="flex h-14 items-center justify-between bg-[#083b56] px-4">
        <button type="button" onClick={onClose} className="text-[14.5px] font-medium text-white">
          CANCEL
        </button>
        <MobileBrandLockup />
        <span className="w-[74px]" aria-hidden />
      </header>
      <FdicStrip />

      <h1 className="px-4 pt-4 text-[15px] font-bold uppercase tracking-[0.04em] text-[#5b6770]">
        DEPOSIT A CHECK
      </h1>

      {processing ? (
        <div className="px-4 py-10">
          <TransactionProcessingState
            kind="deposit"
            title="Scanning & depositing check…"
            subtitle={`Endorsing & posting to ${account.shortName}`}
            toLabel={account.shortName}
            checkNumber="1001"
            amountLabel={formatCurrency(parsed || 0)}
          />
        </div>
      ) : done ? (
        <div className="px-4 py-12 text-center">
          <AnimatedSuccessCheck />
          <h2 className="mt-5 text-[18px] font-bold text-[#12242f]">Check Deposit Submitted</h2>
          <p className="mx-auto mt-2 max-w-xs text-[13.5px] text-[#5b6770]">
            {formatCurrency(parsed)} deposited to {account.name} ({account.mask}). Confirmation
            emailed to <strong className="text-[#12242f]">{getActiveCustomerProfile().email}</strong>.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 rounded-full bg-[#007db6] px-8 py-3 text-[13px] font-bold text-white"
          >
            Back to Accounts
          </button>
        </div>
      ) : (
        <>
          <div className="mt-3 h-2 bg-[#f0f2f4]" aria-hidden />

          {/* Account selector row with masked digits and available balance */}
          <div className="flex items-center gap-4 border-y border-[#e4e7eb] px-4 py-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e8ecef] text-[#4a5568]">
              <CardIcon className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor="dep-acct" className="sr-only">
                Deposit to account
              </label>
              <select
                id="dep-acct"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value as AccountId)}
                className="w-full appearance-none bg-transparent text-[14.5px] font-extrabold uppercase text-[#12242f] outline-none"
              >
                {depositAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {mobileAccountOptionLabel(a)} ({a.mask})
                  </option>
                ))}
              </select>
              <p className="mt-0.5 text-[13px] text-[#5b6770]">
                Limits - Single: $2,500.00 · Avail: {formatCurrency(account.available)}
              </p>
            </div>
            <ChevronDown className="h-5 w-5 shrink-0 text-[#8a97a1]" />
          </div>

          <div className="h-2.5 bg-[#f0f2f4]" aria-hidden />

          {/* Front Check & Back Check capture tiles (real camera / photo upload) */}
          <div className="grid grid-cols-2 divide-x divide-[#e4e7eb] border-y border-[#e4e7eb]">
            {(
              [
                { side: "front", label: "Front Check", preview: frontPreview },
                { side: "back", label: "Back Check", preview: backPreview },
              ] as const
            ).map((tile) => (
              <div key={tile.label} className="px-4 py-5">
                <label
                  className={`relative flex h-24 w-full cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg transition-colors ${
                    tile.preview
                      ? "border border-[#1e7b45]/40 bg-[#f2fbf6]"
                      : "bg-[#f0f2f4] active:bg-[#e3e8ec]"
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) => handlePhotoChange(tile.side, e.target.files?.[0] ?? null)}
                  />
                  {tile.preview ? (
                    <>
                      <img src={tile.preview} alt={tile.label} className="h-full w-full object-cover" />
                      <span className="absolute bottom-1 rounded-full bg-[#12242f]/80 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                        Retake
                      </span>
                    </>
                  ) : (
                    <>
                      <CameraIcon className="h-7 w-7 text-[#005a8c]" />
                      <span className="text-[10px] font-semibold text-[#5b6770]">Open Camera</span>
                    </>
                  )}
                </label>
                <p className="mt-3 text-[14.5px] font-extrabold text-[#12242f]">{tile.label}</p>
              </div>
            ))}
          </div>

          {/* Amount row */}
          <div className="flex items-center justify-between border-b border-[#e4e7eb] px-4 py-4">
            <span className="text-[15px] font-extrabold text-[#12242f]">Amount</span>
            {editingAmount ? (
              <span className="flex items-center gap-1">
                <span className="text-[15px] text-[#5b6770]">$</span>
                <input
                  autoFocus
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  onBlur={() => setEditingAmount(false)}
                  placeholder="0.00"
                  className="w-28 border-b-2 border-[#007db6] bg-transparent text-right text-[15px] font-semibold tabular-nums text-[#12242f] outline-none"
                />
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setEditingAmount(true)}
                className="flex items-center gap-2 text-[15px] tabular-nums text-[#5b6770]"
              >
                <span>{amount ? formatCurrency(parsed || 0) : "$ 0.00"}</span>
                <ArrowRight className="h-4 w-4 text-[#5b6770]" />
              </button>
            )}
          </div>

          {/* Complete email receipt line */}
          <div className="px-4 pb-2 pt-5">
            <button
              type="button"
              onClick={() => ready && setConfirming(true)}
              disabled={!ready}
              className="w-full rounded-full bg-[#007db6] py-4 text-[14px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(0,125,182,0.7)] transition-all enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#c6d1d8] disabled:shadow-none"
            >
              Continue
            </button>
            <p className="mt-2.5 text-center text-[11px] text-[#7a8894]">
              You'll review and confirm on the next step.
            </p>
          </div>
          <div className="min-h-[220px] bg-[#f4f5f7] px-4 py-4">
            <p className="text-[13.5px] text-[#5b6770]">
              A deposit receipt will be sent to your email address on file.
            </p>
            {(!frontPreview || !backPreview) && (
              <p className="mt-3 text-[12px] text-[#7a8894]">
                Tap <strong>Front Check</strong> and <strong>Back Check</strong> above to open your
                camera, enter the exact check amount, then tap <strong>Continue</strong> below.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. PAYMENT DETAIL / BILL PAY                                        */
/* ------------------------------------------------------------------ */

type MobilePayee = {
  id?: string;
  name: string;
  acct: string;
  delivery: string;
  category?: string;
};

export function PaymentScreen({
  accounts,
  onExecuteTransfer,
  onClose,
}: {
  accounts: AccountRecord[];
  onExecuteTransfer: (p: TransferPayload) => void;
  onClose: () => void;
}) {
  const payFromAccounts = accounts.filter((a) => a.kind === "deposit" && a.id !== "cd");
  const [payees, setPayees] = useState<MobilePayee[]>(() => {
    const cached = getCachedStateValue<MobilePayee[]>("boc-billpay-payees-v1", []);
    return Array.isArray(cached) ? cached : [];
  });
  const [addingPayee, setAddingPayee] = useState(false);
  const [newPayeeName, setNewPayeeName] = useState("");
  const [newPayeeAcct, setNewPayeeAcct] = useState("");
  const [payeeIdx, setPayeeIdx] = useState(0);
  const [fromId, setFromId] = useState<AccountId>(payFromAccounts[0]?.id ?? "checking");
  const [sendOn, setSendOn] = useState(() => new Date().toLocaleDateString("en-US"));
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState("One Time");
  const [done, setDone] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const transferHold = useTransferHold();

  const payee = payees[payeeIdx] ?? payees[0];
  const parsed = Number.parseFloat(amount);
  const from = accounts.find((a) => a.id === fromId) ?? payFromAccounts[0];
  const ready =
    !transferHold.blocked &&
    Boolean(payee) &&
    Boolean(from) &&
    !Number.isNaN(parsed) &&
    parsed > 0 &&
    parsed <= (from?.available ?? 0);

  const saveNewPayee = () => {
    if (!newPayeeName.trim()) return;
    const digits = newPayeeAcct.replace(/\D/g, "").slice(-4);
    const created: MobilePayee = {
      id: `pay-${Date.now()}`,
      name: newPayeeName.trim(),
      acct: digits ? `*${digits}` : "*0000",
      delivery: "2 Days to Deliver",
      category: "Biller",
    };
    const next = [...payees, created];
    setPayees(next);
    setPayeeIdx(next.length - 1);
    if (setCachedStateValue("boc-billpay-payees-v1", next) || hasHydrationAttempted()) {
      syncKeyToDatabase("boc-billpay-payees-v1", next);
    }
    setNewPayeeName("");
    setNewPayeeAcct("");
    setAddingPayee(false);
  };

  const submit = () => {
    if (transferHold.blocked || !ready || !payee || !from) return;
    onExecuteTransfer({
      fromId: from.id,
      toId: "external",
      amount: parsed,
      memo: description.trim() || `Bill Pay to ${payee.name}`,
      merchantLabel: `Bill Pay — ${payee.name}`,
      method: "Payment",
    });
    setDone(true);
  };

  if (payFromAccounts.length === 0) {
    return (
      <div className="boc-pop">
        <header className="flex h-14 items-center justify-between bg-[#083b56] px-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Go back"
            className="flex h-10 w-10 items-center justify-center text-white"
          >
            <ArrowLeftIcon className="h-5.5 w-5.5" />
          </button>
          <h1 className="font-display text-[16px] font-bold text-white">Payment Detail</h1>
          <span className="w-10" aria-hidden />
        </header>
        <div className="px-4 py-10 text-center">
          <p className="text-[14px] font-bold text-[#12242f]">No eligible payment account</p>
          <p className="mt-1.5 text-[13px] text-[#5b6770]">
            Open or fund a checking or savings account first to schedule bill payments.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="boc-pop">
      {confirming && payee && from && (
        <ConfirmSheet
          title="Confirm bill payment"
          rows={[
            ["Payee", `${payee.name} (${payee.acct})`],
            ["Pay from", `${from.shortName} (${from.mask})`],
            ["Send on", sendOn],
            ["Amount", formatCurrency(parsed || 0)],
            ["Frequency", frequency],
            ["Delivery", payee.delivery],
          ]}
          confirmLabel={`Confirm Payment · ${formatCurrency(parsed || 0)}`}
          onConfirm={() => {
            setConfirming(false);
            setProcessing(true);
            window.setTimeout(() => {
              submit();
              setProcessing(false);
            }, 1950);
          }}
          onBack={() => setConfirming(false)}
        />
      )}
      <header className="flex h-14 items-center justify-between bg-[#083b56] px-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center text-white"
        >
          <ArrowLeftIcon className="h-5.5 w-5.5" />
        </button>
        <h1 className="font-display text-[16px] font-bold text-white">Payment Detail</h1>
        <span className="w-10" aria-hidden />
      </header>

      {processing ? (
        <div className="px-4 py-10">
          <TransactionProcessingState
            kind="payment"
            title="Sending bill payment…"
            subtitle={`${from.shortName} → ${payee.name}`}
            fromLabel={from.shortName}
            toLabel={payee.name}
            amountLabel={formatCurrency(parsed || 0)}
          />
        </div>
      ) : done ? (
        <div className="px-4 py-14 text-center">
          <AnimatedSuccessCheck />
          <h2 className="mt-5 text-[18px] font-bold text-[#12242f]">Payment Scheduled</h2>
          <p className="mx-auto mt-2 max-w-xs text-[13.5px] text-[#5b6770]">
            {formatCurrency(parsed)} to <strong className="text-[#12242f]">{payee.name}</strong> from{" "}
            {from.shortName} ({from.mask}), sending {sendOn}.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 rounded-full bg-[#007db6] px-8 py-3 text-[13px] font-bold text-white"
          >
            Back to Accounts
          </button>
        </div>
      ) : (
        <>
          <div className="h-2 bg-[#f0f2f4]" aria-hidden />

          {/* Payee Header Row */}
          <div className="border-y border-[#e4e7eb] bg-white px-4 py-4">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e8ecef] text-[#4a5568]">
                <UsersIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                {payees.length === 0 ? (
                  <div>
                    <p className="text-[14px] font-extrabold text-[#12242f]">No payees saved yet</p>
                    <p className="mt-0.5 text-[12.5px] text-[#5b6770]">Tap + Add Payee to add a biller</p>
                  </div>
                ) : (
                  <>
                    <label htmlFor="payee-select" className="sr-only">
                      Select payee
                    </label>
                    <select
                      id="payee-select"
                      value={payeeIdx}
                      onChange={(e) => setPayeeIdx(Number(e.target.value))}
                      className="w-full appearance-none bg-transparent text-[14.5px] font-extrabold text-[#12242f] outline-none"
                    >
                      {payees.map((p, idx) => (
                        <option key={`${p.name}-${idx}`} value={idx}>
                          {p.name} ({p.acct})
                        </option>
                      ))}
                    </select>
                    {payee && <p className="mt-0.5 text-[13.5px] text-[#5b6770]">{payee.delivery}</p>}
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAddingPayee(!addingPayee)}
                className="shrink-0 rounded-full border border-[#007db6] px-3 py-1 text-[11.5px] font-bold text-[#007db6]"
              >
                {addingPayee ? "Cancel" : "+ Add Payee"}
              </button>
            </div>

            {addingPayee && (
              <div className="mt-3 grid gap-2 border-t border-[#eef1f4] pt-3 sm:grid-cols-[1fr_110px_auto]">
                <input
                  value={newPayeeName}
                  onChange={(e) => setNewPayeeName(e.target.value)}
                  placeholder="Biller or payee name"
                  className="h-9 rounded-md border border-[#cfd8de] px-2.5 text-[13px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <input
                  value={newPayeeAcct}
                  onChange={(e) => setNewPayeeAcct(e.target.value)}
                  placeholder="Acct # (opt)"
                  className="h-9 rounded-md border border-[#cfd8de] px-2.5 text-[13px] text-[#12242f] outline-none focus:border-[#007db6]"
                />
                <button
                  type="button"
                  onClick={saveNewPayee}
                  className="h-9 rounded-md bg-[#007db6] px-3 text-[12px] font-bold text-white"
                >
                  Save Payee
                </button>
              </div>
            )}
          </div>

          <div className="h-2.5 bg-[#f0f2f4]" aria-hidden />

          <div className="divide-y divide-[#e4e7eb] border-y border-[#e4e7eb] bg-white">
            {/* Pay From row with account name + masked number + available balance */}
            <div className="flex items-center justify-between gap-4 px-4 py-4">
              <span className="text-[15px] font-extrabold text-[#12242f]">Pay From</span>
              <div className="flex items-center gap-2 text-right">
                <div>
                  <select
                    value={fromId}
                    onChange={(e) => setFromId(e.target.value as AccountId)}
                    className="appearance-none bg-transparent text-right text-[14.5px] font-medium uppercase text-[#5b6770] outline-none"
                    aria-label="Pay from account"
                  >
                    {payFromAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {mobileAccountOptionLabel(a)}
                      </option>
                    ))}
                  </select>
                  <p className="text-[12px] text-[#8a97a1]">
                    *{from.mask.slice(-4)} · Avail {formatCurrency(from.available)}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#5b6770]" />
              </div>
            </div>

            <Row label="Send On">
              <input
                value={sendOn}
                onChange={(e) => setSendOn(e.target.value)}
                className="w-28 bg-transparent text-right text-[15px] tabular-nums text-[#5b6770] outline-none"
                aria-label="Send on date"
              />
            </Row>

            <Row label="Amount">
              <span className="flex items-center gap-0.5">
                <span className="text-[15px] text-[#5b6770]">$</span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  className="w-20 bg-transparent text-right text-[15px] tabular-nums text-[#5b6770] outline-none"
                  aria-label="Amount"
                />
              </span>
            </Row>

            <Row label="Description (optional)">
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add memo"
                className="w-40 bg-transparent text-right text-[14.5px] text-[#5b6770] outline-none placeholder:text-[#b6c0c8]"
                aria-label="Description"
              />
            </Row>
          </div>

          <div className="h-2.5 bg-[#f0f2f4]" aria-hidden />

          <div className="border-y border-[#e4e7eb] bg-white">
            <Row label="Frequency">
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="appearance-none bg-transparent text-right text-[15px] text-[#5b6770] outline-none"
                aria-label="Frequency"
              >
                {["One Time", "Weekly", "Biweekly", "Monthly"].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </Row>
          </div>

          <div className="px-4 pb-2 pt-5">
            {transferHold.blocked && (
              <div role="alert" className="mb-3 rounded-xl border border-[#e8d3a8] bg-[#fdf6e8] p-3">
                <p className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-[#8a5a13]">
                  Bill pay paused by Banc of California
                </p>
                <p className="mt-1 text-[12px] font-semibold leading-relaxed text-[#5f4410]">{transferHold.message}</p>
              </div>
            )}
            <button
              type="button"
              onClick={() => ready && setConfirming(true)}
              disabled={!ready}
              className="w-full rounded-full bg-[#007db6] py-4 text-[14px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(0,125,182,0.7)] transition-all enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#c6d1d8] disabled:shadow-none"
            >
              {transferHold.blocked ? "Bill pay paused" : "Continue"}
            </button>
            <p className="mt-2.5 text-center text-[11px] text-[#7a8894]">
              You'll review and confirm on the next step.
            </p>
          </div>
          <div className="min-h-[180px] bg-[#f4f5f7] px-4 pt-3">
            {!ready && parsed > from.available && (
              <p className="text-[12.5px] font-semibold text-[#b3261e]">
                Amount exceeds the available balance in {from.shortName}.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. NATIVE MOBILE TRANSFERS SCREEN (Matches Payment Detail layout)  */
/* ------------------------------------------------------------------ */

type MobileTransferChoice = AccountId | `ext:${string}`;

function isMobileExternalChoice(choice: string): choice is `ext:${string}` {
  return choice.startsWith("ext:");
}

export function MobileTransferScreen({
  accounts,
  defaultFromId,
  onExecuteTransfer,
  onOpenSettings,
  onClose,
}: {
  accounts: AccountRecord[];
  defaultFromId?: AccountId;
  onExecuteTransfer: (p: TransferPayload) => void;
  onOpenSettings?: () => void;
  onClose: () => void;
}) {
  const transferable = accounts.filter((a) => a.kind === "deposit" && a.id !== "cd");
  const [linkedExternalAccounts, setLinkedExternalAccounts] = useState<LinkedExternalAccount[]>(() =>
    getActiveLinkedExternalAccounts(),
  );

  useEffect(() => {
    const refreshExternalAccounts = () => {
      setLinkedExternalAccounts(getActiveLinkedExternalAccounts());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === EXTERNAL_ACCOUNTS_KEY) refreshExternalAccounts();
    };
    window.addEventListener("boc-external-accounts-updated", refreshExternalAccounts);
    window.addEventListener("boc-db-hydrated", refreshExternalAccounts);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("boc-external-accounts-updated", refreshExternalAccounts);
      window.removeEventListener("boc-db-hydrated", refreshExternalAccounts);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const resolvedDefaultFrom: MobileTransferChoice =
    defaultFromId && transferable.some((a) => a.id === defaultFromId)
      ? defaultFromId
      : transferable[0]?.id ?? "checking";

  const resolvedDefaultTo: MobileTransferChoice =
    transferable.find((a) => a.id !== resolvedDefaultFrom)?.id ??
    (linkedExternalAccounts[0] ? `ext:${linkedExternalAccounts[0].id}` : resolvedDefaultFrom);

  const [fromChoice, setFromChoice] = useState<MobileTransferChoice>(resolvedDefaultFrom);
  const [toChoice, setToChoice] = useState<MobileTransferChoice>(resolvedDefaultTo);
  const [sendOn, setSendOn] = useState(new Date().toLocaleDateString("en-US"));
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [frequency, setFrequency] = useState("One Time");
  const [done, setDone] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pinStep, setPinStep] = useState<"none" | "entry" | "setup">("none");
  const [transferPin, setTransferPin] = useState("");
  const [setupPin, setSetupPin] = useState("");
  const [confirmSetupPin, setConfirmSetupPin] = useState("");
  const [setupPinField, setSetupPinField] = useState<"new" | "confirm">("new");
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState("");

  const resolveEndpoint = (choice: MobileTransferChoice):
    | { kind: "internal"; account: AccountRecord }
    | { kind: "external"; account: LinkedExternalAccount }
    | null => {
    if (isMobileExternalChoice(choice)) {
      const extId = choice.slice(4);
      const ext = linkedExternalAccounts.find((item) => item.id === extId);
      return ext ? { kind: "external", account: ext } : null;
    }
    const acc = accounts.find((a) => a.id === choice);
    return acc ? { kind: "internal", account: acc } : null;
  };

  const totalEndpoints = transferable.length + linkedExternalAccounts.length;
  const resolvedFromEndpoint = resolveEndpoint(fromChoice);
  const fromEndpoint =
    resolvedFromEndpoint ??
    (transferable[0] ? { kind: "internal" as const, account: transferable[0] } : null);
  const effectiveFromChoice: MobileTransferChoice =
    resolvedFromEndpoint
      ? fromChoice
      : fromEndpoint?.kind === "internal"
        ? fromEndpoint.account.id
        : fromChoice;

  const resolvedToEndpoint = resolveEndpoint(toChoice);
  const toEndpoint =
    resolvedToEndpoint ??
    (transferable.find((a) => a.id !== effectiveFromChoice)
      ? {
          kind: "internal" as const,
          account: transferable.find((a) => a.id !== effectiveFromChoice)!,
        }
      : linkedExternalAccounts[0]
        ? { kind: "external" as const, account: linkedExternalAccounts[0] }
        : fromEndpoint);
  const effectiveToChoice: MobileTransferChoice =
    resolvedToEndpoint
      ? toChoice
      : toEndpoint?.kind === "external"
        ? `ext:${toEndpoint.account.id}`
        : toEndpoint?.kind === "internal"
          ? toEndpoint.account.id
          : toChoice;

  if (transferable.length === 0 || totalEndpoints < 2 || !fromEndpoint || !toEndpoint) {
    return (
      <div className="boc-pop">
        <div className="flex items-center justify-between bg-[#164b66] px-4 py-3 text-white">
          <button type="button" onClick={onClose} className="inline-flex items-center gap-1 text-[14px] font-medium">
            <ArrowLeftIcon className="h-4 w-4" /> Back
          </button>
          <span className="text-[14px] font-bold">Transfer Money</span>
          <span className="w-12" />
        </div>
        <div className="px-4 py-10 text-center">
          <div className="mx-auto max-w-xs rounded-[14px] bg-white p-6 shadow-sm ring-1 ring-[#12242f]/8">
            <p className="text-[14px] font-bold text-[#12242f]">Transfers need at least 2 accounts</p>
            <p className="mt-2 text-[13px] leading-relaxed text-[#4f6472]">
              You currently have {transferable.length} eligible Banc deposit account{transferable.length === 1 ? "" : "s"} and {linkedExternalAccounts.length} linked external account{linkedExternalAccounts.length === 1 ? "" : "s"}. Link an external bank account in Settings or add another deposit account to transfer funds.
            </p>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-4 w-full rounded-[10px] bg-[#007db6] py-2.5 text-[14px] font-semibold text-white"
              >
                Link External Account
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-2.5 w-full rounded-[10px] border border-[#c9d4dc] bg-white py-2.5 text-[14px] font-semibold text-[#12242f]"
            >
              Back to Accounts
            </button>
          </div>
        </div>
      </div>
    );
  }

  const endpointShortLabel = (
    ep: { kind: "internal"; account: AccountRecord } | { kind: "external"; account: LinkedExternalAccount },
  ) =>
    ep.kind === "internal"
      ? ep.account.shortName
      : ep.account.nickname
        ? `${ep.account.nickname} · ${ep.account.bank}`
        : ep.account.bank;

  const endpointDetailLabel = (
    ep: { kind: "internal"; account: AccountRecord } | { kind: "external"; account: LinkedExternalAccount },
  ) =>
    ep.kind === "internal"
      ? `${ep.account.shortName} (${ep.account.mask})`
      : `${ep.account.bank} (${ep.account.accountType} •••• ${ep.account.last4})`;

  const parsed = Number.parseFloat(amount);
  const bothExternal = fromEndpoint.kind === "external" && toEndpoint.kind === "external";
  const exceedsBalance =
    fromEndpoint.kind === "internal" && !Number.isNaN(parsed) && parsed > fromEndpoint.account.available;
  const ready =
    effectiveFromChoice !== effectiveToChoice &&
    !bothExternal &&
    !Number.isNaN(parsed) &&
    parsed > 0 &&
    !exceedsBalance;

  const submit = () => {
    if (!ready) return;
    const fromPayloadId: AccountId | "external" =
      fromEndpoint.kind === "internal" ? fromEndpoint.account.id : "external";
    const toPayloadId: AccountId | "external" =
      toEndpoint.kind === "internal" ? toEndpoint.account.id : "external";

    let merchantLabel = `Transfer ${endpointShortLabel(fromEndpoint)} → ${endpointShortLabel(toEndpoint)}`;
    let defaultMemo = `Mobile transfer (${frequency})`;

    if (fromEndpoint.kind === "internal" && toEndpoint.kind === "external") {
      merchantLabel = `External Transfer Out — ${fromEndpoint.account.shortName} → ${toEndpoint.account.bank}`;
      defaultMemo = `Linked external transfer to ${toEndpoint.account.bank} ••••${toEndpoint.account.last4}`;
    } else if (fromEndpoint.kind === "external" && toEndpoint.kind === "internal") {
      merchantLabel = `External Transfer In — ${fromEndpoint.account.bank} → ${toEndpoint.account.shortName}`;
      defaultMemo = `Linked external transfer from ${fromEndpoint.account.bank} ••••${fromEndpoint.account.last4}`;
    }

    onExecuteTransfer({
      fromId: fromPayloadId,
      toId: toPayloadId,
      amount: parsed,
      memo: memo.trim() || defaultMemo,
      merchantLabel,
      method: "Transfer",
    });
    setDone(true);
  };

  const beginPinAuthorization = () => {
    setPinError("");
    setTransferPin("");
    setSetupPin("");
    setConfirmSetupPin("");
    setSetupPinField("new");
    setPinStep(hasTransferPinForActiveCustomer() ? "entry" : "setup");
  };

  const appendPinDigit = (digit: string) => {
    setPinError("");
    if (pinStep === "entry") {
      setTransferPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`));
      return;
    }
    if (setupPinField === "new") {
      setSetupPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`));
      return;
    }
    setConfirmSetupPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`));
  };

  const deletePinDigit = () => {
    setPinError("");
    if (pinStep === "entry") {
      setTransferPin((prev) => prev.slice(0, -1));
      return;
    }
    if (setupPinField === "new") {
      setSetupPin((prev) => prev.slice(0, -1));
      return;
    }
    setConfirmSetupPin((prev) => prev.slice(0, -1));
  };

  const clearPinDigits = () => {
    setPinError("");
    if (pinStep === "entry") {
      setTransferPin("");
      return;
    }
    if (setupPinField === "new") {
      setSetupPin("");
      return;
    }
    setConfirmSetupPin("");
  };

  const runAuthorizedTransfer = () => {
    setPinStep("none");
    setProcessing(true);
    window.setTimeout(() => {
      submit();
      setProcessing(false);
    }, 1950);
  };

  const confirmExistingPin = () => {
    if (!/^\d{4}$/.test(transferPin.trim())) {
      setPinError("Enter your 4 digit transfer PIN.");
      return;
    }
    setPinError("");
    setPinLoading(true);
    window.setTimeout(() => {
      if (!verifyTransferPinForActiveCustomer(transferPin)) {
        setPinLoading(false);
        setPinError("Transfer PIN is incorrect.");
        return;
      }
      setPinLoading(false);
      runAuthorizedTransfer();
    }, 700);
  };

  const confirmSetupPinAndTransfer = () => {
    if (!/^\d{4}$/.test(setupPin.trim())) {
      setPinError("Set a 4 digit transfer PIN.");
      return;
    }
    if (!/^\d{4}$/.test(confirmSetupPin.trim())) {
      setPinError("Confirm your 4 digit transfer PIN.");
      return;
    }
    if (setupPin !== confirmSetupPin) {
      setPinError("PIN and confirmation do not match.");
      return;
    }

    setPinError("");
    setPinLoading(true);
    window.setTimeout(() => {
      const result = setInitialTransferPinForActiveCustomer(setupPin);
      if (!result.ok) {
        setPinLoading(false);
        setPinError(result.error || "Unable to save transfer PIN.");
        return;
      }
      setPinLoading(false);
      runAuthorizedTransfer();
    }, 700);
  };

  return (
    <div className="boc-pop">
      {confirming && (
        <ConfirmSheet
          title="Confirm transfer"
          rows={[
            ["From", endpointDetailLabel(fromEndpoint)],
            ["To", endpointDetailLabel(toEndpoint)],
            ["Date", sendOn],
            ["Amount", formatCurrency(parsed || 0)],
            ["Frequency", frequency],
            ["Memo", memo.trim() || "—"],
          ]}
          confirmLabel={
            fromEndpoint.kind === "external"
              ? `Confirm Transfer · ${formatCurrency(parsed || 0)}`
              : `Continue to PIN · ${formatCurrency(parsed || 0)}`
          }
          onConfirm={() => {
            setConfirming(false);
            if (fromEndpoint.kind === "external") {
              runAuthorizedTransfer();
              return;
            }
            beginPinAuthorization();
          }}
          onBack={() => setConfirming(false)}
        />
      )}
      {pinStep !== "none" && (
        <div
          className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#092238]/55 backdrop-blur-[1px] sm:items-center"
          onClick={() => {
            setPinStep("none");
            setConfirming(true);
          }}
        >
          <div
            className="anim-sheet w-full max-w-md rounded-t-3xl bg-white p-5 pb-7 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d5dde3] sm:hidden" aria-hidden />
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#007db6]">
              Transfer Security
            </p>
            <h3 className="mt-1 font-display text-lg font-extrabold text-[#12242f]">
              {pinStep === "entry" ? "Enter Transfer PIN" : "Create Your Transfer PIN"}
            </h3>
            <p className="mt-1 text-[12px] text-[#5b6770]">
              {pinStep === "entry"
                ? `Authorize ${formatCurrency(parsed || 0)} to continue.`
                : "First transfer only: create a 4 digit PIN for future approvals."}
            </p>

            {pinStep === "entry" ? (
              <div className="mt-4 flex justify-center gap-2">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <span
                    key={`entry-dot-${idx}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d3dce2] text-lg font-bold text-[#011a29]"
                  >
                    {idx < transferPin.length ? "*" : "-"}
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSetupPinField("new")}
                    className={`rounded-lg border px-3 py-2 text-left ${
                      setupPinField === "new" ? "border-[#007db6] bg-[#eef7fb]" : "border-[#d3dce2]"
                    }`}
                  >
                    <p className="text-[11px] font-bold text-[#5b6770]">Set PIN</p>
                    <p className="font-mono text-[14px] font-bold text-[#011a29]">
                      {setupPin.padEnd(4, "-").replace(/\d/g, "*")}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupPinField("confirm")}
                    className={`rounded-lg border px-3 py-2 text-left ${
                      setupPinField === "confirm" ? "border-[#007db6] bg-[#eef7fb]" : "border-[#d3dce2]"
                    }`}
                  >
                    <p className="text-[11px] font-bold text-[#5b6770]">Confirm PIN</p>
                    <p className="font-mono text-[14px] font-bold text-[#011a29]">
                      {confirmSetupPin.padEnd(4, "-").replace(/\d/g, "*")}
                    </p>
                  </button>
                </div>
                <p className="text-[11px] text-[#7a8894]">
                  Active field: {setupPinField === "new" ? "Set PIN" : "Confirm PIN"}
                </p>
              </div>
            )}

            {pinError && <p className="mt-3 text-center text-[12px] font-semibold text-[#b3261e]">{pinError}</p>}

            <div className="mt-4 grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendPinDigit(digit)}
                  className="rounded-lg border border-[#d3dce2] bg-white py-3 font-mono text-base font-extrabold text-[#011a29]"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={clearPinDigits}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 text-[12px] font-bold text-[#51606c]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => appendPinDigit("0")}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 font-mono text-base font-extrabold text-[#011a29]"
              >
                0
              </button>
              <button
                type="button"
                onClick={deletePinDigit}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 text-[12px] font-bold text-[#51606c]"
              >
                Delete
              </button>
            </div>

            <button
              type="button"
              disabled={pinLoading}
              onClick={pinStep === "entry" ? confirmExistingPin : confirmSetupPinAndTransfer}
              className="mt-4 w-full rounded-full bg-[#007db6] py-3.5 text-[13px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-70"
            >
              {pinLoading
                ? "Authorizing..."
                : `${pinStep === "entry" ? "Confirm Transfer" : "Save PIN & Confirm"} · ${formatCurrency(parsed || 0)}`}
            </button>
            <button
              type="button"
              onClick={() => {
                setPinStep("none");
                setConfirming(true);
              }}
              className="mt-2 w-full py-2 text-[12px] font-bold text-[#51606c]"
            >
              ← Back to review
            </button>
          </div>
        </div>
      )}
      <header className="flex h-14 items-center justify-between bg-[#083b56] px-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center text-white"
        >
          <ArrowLeftIcon className="h-5.5 w-5.5" />
        </button>
        <h1 className="font-display text-[16px] font-bold text-white">Transfer Funds</h1>
        <span className="w-10" aria-hidden />
      </header>
      <FdicStrip />

      {processing ? (
        <div className="px-4 py-10">
          <TransactionProcessingState
            kind="transfer"
            title="Transferring funds…"
            subtitle={`${endpointShortLabel(fromEndpoint)} → ${endpointShortLabel(toEndpoint)}`}
            fromLabel={endpointShortLabel(fromEndpoint)}
            toLabel={endpointShortLabel(toEndpoint)}
            amountLabel={formatCurrency(parsed || 0)}
          />
        </div>
      ) : done ? (
        <div className="px-4 py-14 text-center">
          <AnimatedSuccessCheck />
          <h2 className="mt-5 text-[18px] font-bold text-[#12242f]">Transfer Completed</h2>
          <p className="mx-auto mt-2 max-w-xs text-[13.5px] text-[#5b6770]">
            {formatCurrency(parsed)} transferred from{" "}
            <strong className="text-[#12242f]">{endpointDetailLabel(fromEndpoint)}</strong> to{" "}
            <strong className="text-[#12242f]">{endpointDetailLabel(toEndpoint)}</strong>.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 rounded-full bg-[#007db6] px-8 py-3 text-[13px] font-bold text-white"
          >
            Back to Accounts
          </button>
        </div>
      ) : (
        <>
          <div className="h-2.5 bg-[#f0f2f4]" aria-hidden />
          <div className="divide-y divide-[#e4e7eb] border-y border-[#e4e7eb] bg-white">
            <Row label="Transfer From">
              <div className="text-right">
                <select
                  value={effectiveFromChoice}
                  onChange={(e) => setFromChoice(e.target.value as MobileTransferChoice)}
                  className="max-w-[210px] appearance-none truncate bg-transparent text-right text-[14px] font-semibold uppercase text-[#5b6770] outline-none"
                >
                  <optgroup label="Banc Accounts">
                    {transferable.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.shortName} ({a.mask})
                      </option>
                    ))}
                  </optgroup>
                  {linkedExternalAccounts.length > 0 && (
                    <optgroup label="Linked External Accounts">
                      {linkedExternalAccounts.map((ext) => (
                        <option key={`m-from-${ext.id}`} value={`ext:${ext.id}`}>
                          {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank} ({ext.accountType} •••• {ext.last4})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <p className="text-[11.5px] text-[#8a97a1]">
                  {fromEndpoint.kind === "internal"
                    ? `Avail: ${formatCurrency(fromEndpoint.account.available)}`
                    : `Verified External · ABA ${fromEndpoint.account.routingNumber}`}
                </p>
              </div>
            </Row>

            <Row label="Transfer To">
              <div className="text-right">
                <select
                  value={effectiveToChoice}
                  onChange={(e) => setToChoice(e.target.value as MobileTransferChoice)}
                  className="max-w-[210px] appearance-none truncate bg-transparent text-right text-[14px] font-semibold uppercase text-[#5b6770] outline-none"
                >
                  <optgroup label="Banc Accounts">
                    {transferable.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.shortName} ({a.mask})
                      </option>
                    ))}
                  </optgroup>
                  {linkedExternalAccounts.length > 0 && (
                    <optgroup label="Linked External Accounts">
                      {linkedExternalAccounts.map((ext) => (
                        <option key={`m-to-${ext.id}`} value={`ext:${ext.id}`}>
                          {ext.nickname ? `${ext.nickname} · ${ext.bank}` : ext.bank} ({ext.accountType} •••• {ext.last4})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <p className="text-[11.5px] text-[#8a97a1]">
                  {toEndpoint.kind === "internal"
                    ? `Avail: ${formatCurrency(toEndpoint.account.available)}`
                    : `Verified External · ABA ${toEndpoint.account.routingNumber}`}
                </p>
              </div>
            </Row>

            <Row label="Transfer Date">
              <input
                value={sendOn}
                onChange={(e) => setSendOn(e.target.value)}
                className="w-28 bg-transparent text-right text-[15px] tabular-nums text-[#5b6770] outline-none"
              />
            </Row>

            <Row label="Amount">
              <span className="flex items-center gap-0.5">
                <span className="text-[15px] text-[#5b6770]">$</span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="0.00"
                  className="w-24 bg-transparent text-right text-[15px] tabular-nums text-[#5b6770] outline-none"
                />
              </span>
            </Row>

            <Row label="Memo (optional)">
              <input
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="Optional note"
                className="w-40 bg-transparent text-right text-[14.5px] text-[#5b6770] outline-none"
              />
            </Row>

            <Row label="Frequency">
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="appearance-none bg-transparent text-right text-[15px] text-[#5b6770] outline-none"
              >
                {["One Time", "Weekly", "Biweekly", "Monthly"].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </Row>
          </div>

          <div className="px-4 pb-2 pt-5">
            <button
              type="button"
              onClick={() => ready && setConfirming(true)}
              disabled={!ready}
              className="w-full rounded-full bg-[#007db6] py-4 text-[14px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(0,125,182,0.7)] transition-all enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#c6d1d8] disabled:shadow-none"
            >
              Continue
            </button>
            <p className="mt-2.5 text-center text-[11px] text-[#7a8894]">
              You'll review and confirm on the next step.
            </p>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-3 block w-full text-center text-[12px] font-bold text-[#007db6]"
              >
                + Link or manage external bank accounts
              </button>
            )}
          </div>
          <div className="min-h-[160px] bg-[#f4f5f7] px-4 pt-3">
            {effectiveFromChoice === effectiveToChoice && (
              <p className="text-[12.5px] font-semibold text-[#b3261e]">
                Please select two different accounts for your transfer.
              </p>
            )}
            {bothExternal && effectiveFromChoice !== effectiveToChoice && (
              <p className="text-[12.5px] font-semibold text-[#b3261e]">
                Choose at least one Banc of California account for this transfer.
              </p>
            )}
            {exceedsBalance && fromEndpoint.kind === "internal" && (
              <p className="text-[12.5px] font-semibold text-[#b3261e]">
                Amount exceeds available balance in {fromEndpoint.account.shortName} ({formatCurrency(fromEndpoint.account.available)}).
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-4">
      <span className="text-[15px] font-extrabold text-[#12242f]">{label}</span>
      <span className="flex items-center gap-2">
        {children}
        <ArrowRight className="h-4 w-4 shrink-0 text-[#5b6770]" />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. ALERTS SCREEN (Matches Screenshot 5 + Right-side Balance + Edit) */
/* ------------------------------------------------------------------ */

type AlertGroup = {
  id: string;
  title: string;
  total: number;
  enabled: number;
  on: boolean;
  threshold: string;
  channel: string;
};

export function AlertsScreen({
  accounts,
  onClose,
}: {
  accounts: AccountRecord[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"account" | "service">("account");
  const [accountId, setAccountId] = useState<AccountId>(accounts[0]?.id ?? "checking");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [groups, setGroups] = useState<AlertGroup[]>(() =>
    getCachedStateValue<AlertGroup[]>("boc-mobile-alerts-v1", [
      {
        id: "transfer",
        title: "Account Transfer Alerts",
        total: 7,
        enabled: 0,
        on: false,
        threshold: "$500.00",
        channel: "Push & Email",
      },
      {
        id: "balance",
        title: "Balance Alerts",
        total: 3,
        enabled: 0,
        on: false,
        threshold: "$250.00",
        channel: "SMS & Push",
      },
      {
        id: "stop",
        title: "Stop Pay Alerts",
        total: 4,
        enabled: 0,
        on: false,
        threshold: "All Stop Pays",
        channel: "Email",
      },
    ]),
  );

  const toggle = (id: string) => {
    const next = groups.map((g) => (g.id === id ? { ...g, on: !g.on, enabled: g.on ? 0 : 1 } : g));
    setGroups(next);
    if (setCachedStateValue("boc-mobile-alerts-v1", next) || hasHydrationAttempted()) {
      syncKeyToDatabase("boc-mobile-alerts-v1", next);
    }
  };

  const account = accounts.find((a) => a.id === accountId) ?? accounts[0];

  return (
    <div className="boc-pop">
      <header className="flex h-14 items-center justify-between bg-[#083b56] px-4">
        <button type="button" onClick={onClose} className="text-[14px] font-medium text-white">
          Close
        </button>
        <h1 className="font-display text-[16px] font-bold text-white">Alerts</h1>
        <span className="w-10" aria-hidden />
      </header>

      <div className="flex border-b border-[#e5eaee]" role="tablist" aria-label="Alert types">
        {(
          [
            { id: "account", label: "Account Alerts" },
            { id: "service", label: "Service Alerts" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`relative flex-1 py-3.5 text-[14.5px] font-semibold transition-colors ${
              tab === t.id ? "text-[#12242f]" : "text-[#5b6770]"
            }`}
          >
            {t.label}
            {tab === t.id && (
              <span className="absolute inset-x-4 bottom-0 h-[3px] bg-[#0065b3]" />
            )}
          </button>
        ))}
      </div>

      <div className="px-4 py-4">
        <p className="text-[14.5px] leading-relaxed text-[#3c4c58]">
          {tab === "account"
            ? "Here is a list of available alerts and your current settings. You can add a new alert and change or delete an existing alert."
            : "Service alerts cover security sign-ins, password changes, and statement notifications. Mandatory security alerts are always active."}
        </p>

        {/* Accounts Dropdown Box matching Screenshot 5 (`VALUE PERSONAL CHECKING` left + `Available... ▾` right) */}
        <label className="mt-4 block rounded-md border border-[#d5dde3] bg-white px-3.5 py-2.5 shadow-2xs">
          <span className="block text-[11.5px] text-[#5b6770]">Accounts</span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value as AccountId)}
              className="min-w-0 flex-1 appearance-none bg-transparent text-[14px] font-medium uppercase text-[#12242f] outline-none"
              aria-label="Select account"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {mobileAccountOptionLabel(a)} ({a.mask})
                </option>
              ))}
            </select>
            <span className="flex shrink-0 items-center gap-1.5 text-[14px] text-[#12242f]">
              <span className="max-w-[110px] truncate">
                Available {formatCurrency(account?.available ?? 0)}
              </span>
              <ChevronDown className="h-4 w-4 text-[#5b6770]" />
            </span>
          </span>
        </label>

        {/* Alert Cards */}
        <div className="mt-4 space-y-4">
          {groups.map((g) => (
            <div
              key={g.id}
              className="rounded-lg border border-[#e2e7ec] bg-white p-4 shadow-[0_2px_6px_rgba(1,26,41,0.08)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[14.5px] font-bold text-[#3c4c58]">{g.title}</h2>
                  <p className="mt-1.5 text-[14px] text-[#3c4c58]">
                    {g.on ? `${g.enabled} of ${g.total} Alerts Enabled` : "No Alerts Enabled"}
                  </p>
                  {g.on && (
                    <p className="mt-2.5 flex items-center gap-2 text-[14.5px] font-bold text-[#0c7a1f]">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#0c7a1f]">
                        <svg
                          viewBox="0 0 16 16"
                          className="h-3 w-3 text-[#0c7a1f]"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.2}
                        >
                          <path d="m3.5 8.5 3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                      Alert On
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setEditingId(editingId === g.id ? null : g.id)}
                  aria-label={`Configure ${g.title}`}
                  className="rounded-md p-1.5 text-[#005a8c] transition-colors hover:bg-[#eaf5fb]"
                >
                  <PencilIcon className="h-5.5 w-5.5" />
                </button>
              </div>

              {/* Expandable Alert Configuration Drawer when Edit Icon is tapped */}
              {editingId === g.id && (
                <div className="mt-3.5 border-t border-[#eef1f4] pt-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#5b6770]">Trigger Threshold:</span>
                    <span className="font-bold text-[#12242f]">{g.threshold}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="font-semibold text-[#5b6770]">Delivery Method:</span>
                    <span className="font-bold text-[#12242f]">{g.channel}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggle(g.id)}
                      className={`rounded-full px-4 py-1.5 text-[11.5px] font-bold text-white ${
                        g.on ? "bg-[#b3261e]" : "bg-[#0c7a1f]"
                      }`}
                    >
                      {g.on ? "Turn Alert Off" : "Turn Alert On"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-[11.5px] font-bold text-[#005a8c]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="mt-6 text-[13.5px] leading-relaxed text-[#3c4c58]">
          Check marks indicate a subscribed alert. Mandatory alerts cannot be deleted.
        </p>
      </div>
    </div>
  );
}

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M11 4H4a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-7" />
      <path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5Z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 5. DELIVERY PREFERENCES                                             */
/* ------------------------------------------------------------------ */

export function DeliveryScreen({
  accounts,
  onClose,
}: {
  accounts: AccountRecord[];
  onClose: () => void;
}) {
  const deliveryRows = accounts.map((a) => ({
    id: a.id,
    label: `${mobileAccountOptionLabel(a)} - *${a.mask.slice(-4)}`,
  }));
  const savedDelivery = getCachedStateValue<{
    email?: string;
    enableAll?: boolean;
    methods?: Record<string, "online" | "paper">;
  }>("boc-delivery-prefs-v1", {});

  const [email, setEmail] = useState(() => savedDelivery.email || getActiveCustomerProfile().email);
  const [editingEmail, setEditingEmail] = useState(false);
  const [docType, setDocType] = useState<"statements" | "tax">("statements");
  const [enableAll, setEnableAll] = useState(savedDelivery.enableAll !== false);
  const [methods, setMethods] = useState<Record<string, "online" | "paper">>(() => ({
    ...Object.fromEntries(deliveryRows.map((r) => [r.id, "online" as const])),
    ...(savedDelivery.methods ?? {}),
  }));
  const [showEsignModal, setShowEsignModal] = useState(false);
  const [consent, setConsent] = useState(true);
  const [saved, setSaved] = useState(false);

  const toggleAllOnline = () => {
    const next = !enableAll;
    setEnableAll(next);
    if (next) {
      setMethods(Object.fromEntries(deliveryRows.map((r) => [r.id, "online" as const])));
    }
  };

  const submit = () => {
    if (!consent) return;
    const payload = { email, enableAll, methods };
    if (setCachedStateValue("boc-delivery-prefs-v1", payload) || hasHydrationAttempted()) {
      syncKeyToDatabase("boc-delivery-prefs-v1", payload);
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="boc-pop">
      <header className="flex h-14 items-center justify-between bg-[#083b56] px-4">
        <button type="button" onClick={onClose} className="text-[14px] font-medium text-white">
          Close
        </button>
        <h1 className="font-display text-[15px] font-bold text-white">Delivery Preferences</h1>
        <span className="w-10" aria-hidden />
      </header>

      <div className="px-4 py-4">
        <p className="text-[13px] leading-relaxed text-[#3c4c58]">
          Please provide the information below. If you change a statement delivery method to
          &quot;Online&quot;, please indicate that you have read our service agreement and
          disclosure information. Click &quot;Submit&quot; to save your changes.
        </p>

        <h2 className="mt-4 text-[14.5px] font-bold text-[#12242f]">Email</h2>
        <p className="mt-1 text-[13px] text-[#3c4c58]">
          Your email address is required if an account&apos;s statement delivery method is
          &quot;Online&quot;.
        </p>

        {/* Primary Email with actual value (redacted in screenshot) + inline Edit */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[13.5px]">
            <span className="font-bold text-[#12242f]">Primary Email: </span>
            {editingEmail ? (
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEditingEmail(false)}
                autoFocus
                className="rounded border border-[#0065b3] px-2 py-0.5 text-[13.5px] text-[#12242f] outline-none"
              />
            ) : (
              <span className="font-semibold text-[#0065b3]">{email}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditingEmail(!editingEmail)}
            className="text-[12px] font-bold text-[#0065b3] underline"
          >
            {editingEmail ? "Done" : "Change Email"}
          </button>
        </div>

        {/* Segmented buttons: Statements and Notices | Tax Forms */}
        <div className="mt-4 inline-flex overflow-hidden rounded-md border border-[#cdd7de]">
          {(
            [
              { id: "statements", label: "Statements and Notices" },
              { id: "tax", label: "Tax Forms" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDocType(t.id)}
              className={`px-4 py-2.5 text-[13px] font-medium transition-colors ${
                docType === t.id ? "bg-[#0065b3] text-white" : "bg-white text-[#12242f]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <p className="mt-6 text-[13.5px] text-[#3c4c58]">
          Portfolio:{" "}
          <strong className="font-bold text-[#12242f]">
            {getActiveCustomerProfile().name.toUpperCase()}
          </strong>
        </p>

        {/* Enable Online For All Accounts Toggle */}
        <div className="mt-3 flex items-center gap-3">
          <span className="text-[13.5px] font-bold text-[#12242f]">
            Enable Online For All Accounts
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enableAll}
            onClick={toggleAllOnline}
            className={`relative inline-flex h-7 w-14 items-center rounded-full border border-[#c5cdd4] transition-colors ${
              enableAll ? "bg-[#0065b3]" : "bg-[#e9edf0]"
            }`}
          >
            <span
              className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                enableAll ? "translate-x-7" : "translate-x-0.5"
              }`}
            />
            <span
              className={`absolute text-[11px] font-semibold ${
                enableAll ? "left-2 text-white" : "right-2 text-[#3c4c58]"
              }`}
            >
              {enableAll ? "Yes" : "No"}
            </span>
          </button>
        </div>

        {/* Account Table matching Screenshot 6 */}
        <table className="mt-4 w-full overflow-hidden border border-[#e2e7ec] text-[12.5px]">
          <thead>
            <tr className="bg-[#eeeeee] text-left font-bold text-[#3c4c58]">
              <th className="px-3.5 py-2.5">Account</th>
              <th className="px-3.5 py-2.5 text-center">Online</th>
              <th className="px-3.5 py-2.5 text-center">Paper</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef1f4] bg-white">
            {deliveryRows.map((row) => (
              <tr key={row.id}>
                <td className="px-3.5 py-3.5 font-medium uppercase leading-snug text-[#3c4c58]">
                  {row.label}
                </td>
                {(["online", "paper"] as const).map((m) => (
                  <td key={m} className="px-3.5 py-3.5 text-center">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={(methods[row.id] ?? "online") === m}
                      aria-label={`${row.label} ${m}`}
                      onClick={() => {
                        setMethods((prev) => ({ ...prev, [row.id]: m }));
                        if (m === "paper") setEnableAll(false);
                      }}
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                        (methods[row.id] ?? "online") === m ? "border-[#0065b3]" : "border-[#8a97a1]"
                      }`}
                    >
                      {(methods[row.id] ?? "online") === m && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#0065b3]" />
                      )}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Service Agreement Fieldset with working + View Electronic Consent */}
        <fieldset className="mt-6 rounded-sm border border-[#e2e7ec] p-4">
          <legend className="px-1.5 text-[13.5px] font-bold text-[#3c4c58]">
            Service Agreement and Disclosure Information
          </legend>
          <button
            type="button"
            onClick={() => setShowEsignModal(!showEsignModal)}
            className="flex items-center gap-1.5 text-[13px] font-medium text-[#0065b3] hover:underline"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#0065b3] text-[11px] leading-none">
              {showEsignModal ? "−" : "+"}
            </span>
            <span>View Electronic Consent</span>
          </button>

          {showEsignModal && (
            <div className="mt-3 rounded-md border border-[#d5dde3] bg-[#f8fafc] p-3 text-[12px] leading-relaxed text-[#3c4c58]">
              <strong className="block text-[#12242f]">
                ESIGN Act Electronic Statement Disclosure
              </strong>
              By enrolling in Online Statements and Notices, you consent to receive periodic
              account statements, legal notices, and tax documents (1099-INT / 1098) electronically
              through Banc of California Online Banking. Paper copies may be requested at any time.
              Confirmation Code: <span className="font-mono font-bold">BOC-ESIGN-2026</span>.
            </div>
          )}

          <p className="mt-3 text-[12.5px] leading-relaxed text-[#3c4c58]">
            For each account that you have specified the &quot;Online&quot; delivery method, a
            paper copy of the document will no longer be produced. We ask that you read our ESIGN
            Consent Agreement information and select the following box to indicate that you agree
            to the terms of use.
          </p>
          <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[13px] text-[#5b6770]">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="h-4 w-4 accent-[#0065b3]"
            />
            <span>I have read and agree to the terms of the Agreement</span>
          </label>
        </fieldset>

        {saved && (
          <p className="mt-4 flex items-center gap-2 rounded-md bg-[#e9f7ef] px-3.5 py-2.5 text-[13px] font-bold text-[#1e7b45]">
            <CheckCircleIcon className="h-4.5 w-4.5" />
            Delivery preferences saved for all selected accounts.
          </p>
        )}

        <div className="mt-5 flex items-center gap-3 pb-4">
          <button
            type="button"
            onClick={submit}
            disabled={!consent}
            className="rounded-full bg-[#005a9e] px-8 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#004880] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Submit
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#b6c0c8] bg-white px-7 py-2.5 text-[13.5px] font-medium text-[#12242f]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
