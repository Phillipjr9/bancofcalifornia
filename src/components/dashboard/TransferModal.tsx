import { useEffect, useState, type FormEvent } from "react";
import { formatCurrency, type AccountRecord } from "../../data/dashboardData";
import type { AccountId } from "../../lib/router";
import {
  EXTERNAL_ACCOUNTS_KEY,
  getActiveLinkedExternalAccounts,
  type LinkedExternalAccount,
} from "../../lib/externalAccounts";
import {
  hasTransferPinForActiveCustomer,
  setInitialTransferPinForActiveCustomer,
  verifyTransferPinForActiveCustomer,
} from "../../lib/transferPin";
import {
  getActiveTransferRestriction,
  transferRestrictionMessage,
  type TransferRestriction,
} from "../../lib/accessRestrictions";
import { CloseIcon, InfoIcon } from "../icons";
import { AnimatedSuccessCheck, TransactionProcessingState } from "./TransactionAnimations";

export type ActionModalKind =
  | null
  | {
      kind: "transfer";
      defaultFrom?: AccountId | `ext:${string}`;
      defaultTo?: AccountId | `ext:${string}`;
    }
  | { kind: "zelle"; accountId: AccountId }
  | { kind: "deposit"; accountId: AccountId }
  | { kind: "wire"; accountId: AccountId }
  | { kind: "credit-draw"; mode: "draw" | "repay" }
  | {
      kind: "pay-liability";
      targetId: AccountId;
      fromId?: AccountId;
      suggestedAmount: number;
    };

export type TransferPayload = {
  fromId: AccountId | "external";
  toId: AccountId | "external";
  amount: number;
  memo: string;
  merchantLabel: string;
  method:
    | "Transfer"
    | "Zelle®"
    | "Mobile Deposit"
    | "Wire"
    | "Credit Draw"
    | "Payment"
    | "Reward Credit";
};

type TransferEndpointChoice = AccountId | `ext:${string}`;

/** An administrator-frozen account must not be used as a source until it is reopened. */
function frozenSourceError(account: { status?: string; shortName?: string }): string | null {
  if (account.status !== "Frozen") return null;
  return `${account.shortName ?? "This account"} is frozen by Banc of California and cannot send funds. Call 877-770-BANC (2262) if you did not expect this.`;
}

function isExternalChoice(choice: string): choice is `ext:${string}` {
  return choice.startsWith("ext:");
}

