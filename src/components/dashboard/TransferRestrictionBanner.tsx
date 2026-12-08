import { useEffect, useState } from "react";
import {
  getActiveTransferRestriction,
  transferRestrictionMessage,
  type TransferRestriction,
} from "../../lib/accessRestrictions";
import { InfoIcon } from "../icons";
import { AlertTriangleIcon } from "./DashboardIcons";

/**
 * Dashboard banner for an administrator's transfer hold. The customer stays signed in and
 * can read balances; only payments out are refused, so the notice has to be visible on
 * every screen rather than buried in the transfer dialog.
 */
export function TransferRestrictionBanner({
  restriction,
  onOpenMessages,
}: {
  restriction?: TransferRestriction;
  onOpenMessages?: () => void;
}) {
  const [live, setLive] = useState<TransferRestriction>(() => restriction ?? getActiveTransferRestriction());

  useEffect(() => {
    if (restriction) {
      setLive(restriction);
      return;
    }
    const refresh = () => setLive(getActiveTransferRestriction());
    refresh();
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("boc-profile-updated", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("boc-profile-updated", refresh);
    };
  }, [restriction]);

  if (!live.restricted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#e8d3a8] bg-[#fdf6e8] px-4 py-3 sm:px-6"
    >
      <div className="mx-auto flex max-w-[1560px] flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f6e3bd] text-[#8a5a13]">
          <AlertTriangleIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#8a5a13]">
            Transfers paused by Banc of California
          </p>
          <p className="mt-0.5 text-[12.5px] font-semibold leading-relaxed text-[#5f4410]">
            {transferRestrictionMessage(live)}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#7a5a1c]">
            <InfoIcon className="h-3.5 w-3.5" />
            <span>
              Balances, deposits, card purchases and incoming transfers still work.
              {live.by ? ` Hold placed by ${live.by}` : ""}
              {live.since ? ` on ${live.since}` : ""}.
            </span>
          </p>
        </div>
        {onOpenMessages && (
          <button
            type="button"
            onClick={onOpenMessages}
            className="shrink-0 self-start rounded-full border border-[#d8b877] px-3 py-1.5 text-[11px] font-bold text-[#8a5a13] transition-colors hover:bg-[#f6e3bd]"
          >
            Contact support
          </button>
        )}
      </div>
    </div>
  );
}
