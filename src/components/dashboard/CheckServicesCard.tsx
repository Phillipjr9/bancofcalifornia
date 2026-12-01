import { useMemo, useState } from "react";
import { formatCurrency, type AccountRecord, type TransactionItem } from "../../data/dashboardData";
import { formatLedgerDateLabel } from "../../lib/activeCustomer";
import { CheckCircleIcon, CloseIcon, InfoIcon } from "../icons";
import { CheckBookIcon } from "./DashboardIcons";

type CheckStatus = "Paid" | "Outstanding" | "Stop payment placed";

type IssuedCheck = {
  number: string;
  payee: string;
  amount: number;
  issued: string;
  status: CheckStatus;
};

export function CheckServicesCard({
  account,
  transactions = [],
}: {
  account?: AccountRecord;
  transactions?: TransactionItem[];
}) {
  const [stoppedNumbers, setStoppedNumbers] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<IssuedCheck | null>(null);

  const checks: IssuedCheck[] = useMemo(() => {
    return transactions
      .filter((t) => Boolean(t.checkNumber) || t.method === "Check")
      .map((t, idx) => {
        const num = t.checkNumber || String(1001 + idx);
        const stopped = stoppedNumbers.includes(num);
        const status: CheckStatus = stopped
          ? "Stop payment placed"
          : t.status === "Pending"
            ? "Outstanding"
            : "Paid";
        return {
          number: num,
          payee: t.merchant,
          amount: Math.abs(t.amount),
          issued: formatLedgerDateLabel(t.date),
          status,
        };
      });
  }, [transactions, stoppedNumbers]);

  const placeStopPayment = (number: string) => {
    setStoppedNumbers((prev) => (prev.includes(number) ? prev : [...prev, number]));
    setConfirming(null);
  };

  const micrAccount = account?.fullAccountNumber || account?.mask || "••••";
  const micrRouting = (account?.routingNumber || "122238200").replace(/\s+/g, "");

  return (
    <section className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[15px] font-bold text-[#12242f]">Checks</h2>
          <p className="mt-0.5 text-[11.5px] text-[#7a8894]">
            View check images or place a stop payment on an outstanding check.
          </p>
        </div>
        <CheckBookIcon className="h-5 w-5 text-[#007db6]" />
      </div>

      {checks.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-[#d5dde3] bg-[#f8fafc] px-4 py-4 text-[12px] text-[#7a8894]">
          No checks have cleared or been presented on {account?.shortName ?? "this account"}.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[#f0f3f6]">
          {checks.map((c) => {
            const outstanding = c.status === "Outstanding";
            return (
              <li key={c.number} className="py-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md bg-[#f4f6f8] font-mono text-[12px] font-bold text-[#12242f]">
                    #{c.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[#12242f]">{c.payee}</p>
                    <p className="text-[11px] text-[#7a8894]">
                      {c.issued} · {formatCurrency(c.amount)}
                    </p>
                  </div>
                  <span
                    className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block ${
                      c.status === "Paid"
                        ? "bg-[#e9f7ef] text-[#1e7b45]"
                        : c.status === "Outstanding"
                          ? "bg-[#fff6dc] text-[#8a6100]"
                          : "bg-[#fdecec] text-[#b3261e]"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-[68px]">
                  <button
                    type="button"
                    onClick={() => setPreviewing(c)}
                    className="rounded-full border border-[#cdd7de] bg-white px-3 py-1 text-[11px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
                  >
                    View image
                  </button>
                  {outstanding && confirming !== c.number && (
                    <button
                      type="button"
                      onClick={() => setConfirming(c.number)}
                      className="rounded-full border border-[#f0c4c2] bg-white px-3 py-1 text-[11px] font-bold text-[#b3261e] transition-colors hover:bg-[#fdecec]"
                    >
                      Stop payment
                    </button>
                  )}
                  {c.status === "Stop payment placed" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#b3261e]">
                      <CheckCircleIcon className="h-3.5 w-3.5" /> Stop payment placed
                    </span>
                  )}
                </div>

                {confirming === c.number && (
                  <div className="boc-pop ml-[68px] mt-3 rounded-lg border border-[#f0c4c2] bg-[#fef7f7] p-3.5">
                    <p className="text-[12px] font-semibold text-[#12242f]">
                      Stop payment on check #{c.number} for {formatCurrency(c.amount)}?
                    </p>
                    <p className="mt-1 text-[11px] text-[#7a8894]">
                      A stop payment may carry a fee disclosed in your account agreement.
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => placeStopPayment(c.number)}
                        className="rounded-full bg-[#b3261e] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#8d1d17]"
                      >
                        Confirm stop payment
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(null)}
                        className="rounded-full border border-[#cdd7de] bg-white px-3.5 py-1.5 text-[11px] font-bold text-[#51606c]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {previewing && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[#0c1c26]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setPreviewing(null)}
        >
          <div
            className="boc-pop w-full max-w-md rounded-t-2xl bg-white p-6 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007db6]">
                  Check image
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#12242f]">
                  Check #{previewing.number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewing(null)}
                aria-label="Close check image"
                className="rounded-full p-1.5 text-[#5b6770] hover:bg-[#eef2f5] hover:text-[#12242f]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 rounded-xl border border-[#d5dde3] bg-[#fdfaf0] p-5">
              <div className="flex items-start justify-between text-[11px] text-[#5b6770]">
                <span>Banc of California</span>
                <span className="font-mono">No. {previewing.number}</span>
              </div>
              <div className="mt-4 flex items-end justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#7a8894]">
                    Pay to the order of
                  </p>
                  <p className="mt-0.5 truncate border-b border-[#9aa8b0] pb-1 font-semibold text-[#12242f]">
                    {previewing.payee}
                  </p>
                </div>
                <p className="font-mono text-lg font-bold text-[#12242f]">
                  {formatCurrency(previewing.amount)}
                </p>
              </div>
              <p className="mt-5 font-mono text-[10px] text-[#7a8894]">
                ⑆{micrRouting}⑆ {micrAccount} ⑈{previewing.number}⑈
              </p>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[#7a8894]">
              <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Check image copy for review.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