export function TransferModal({
  modal,
  accounts,
  onClose,
  onExecute,
}: {
  modal: ActionModalKind;
  accounts: AccountRecord[];
  onClose: () => void;
  onExecute: (payload: TransferPayload) => void;
}) {
  const transferableDeposits = accounts.filter((a) => a.kind === "deposit" && a.id !== "cd");
  const fallbackTransferFrom: AccountId = transferableDeposits[0]?.id ?? "checking";

  const [linkedExternalAccounts, setLinkedExternalAccounts] = useState<LinkedExternalAccount[]>(() =>
    getActiveLinkedExternalAccounts(),
  );

  const validEndpointChoice = (choice: TransferEndpointChoice): boolean => {
    if (isExternalChoice(choice)) {
      return linkedExternalAccounts.some((ext) => `ext:${ext.id}` === choice);
    }
    return transferableDeposits.some((a) => a.id === choice);
  };

  const defaultFrom: TransferEndpointChoice =
    modal?.kind === "transfer"
      ? modal.defaultFrom && validEndpointChoice(modal.defaultFrom)
        ? modal.defaultFrom
        : fallbackTransferFrom
      : modal?.kind === "zelle" || modal?.kind === "wire"
        ? modal.accountId
        : modal?.kind === "pay-liability"
          ? modal.fromId ?? fallbackTransferFrom
          : modal?.kind === "credit-draw" && modal.mode === "repay"
            ? transferableDeposits[0]?.id ?? "business-checking"
            : accounts.find((a) => a.kind === "credit")?.id ?? "business-credit";

  const fallbackTransferTo: TransferEndpointChoice =
    transferableDeposits.find((a) => a.id !== defaultFrom)?.id ??
    (linkedExternalAccounts[0] ? `ext:${linkedExternalAccounts[0].id}` : defaultFrom);

  const defaultTo: TransferEndpointChoice =
    modal?.kind === "transfer"
      ? modal.defaultTo && validEndpointChoice(modal.defaultTo) && modal.defaultTo !== defaultFrom
        ? modal.defaultTo
        : fallbackTransferTo
      : modal?.kind === "deposit"
        ? modal.accountId
        : modal?.kind === "pay-liability"
          ? modal.targetId
          : modal?.kind === "credit-draw" && modal.mode === "draw"
            ? "business-checking"
            : "business-credit";

  const [transferFromChoice, setTransferFromChoice] = useState<TransferEndpointChoice>(defaultFrom);
  const [transferToChoice, setTransferToChoice] = useState<TransferEndpointChoice>(defaultTo);
  const [amount, setAmount] = useState(
    modal?.kind === "pay-liability"
      ? String(modal.suggestedAmount)
      : modal?.kind === "credit-draw"
        ? "10000"
        : modal?.kind === "wire"
          ? "5000"
          : "500",
  );
  const [recipient, setRecipient] = useState("");
  const [bankName, setBankName] = useState("");
  const [routing, setRouting] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [confirmAccountNumber, setConfirmAccountNumber] = useState("");
  const [checkNum, setCheckNum] = useState("");
  const [memo, setMemo] = useState("");
  const [transferPin, setTransferPin] = useState("");
  const [setupPin, setSetupPin] = useState("");
  const [confirmSetupPin, setConfirmSetupPin] = useState("");
  const [setupPinField, setSetupPinField] = useState<"new" | "confirm">("new");
  const [pinLoading, setPinLoading] = useState(false);
  const [error, setError] = useState("");
  const [doneRef, setDoneRef] = useState<string | null>(null);
  const [stage, setStage] = useState<"form" | "confirm" | "pin" | "pin-setup" | "processing" | "done">("form");
  const [pendingPayload, setPendingPayload] = useState<TransferPayload | null>(null);
  const [pendingExternalFrom, setPendingExternalFrom] = useState<LinkedExternalAccount | null>(null);
  const [pendingExternalTo, setPendingExternalTo] = useState<LinkedExternalAccount | null>(null);
  const [restriction, setRestriction] = useState<TransferRestriction>(() => getActiveTransferRestriction());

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

  useEffect(() => {
    if (!modal) return;
    setTransferFromChoice(defaultFrom);
    setTransferToChoice(defaultTo);
    setStage("form");
    setError("");
    setDoneRef(null);
    setPendingPayload(null);
    setPendingExternalFrom(null);
    setPendingExternalTo(null);
    setRestriction(getActiveTransferRestriction());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);

  if (!modal) return null;

  const resolveTransferChoice = (choice: TransferEndpointChoice):
    | { kind: "internal"; account: AccountRecord }
    | { kind: "external"; account: LinkedExternalAccount }
    | null => {
    if (isExternalChoice(choice)) {
      const externalId = choice.slice(4);
      const external = linkedExternalAccounts.find((item) => item.id === externalId);
      return external ? { kind: "external", account: external } : null;
    }
    const internal = accounts.find((item) => item.id === choice);
    return internal ? { kind: "internal", account: internal } : null;
  };

  const parsedAmount = Number.parseFloat(amount);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    // Checked again here: the hold could have been applied after this modal opened.
    const hold = getActiveTransferRestriction();
    if (hold.restricted && modal?.kind !== "deposit") {
      setRestriction(hold);
      setError(transferRestrictionMessage(hold));
      return;
    }
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a valid dollar amount greater than $0.");
      return;
    }

    if (modal.kind === "transfer") {
      if (transferFromChoice === transferToChoice) {
        setError("Choose two different transfer accounts.");
        return;
      }

      const source = resolveTransferChoice(transferFromChoice);
      const destination = resolveTransferChoice(transferToChoice);
      if (!source || !destination) {
        setError("Select valid transfer accounts.");
        return;
      }
      if (source.kind === "external" && destination.kind === "external") {
        setError("Choose at least one Banc account for this transfer.");
        return;
      }

      if (source.kind === "internal") {
        const frozen = frozenSourceError(source.account);
        if (frozen) {
          setError(frozen);
          return;
        }
      }

      if (source.kind === "internal" && parsedAmount > source.account.available) {
        setError(`Amount exceeds available funds (${formatCurrency(source.account.available)}).`);
        return;
      }

      const fromPayloadId: AccountId | "external" =
        source.kind === "internal" ? source.account.id : "external";
      const toPayloadId: AccountId | "external" =
        destination.kind === "internal" ? destination.account.id : "external";

      let merchantLabel = "Internal Transfer";
      let defaultMemo = "Internal Transfer";

      if (source.kind === "internal" && destination.kind === "internal") {
        merchantLabel = `Transfer ${source.account.shortName} → ${destination.account.shortName}`;
        defaultMemo = "Internal Transfer";
        setPendingExternalFrom(null);
        setPendingExternalTo(null);
      } else if (source.kind === "internal" && destination.kind === "external") {
        merchantLabel = `External Transfer Out — ${source.account.shortName} → ${destination.account.bank}`;
        defaultMemo = `Linked external transfer to ${destination.account.bank} ••••${destination.account.last4}`;
        setRecipient(`${destination.account.bank} (•••• ${destination.account.last4})`);
        setPendingExternalFrom(null);
        setPendingExternalTo(destination.account);
      } else if (source.kind === "external" && destination.kind === "internal") {
        merchantLabel = `External Transfer In — ${source.account.bank} → ${destination.account.shortName}`;
        defaultMemo = `Linked external transfer from ${source.account.bank} ••••${source.account.last4}`;
        setRecipient(`${source.account.bank} (•••• ${source.account.last4})`);
        setPendingExternalFrom(source.account);
        setPendingExternalTo(null);
      }

      setPendingPayload({
        fromId: fromPayloadId,
        toId: toPayloadId,
        amount: parsedAmount,
        memo: memo.trim() || defaultMemo,
        merchantLabel,
        method: "Transfer",
      });
    } else if (modal.kind === "zelle") {
      setPendingExternalFrom(null);
      setPendingExternalTo(null);
      if (!recipient.trim()) {
        setError("Enter a recipient name, email, or mobile number.");
        return;
      }
      const src = accounts.find((a) => a.id === modal.accountId);
      if (src) {
        const frozen = frozenSourceError(src);
        if (frozen) {
          setError(frozen);
          return;
        }
      }
      if (src && parsedAmount > src.available) {
        setError(`Exceeds available checking balance (${formatCurrency(src.available)}).`);
        return;
      }
      setPendingPayload({
        fromId: modal.accountId,
        toId: "external",
        amount: parsedAmount,
        memo: memo.trim() || "Sent instantly with Zelle®",
        merchantLabel: `Zelle® to ${recipient.trim()}`,
        method: "Zelle®",
      });
    } else if (modal.kind === "deposit") {
      setPendingExternalFrom(null);
      setPendingExternalTo(null);
      setPendingPayload({
        fromId: "external",
        toId: modal.accountId,
        amount: parsedAmount,
        memo: memo.trim() || `Mobile check capture #${checkNum || "1092"}`,
        merchantLabel: `Mobile Check Deposit #${checkNum || "1092"}`,
        method: "Mobile Deposit",
      });
    } else if (modal.kind === "wire") {
      setPendingExternalFrom(null);
      setPendingExternalTo(null);
      if (!recipient.trim()) {
        setError("Enter a beneficiary business or recipient name.");
        return;
      }
      if (!bankName.trim()) {
        setError("Enter the receiving bank name.");
        return;
      }
      if (routing.length !== 9) {
        setError("Enter a valid 9-digit ABA routing number.");
        return;
      }
      if (accountNumber.length < 6) {
        setError("Enter a valid beneficiary account number.");
        return;
      }
      if (accountNumber !== confirmAccountNumber) {
        setError("Beneficiary account number and confirmation do not match.");
        return;
      }
      const src = accounts.find((a) => a.id === modal.accountId);
      if (src) {
        const frozen = frozenSourceError(src);
        if (frozen) {
          setError(frozen);
          return;
        }
      }
      if (src && parsedAmount > src.available) {
        setError(`Exceeds available operating balance (${formatCurrency(src.available)}).`);
        return;
      }
      const last4 = accountNumber.slice(-4);
      setPendingPayload({
        fromId: modal.accountId,
        toId: "external",
        amount: parsedAmount,
        memo:
          memo.trim() ||
          `Bank ${bankName.trim()} · ABA ${routing} · Acct ••••${last4} · Dual-Control Wire`,
        merchantLabel: `Outbound Wire — ${recipient.trim()}`,
        method: "Wire",
      });
    } else if (modal.kind === "credit-draw") {
      setPendingExternalFrom(null);
      setPendingExternalTo(null);
      const creditAcc = accounts.find((a) => a.id === "business-credit");
      const bizChecking =
        accounts.find((a) => a.id === "business-checking") ??
        accounts.find((a) => a.group === "business" && a.kind === "deposit") ??
        accounts.find((a) => a.kind === "deposit" && a.id !== "cd");
      if (!creditAcc || !bizChecking) {
        setError("Both an active Commercial Line of Credit and an eligible deposit account are required.");
        return;
      }
      if (modal.mode === "draw") {
        if (parsedAmount > creditAcc.available) {
          setError(`Exceeds remaining available credit (${formatCurrency(creditAcc.available)}).`);
          return;
        }
        setPendingPayload({
          fromId: creditAcc.id,
          toId: bizChecking.id,
          amount: parsedAmount,
          memo: memo.trim() || `Working capital advance to ${bizChecking.shortName}`,
          merchantLabel: `Credit Line Draw → ${bizChecking.shortName} ${bizChecking.mask}`,
          method: "Credit Draw",
        });
      } else {
        if (parsedAmount > creditAcc.balance) {
          setError(`Exceeds current principal drawn (${formatCurrency(creditAcc.balance)}).`);
          return;
        }
        if (parsedAmount > bizChecking.available) {
          setError(`Exceeds ${bizChecking.shortName} available balance (${formatCurrency(bizChecking.available)}).`);
          return;
        }
        setPendingPayload({
          fromId: bizChecking.id,
          toId: creditAcc.id,
          amount: parsedAmount,
          memo: memo.trim() || `Principal paydown from ${bizChecking.shortName}`,
          merchantLabel: `Principal Payment to ${creditAcc.shortName} ${creditAcc.mask}`,
          method: "Payment",
        });
      }
    } else if (modal.kind === "pay-liability") {
      setPendingExternalFrom(null);
      setPendingExternalTo(null);
      const resolvedFromId = modal.fromId ?? transferableDeposits[0]?.id;
      const src = resolvedFromId ? accounts.find((a) => a.id === resolvedFromId) : undefined;
      const target = accounts.find((a) => a.id === modal.targetId);
      if (!src) {
        setError("Open or fund a deposit account first to submit a payment.");
        return;
      }
      {
        const frozen = frozenSourceError(src);
        if (frozen) {
          setError(frozen);
          return;
        }
      }
      if (parsedAmount > src.available) {
        setError(`Exceeds available funds in ${src.shortName} (${formatCurrency(src.available)}).`);
        return;
      }
      if (target && parsedAmount > target.balance) {
        setError(`Exceeds current remaining balance (${formatCurrency(target.balance)}).`);
        return;
      }
      setPendingPayload({
        fromId: src.id,
        toId: modal.targetId,
        amount: parsedAmount,
        memo: memo.trim() || `Scheduled online payment from ${src.shortName} (${src.mask})`,
        merchantLabel: `Payment to ${target?.name} ${target?.mask}`,
        method: "Payment",
      });
    }

    setTransferPin("");
    setPinLoading(false);
    setStage("confirm");
  };

  const accountLabel = (id: AccountId | "external"): string => {
    if (id === "external") {
      if (pendingExternalFrom) {
        return `${pendingExternalFrom.bank} (${pendingExternalFrom.accountType} •••• ${pendingExternalFrom.last4})`;
      }
      if (pendingExternalTo) {
        return `${pendingExternalTo.bank} (${pendingExternalTo.accountType} •••• ${pendingExternalTo.last4})`;
      }
      return recipient.trim() || "External recipient";
    }
    const acc = accounts.find((a) => a.id === id);
    return acc ? `${acc.shortName} (${acc.mask})` : id;
  };

  const confirmVerb =
    modal.kind === "transfer"
      ? "Confirm Transfer"
      : modal.kind === "zelle"
        ? "Confirm & Send"
        : modal.kind === "deposit"
          ? "Confirm Deposit"
          : modal.kind === "wire"
            ? "Confirm & Send Wire"
            : modal.kind === "credit-draw"
              ? modal.mode === "draw"
                ? "Confirm Draw"
                : "Confirm Repayment"
              : "Confirm Payment";

  const processingNote =
    modal.kind === "zelle"
      ? "Delivered in minutes to the recipient's bank."
      : modal.kind === "wire"
        ? "Same business day if confirmed before the 2:00 PM PT cutoff."
        : modal.kind === "deposit"
          ? "Availability follows the bank's funds availability policy."
          : "Posts immediately to your account ledger.";

  const runTransaction = (payload: TransferPayload) => {
    setError("");
    setStage("processing");
    window.setTimeout(() => {
      onExecute(payload);
      setDoneRef(`BOC-${Math.floor(100000 + Math.random() * 900000)}`);
      setStage("done");
    }, 1950);
  };

  const continueFromReview = () => {
    if (!pendingPayload) return;
    if (pendingPayload.fromId === "external") {
      runTransaction(pendingPayload);
      return;
    }
    setError("");
    setTransferPin("");
    if (hasTransferPinForActiveCustomer()) {
      setStage("pin");
      return;
    }
    setSetupPin("");
    setConfirmSetupPin("");
    setSetupPinField("new");
    setStage("pin-setup");
  };

  const confirmExecuteWithPin = () => {
    if (!pendingPayload) return;
    if (!/^\d{4}$/.test(transferPin.trim())) {
      setError("Enter your 4 digit transfer PIN to continue.");
      return;
    }

    setError("");
    setPinLoading(true);
    window.setTimeout(() => {
      if (!verifyTransferPinForActiveCustomer(transferPin)) {
        setPinLoading(false);
        setError("Transfer PIN is incorrect.");
        return;
      }
      setPinLoading(false);
      runTransaction(pendingPayload);
    }, 700);
  };

  const pinDigitCount = transferPin.length;
  const appendPinDigit = (digit: string) => {
    setError("");
    setTransferPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`));
  };
  const removePinDigit = () => {
    setError("");
    setTransferPin((prev) => prev.slice(0, -1));
  };
  const clearPin = () => {
    setError("");
    setTransferPin("");
  };

  const setupPinDigitCount = setupPin.length;
  const confirmSetupPinDigitCount = confirmSetupPin.length;
  const appendSetupPinDigit = (digit: string) => {
    setError("");
    if (setupPinField === "new") {
      setSetupPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`));
      return;
    }
    setConfirmSetupPin((prev) => (prev.length >= 4 ? prev : `${prev}${digit}`));
  };
  const removeSetupPinDigit = () => {
    setError("");
    if (setupPinField === "new") {
      setSetupPin((prev) => prev.slice(0, -1));
      return;
    }
    setConfirmSetupPin((prev) => prev.slice(0, -1));
  };
  const clearSetupPin = () => {
    setError("");
    if (setupPinField === "new") {
      setSetupPin("");
      return;
    }
    setConfirmSetupPin("");
  };
  const confirmInitialPinAndExecute = () => {
    if (!pendingPayload) return;
    if (!/^\d{4}$/.test(setupPin.trim())) {
      setError("Set a 4 digit transfer PIN.");
      return;
    }
    if (!/^\d{4}$/.test(confirmSetupPin.trim())) {
      setError("Confirm your 4 digit transfer PIN.");
      return;
    }
    if (setupPin !== confirmSetupPin) {
      setError("PIN and confirmation do not match.");
      return;
    }

    setError("");
    setPinLoading(true);
    window.setTimeout(() => {
      const result = setInitialTransferPinForActiveCustomer(setupPin);
      if (!result.ok) {
        setPinLoading(false);
        setError(result.error || "Unable to save transfer PIN.");
        return;
      }
      setPinLoading(false);
      runTransaction(pendingPayload);
    }, 700);
  };

  const targetAccount =
    modal.kind === "pay-liability" ? accounts.find((a) => a.id === modal.targetId) : null;
  const paySourceAccount =
    modal.kind === "pay-liability" ? accounts.find((a) => a.id === modal.fromId) : null;

  const title =
    modal.kind === "transfer"
      ? "Transfer Between Accounts"
      : modal.kind === "zelle"
        ? "Send Money with Zelle®"
        : modal.kind === "deposit"
          ? "Mobile Check Deposit"
          : modal.kind === "wire"
            ? "Initiate Domestic Wire / ACH"
            : modal.kind === "credit-draw"
              ? modal.mode === "draw"
                ? "Request Credit Line Draw"
                : "Make Principal Repayment"
              : `Make Payment — ${targetAccount?.shortName ?? "Account"}`;

  return (
    <div
      className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-[#001b2c]/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="anim-modal w-full max-w-lg rounded-2xl border-t-4 border-[#007db6] bg-white p-6 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#007db6]">
              Banking Action
            </p>
            <h2 className="mt-1 font-display text-xl font-black text-[#011a29]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-sm p-1 text-[#5b6770] hover:bg-[#eef2f4] hover:text-[#011a29]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {restriction.restricted && modal.kind !== "deposit" && stage !== "processing" && stage !== "done" && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#e8d3a8] bg-[#fdf6e8] p-3.5"
          >
            <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#8a5a13]">
              <InfoIcon className="h-3.5 w-3.5" />
              Transfers paused by Banc of California
            </p>
            <p className="mt-1.5 text-[12px] font-semibold leading-relaxed text-[#5f4410]">
              {transferRestrictionMessage(restriction)}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#7a5a1c]">
              You can still view balances and receive deposits. Call 877-770-BANC (2262) if you believe this is a
              mistake.
            </p>
          </div>
        )}

        {stage === "processing" && pendingPayload ? (
          <TransactionProcessingState
            kind={
              modal.kind === "deposit"
                ? "deposit"
                : modal.kind === "zelle"
                  ? "zelle"
                  : modal.kind === "wire"
                    ? "wire"
                    : modal.kind === "pay-liability"
                      ? "payment"
                      : "transfer"
            }
            title={
              modal.kind === "deposit"
                ? "Scanning & depositing check…"
                : modal.kind === "zelle"
                  ? "Sending instant Zelle® payment…"
                  : modal.kind === "wire"
                    ? "Transmitting domestic wire…"
                    : modal.kind === "pay-liability"
                      ? "Processing payment…"
                      : modal.kind === "credit-draw"
                        ? modal.mode === "draw"
                          ? "Funding credit line draw…"
                          : "Applying principal repayment…"
                        : "Transferring funds…"
            }
            subtitle={`${accountLabel(pendingPayload.fromId)} → ${accountLabel(pendingPayload.toId)}`}
            fromLabel={accountLabel(pendingPayload.fromId)}
            toLabel={accountLabel(pendingPayload.toId)}
            checkNumber={checkNum || "1001"}
            amountLabel={formatCurrency(pendingPayload.amount)}
          />
        ) : stage === "done" && doneRef ? (
          <div className="anim-stage mt-6 text-center">
            <AnimatedSuccessCheck />
            <h3 className="mt-4 font-display text-lg font-extrabold text-[#011a29]">
              Transaction Completed
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5b6770]">
              Your balances and transaction ledger have been updated immediately for{" "}
              <strong className="text-[#011a29]">{formatCurrency(parsedAmount)}</strong>.
            </p>
            <div className="mt-4 inline-block rounded-sm border border-[#d6dfe5] bg-[#f4f7f9] px-4 py-2 font-mono text-xs font-bold text-[#011a29]">
              Confirmation: {doneRef}
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full bg-[#007db6] py-3 text-xs font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                Return to Account Dashboard
              </button>
            </div>
          </div>
        ) : stage === "confirm" && pendingPayload ? (
          <div className="anim-stage mt-6">
            <div className="rounded-xl bg-[#001b2c] p-5 text-center text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7ed3f2]">
                {pendingPayload.method}
              </p>
              <p className="mt-1.5 font-display text-3xl font-black tabular-nums">
                {formatCurrency(pendingPayload.amount)}
              </p>
              <p className="mt-1 text-[11px] text-white/60">Review the details before confirming</p>
            </div>

            <dl className="mt-4 divide-y divide-[#eef1f4] rounded-xl border border-[#e8eef3] px-4 text-[12.5px]">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8894]">From</dt>
                <dd className="text-right font-bold text-[#011a29]">{accountLabel(pendingPayload.fromId)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8894]">To</dt>
                <dd className="text-right font-bold text-[#011a29]">{accountLabel(pendingPayload.toId)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8894]">Description</dt>
                <dd className="max-w-[60%] text-right font-semibold text-[#011a29]">{pendingPayload.merchantLabel}</dd>
              </div>
              {pendingPayload.memo && (
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-[#7a8894]">Memo</dt>
                  <dd className="max-w-[60%] text-right font-semibold text-[#011a29]">{pendingPayload.memo}</dd>
                </div>
              )}
              {modal.kind === "wire" && (
                <>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[#7a8894]">Receiving Bank</dt>
                    <dd className="max-w-[60%] text-right font-semibold text-[#011a29]">{bankName}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[#7a8894]">ABA Routing</dt>
                    <dd className="font-mono font-semibold text-[#011a29]">{routing}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[#7a8894]">Beneficiary Acct</dt>
                    <dd className="font-mono font-semibold text-[#011a29]">••••{accountNumber.slice(-4)}</dd>
                  </div>
                </>
              )}
              {modal.kind === "transfer" && (pendingExternalFrom || pendingExternalTo) && (
                <>
                  {pendingExternalFrom && (
                    <>
                      <div className="flex justify-between gap-4 py-3">
                        <dt className="text-[#7a8894]">External Source Holder</dt>
                        <dd className="max-w-[60%] text-right font-semibold text-[#011a29]">
                          {pendingExternalFrom.accountHolder}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 py-3">
                        <dt className="text-[#7a8894]">External Source Routing</dt>
                        <dd className="font-mono font-semibold text-[#011a29]">
                          {pendingExternalFrom.routingNumber}
                        </dd>
                      </div>
                    </>
                  )}
                  {pendingExternalTo && (
                    <>
                      <div className="flex justify-between gap-4 py-3">
                        <dt className="text-[#7a8894]">External Destination Holder</dt>
                        <dd className="max-w-[60%] text-right font-semibold text-[#011a29]">
                          {pendingExternalTo.accountHolder}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 py-3">
                        <dt className="text-[#7a8894]">External Destination Routing</dt>
                        <dd className="font-mono font-semibold text-[#011a29]">
                          {pendingExternalTo.routingNumber}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 py-3">
                        <dt className="text-[#7a8894]">External Account Type</dt>
                        <dd className="font-semibold text-[#011a29]">
                          {pendingExternalTo.accountType}
                        </dd>
                      </div>
                    </>
                  )}
                </>
              )}
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8894]">When</dt>
                <dd className="text-right font-semibold text-[#011a29]">{processingNote}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8894]">Fee</dt>
                <dd className="font-bold text-[#1e7b45]">$0.00</dd>
              </div>
            </dl>

            <p className="mt-3 text-center text-[11px] leading-relaxed text-[#7a8894]">
              Nothing is final until you confirm.
            </p>

            <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2.5">
              <button
                type="button"
                onClick={() => setStage("form")}
                className="rounded-full border border-[#cdd7de] py-3 text-xs font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                ← Back to edit
              </button>
              <button
                type="button"
                onClick={continueFromReview}
                className="press rounded-full bg-[#007db6] py-3 text-xs font-bold text-white shadow-[0_8px_20px_-8px_rgba(0,125,182,0.7)] hover:bg-[#00608c]"
              >
                {pendingPayload.fromId === "external"
                  ? `${confirmVerb} · ${formatCurrency(pendingPayload.amount)}`
                  : `Continue to PIN · ${formatCurrency(pendingPayload.amount)}`}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-2.5 w-full py-1 text-[11.5px] font-bold text-[#7a8894] transition-colors hover:text-[#b3261e]"
            >
              Cancel transaction
            </button>
          </div>
        ) : stage === "pin" && pendingPayload ? (
          <div className="anim-stage mt-6">
            <div className="rounded-xl border border-[#d6e0e7] bg-[#f7fafc] p-4 text-center">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                Transfer Security
              </p>
              <h3 className="mt-1 font-display text-lg font-black text-[#011a29]">Enter Transfer PIN</h3>
              <p className="mt-1 text-[11px] text-[#5b6770]">
                Step 2 of 2: authorize {formatCurrency(pendingPayload.amount)}
              </p>

              <div className="mt-4 flex justify-center gap-2">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <span
                    key={`pin-slot-${idx}`}
                    className={`inline-flex h-10 w-9 items-center justify-center rounded-md border text-lg font-bold ${
                      idx < pinDigitCount
                        ? "border-[#007db6] bg-white text-[#011a29]"
                        : "border-[#c9d4dc] bg-white text-[#9aa7b0]"
                    }`}
                  >
                    {idx < pinDigitCount ? "*" : "-"}
                  </span>
                ))}
              </div>

              <p className="mt-2 text-[10.5px] text-[#5b6770]">
                Enter your saved 4 digit transfer PIN.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendPinDigit(digit)}
                  className="rounded-lg border border-[#d3dce2] bg-white py-3 font-mono text-base font-extrabold text-[#011a29] transition-colors hover:border-[#007db6] hover:bg-[#eef7fb]"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={clearPin}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#5b6770] transition-colors hover:border-[#b3261e] hover:text-[#b3261e]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => appendPinDigit("0")}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 font-mono text-base font-extrabold text-[#011a29] transition-colors hover:border-[#007db6] hover:bg-[#eef7fb]"
              >
                0
              </button>
              <button
                type="button"
                onClick={removePinDigit}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#5b6770] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Delete
              </button>
            </div>

            {error && (
              <p className="mt-3 rounded-sm bg-[#fdecec] px-3 py-2 text-xs font-bold text-[#b3261e]">
                {error}
              </p>
            )}

            <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2.5">
              <button
                type="button"
                onClick={() => setStage("confirm")}
                disabled={pinLoading}
                className="rounded-full border border-[#cdd7de] py-3 text-xs font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6] disabled:cursor-not-allowed disabled:opacity-60"
              >
                ← Back to review
              </button>
              <button
                type="button"
                onClick={confirmExecuteWithPin}
                disabled={pinLoading}
                className="press rounded-full bg-[#007db6] py-3 text-xs font-bold text-white shadow-[0_8px_20px_-8px_rgba(0,125,182,0.7)] hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {pinLoading
                  ? "Verifying PIN..."
                  : `${confirmVerb} · ${formatCurrency(pendingPayload.amount)}`}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={pinLoading}
              className="mt-2.5 w-full py-1 text-[11.5px] font-bold text-[#7a8894] transition-colors hover:text-[#b3261e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel transaction
            </button>
          </div>
        ) : stage === "pin-setup" && pendingPayload ? (
          <div className="anim-stage mt-6">
            <div className="rounded-xl border border-[#d6e0e7] bg-[#f7fafc] p-4 text-center">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#007db6]">
                Transfer Security Setup
              </p>
              <h3 className="mt-1 font-display text-lg font-black text-[#011a29]">Create Your Transfer PIN</h3>
              <p className="mt-1 text-[11px] text-[#5b6770]">
                First transfer only: create a 4 digit PIN for future approvals.
              </p>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSetupPinField("new")}
                  className={`rounded-lg border p-3 text-left ${
                    setupPinField === "new"
                      ? "border-[#007db6] bg-white"
                      : "border-[#c9d4dc] bg-white"
                  }`}
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#5b6770]">Set PIN</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#011a29]">{"*".repeat(setupPinDigitCount).padEnd(4, "-")}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSetupPinField("confirm")}
                  className={`rounded-lg border p-3 text-left ${
                    setupPinField === "confirm"
                      ? "border-[#007db6] bg-white"
                      : "border-[#c9d4dc] bg-white"
                  }`}
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#5b6770]">Confirm PIN</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#011a29]">{"*".repeat(confirmSetupPinDigitCount).padEnd(4, "-")}</p>
                </button>
              </div>

              <p className="mt-2 text-[10.5px] text-[#5b6770]">
                Active field: {setupPinField === "new" ? "Set PIN" : "Confirm PIN"}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendSetupPinDigit(digit)}
                  className="rounded-lg border border-[#d3dce2] bg-white py-3 font-mono text-base font-extrabold text-[#011a29] transition-colors hover:border-[#007db6] hover:bg-[#eef7fb]"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={clearSetupPin}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#5b6770] transition-colors hover:border-[#b3261e] hover:text-[#b3261e]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => appendSetupPinDigit("0")}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 font-mono text-base font-extrabold text-[#011a29] transition-colors hover:border-[#007db6] hover:bg-[#eef7fb]"
              >
                0
              </button>
              <button
                type="button"
                onClick={removeSetupPinDigit}
                className="rounded-lg border border-[#d3dce2] bg-white py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#5b6770] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Delete
              </button>
            </div>

            {error && (
              <p className="mt-3 rounded-sm bg-[#fdecec] px-3 py-2 text-xs font-bold text-[#b3261e]">
                {error}
              </p>
            )}

            <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2.5">
              <button
                type="button"
                onClick={() => setStage("confirm")}
                disabled={pinLoading}
                className="rounded-full border border-[#cdd7de] py-3 text-xs font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6] disabled:cursor-not-allowed disabled:opacity-60"
              >
                ← Back to review
              </button>
              <button
                type="button"
                onClick={confirmInitialPinAndExecute}
                disabled={pinLoading}
                className="press rounded-full bg-[#007db6] py-3 text-xs font-bold text-white shadow-[0_8px_20px_-8px_rgba(0,125,182,0.7)] hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {pinLoading
                  ? "Saving PIN..."
                  : `${confirmVerb} · ${formatCurrency(pendingPayload.amount)}`}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={pinLoading}
              className="mt-2.5 w-full py-1 text-[11.5px] font-bold text-[#7a8894] transition-colors hover:text-[#b3261e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel transaction
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="flex gap-2.5 border-l-4 border-[#fcb900] bg-[#fffbef] p-3 text-[11px] text-[#5a4d20]">
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#a58400]" />
              <span>
                Account details update in real time before confirmation.
              </span>
            </div>

            {modal.kind === "transfer" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    From Account
                  </label>
                  <select
                    value={transferFromChoice}
                    onChange={(e) => setTransferFromChoice(e.target.value as TransferEndpointChoice)}
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] bg-white px-3 text-xs font-semibold text-[#011a29] outline-none focus:border-[#007db6]"
                  >
                    <optgroup label="Banc of California Accounts">
                      {transferableDeposits.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.shortName} ({a.mask}) — {formatCurrency(a.available)}
                        </option>
                      ))}
                    </optgroup>
                    {linkedExternalAccounts.length > 0 && (
                      <optgroup label="Linked External Accounts">
                        {linkedExternalAccounts.map((account) => (
                          <option key={`from-${account.id}`} value={`ext:${account.id}`}>
                            {account.nickname
                              ? `${account.nickname} · ${account.bank}`
                              : account.bank}{" "}
                            ({account.accountType} •••• {account.last4})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    To Account
                  </label>
                  <select
                    value={transferToChoice}
                    onChange={(e) => setTransferToChoice(e.target.value as TransferEndpointChoice)}
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] bg-white px-3 text-xs font-semibold text-[#011a29] outline-none focus:border-[#007db6]"
                  >
                    <optgroup label="Banc of California Accounts">
                      {transferableDeposits.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.shortName} ({a.mask})
                        </option>
                      ))}
                    </optgroup>
                    {linkedExternalAccounts.length > 0 && (
                      <optgroup label="Linked External Accounts">
                        {linkedExternalAccounts.map((account) => (
                          <option key={`to-${account.id}`} value={`ext:${account.id}`}>
                            {account.nickname
                              ? `${account.nickname} · ${account.bank}`
                              : account.bank}{" "}
                            ({account.accountType} •••• {account.last4})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>
            )}

            {modal.kind === "pay-liability" && targetAccount && paySourceAccount && (
              <div className="rounded-sm bg-[#f4f7f9] p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#5b6770]">Pay From</span>
                  <span className="font-bold text-[#011a29]">
                    {paySourceAccount.shortName} ({paySourceAccount.mask}) ·{" "}
                    {formatCurrency(paySourceAccount.available)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5b6770]">Apply To</span>
                  <span className="font-bold text-[#011a29]">
                    {targetAccount.name} ({targetAccount.mask})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5b6770]">Current Balance</span>
                  <span className="font-mono font-extrabold text-[#007db6]">
                    {formatCurrency(targetAccount.balance)}
                  </span>
                </div>
              </div>
            )}

            {(modal.kind === "zelle" || modal.kind === "wire") && (
              <div>
                <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                  {modal.kind === "zelle" ? "Recipient Name, Email, or Mobile" : "Beneficiary Name"}
                </label>
                <input
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                />
              </div>
            )}

            {modal.kind === "wire" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    Receiving Bank Name
                  </label>
                  <input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Example: JPMorgan Chase Bank"
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    Receiving Bank ABA Routing
                  </label>
                  <input
                    value={routing}
                    onChange={(e) => setRouting(e.target.value.replace(/\D/g, "").slice(0, 9))}
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 font-mono text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    Beneficiary Account Number
                  </label>
                  <input
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 17))}
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 font-mono text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    Confirm Account Number
                  </label>
                  <input
                    value={confirmAccountNumber}
                    onChange={(e) =>
                      setConfirmAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 17))
                    }
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 font-mono text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                  />
                </div>
              </div>
            )}

            {modal.kind === "deposit" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                    Check Number
                  </label>
                  <input
                    value={checkNum}
                    onChange={(e) => setCheckNum(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 font-mono text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                  />
                </div>
                <div className="flex items-end">
                  <div className="flex h-11 w-full items-center justify-center rounded-sm border border-dashed border-[#007db6] bg-[#eef7fb] text-[11px] font-bold text-[#007db6]">
                    Front & Back Endorsed
                  </div>
                </div>
              </div>
            )}

            {modal.kind === "credit-draw" && (() => {
              const creditAcc = accounts.find((a) => a.id === "business-credit");
              const bizDeposit =
                accounts.find((a) => a.id === "business-checking") ??
                accounts.find((a) => a.group === "business" && a.kind === "deposit") ??
                accounts.find((a) => a.kind === "deposit" && a.id !== "cd");
              const creditLabel = creditAcc ? `${creditAcc.name} ${creditAcc.mask}` : "Commercial Line of Credit";
              const depositLabel = bizDeposit ? `${bizDeposit.name} ${bizDeposit.mask}` : "Operating Deposit Account";
              return (
                <div className="rounded-sm bg-[#f4f7f9] p-3.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#5b6770]">
                      {modal.mode === "draw" ? "Funding Source" : "Pay From"}
                    </span>
                    <span className="font-bold text-[#011a29]">
                      {modal.mode === "draw" ? creditLabel : depositLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 flex justify-between">
                    <span className="text-[#5b6770]">
                      {modal.mode === "draw" ? "Deposit Into" : "Apply To"}
                    </span>
                    <span className="font-bold text-[#011a29]">
                      {modal.mode === "draw" ? depositLabel : creditLabel}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                  Amount (USD)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-[#5b6770]">
                    $
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="h-11 w-full rounded-sm border border-[#c9d4dc] pl-7 pr-3 font-mono text-sm font-bold text-[#011a29] outline-none focus:border-[#007db6]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                  Memo / Reference
                </label>
                <input
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="Optional note"
                  className="h-11 w-full rounded-sm border border-[#c9d4dc] px-3 text-sm text-[#011a29] outline-none focus:border-[#007db6]"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-sm bg-[#fdecec] px-3 py-2 text-xs font-bold text-[#b3261e]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#cdd7de] px-5 py-2.5 text-xs font-bold text-[#51606c] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={restriction.restricted && modal.kind !== "deposit"}
                className="rounded-full bg-[#007db6] px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#00608c] disabled:cursor-not-allowed disabled:bg-[#c3ced7]"
              >
                {restriction.restricted && modal.kind !== "deposit" ? "Transfers paused" : "Review & Continue"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
