import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  formatCurrency,
  STATEMENTS_LIST,
  type AccountRecord,
  type CashFlowMonth,
  type TransactionItem,
} from "../../data/dashboardData";
import { formatLedgerDateLabel } from "../../lib/activeCustomer";
import {
  CheckCircleIcon,
  CloseIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  SearchIcon,
  ShieldIcon,
} from "../icons";
import { CheckBookIcon, DownloadIcon, FileTextIcon } from "./DashboardIcons";

/* ============================================================================
   1. ACCOUNT DETAIL HEADER — Banno-style light card used by every account view
   ============================================================================ */
/** Tweens a numeric value over ~650ms whenever it changes (e.g. after a transfer). */
function useAnimatedNumber(value: number, duration = 650): number {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    if (from === to) {
      setDisplay(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (to - from) * eased);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return display;
}

export function AccountHeaderBanner({
  account,
  accentLabel,
  rightStats,
  actions,
}: {
  account: AccountRecord;
  accentLabel: string;
  rightStats?: { label: string; value: string; sub?: string }[];
  actions: ReactNode;
}) {
  const [revealNumber, setRevealNumber] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyText = (field: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const isCredit = account.kind === "credit";
  const isLoan = account.kind === "loan";
  const isCard = account.id === "business-card" || account.name.toLowerCase().includes("card");
  const isCd = account.id === "cd" || account.name.toLowerCase().includes("cd");

  const primaryLabel = isLoan
    ? "Remaining principal"
    : isCard
      ? "Current balance"
      : isCredit
        ? "Available credit"
        : isCd
          ? "Current value"
          : "Available balance";

  const primaryValue = isLoan || isCard ? account.balance : account.available;

  const secondaryLabel = isLoan
    ? "Principal paid"
    : isCard
      ? "Available credit"
      : isCredit
        ? "Drawn principal"
        : isCd
          ? "Opening deposit"
          : "Current balance";

  const secondaryValue = isLoan
    ? account.available
    : isCard
      ? account.available
      : isCd
        ? account.originalPrincipal ?? account.balance
        : account.balance;

    const animatedPrimary = useAnimatedNumber(primaryValue);
  const animatedSecondary = useAnimatedNumber(secondaryValue);

  return (
    <div className="boc-pop overflow-hidden rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#007db6] to-[#30bced]" aria-hidden />
      <div className="p-6 sm:p-7">
        {/* Back to User Dashboard breadcrumb */}
        <div className="mb-3 flex items-center justify-between">
          <a
            href="#/dashboard"
            className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#007db6] transition-colors hover:text-[#005a8c] hover:underline"
          >
            <span>← Back to User Dashboard</span>
          </a>
        </div>

        {/* Identity row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#007db6]">
                {accentLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e9f7ef] px-2.5 py-0.5 text-[10.5px] font-bold text-[#1e7b45]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2fae66]" />
                {account.status}
              </span>
              {account.entityName && (
                <span className="rounded-full bg-[#f0f3f6] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#51606c]">
                  {account.entityName}
                </span>
              )}
            </div>
            <h1 className="mt-2 font-display text-[1.55rem] font-bold leading-tight text-[#12242f] sm:text-[1.8rem]">
              {account.name}
            </h1>
            <p className="mt-1 text-[13px] text-[#5b6770]">{account.subtitle}</p>
          </div>

          {/* Account & routing chips */}
          <div className="flex flex-col gap-2 sm:items-end">
            <div className="flex items-center gap-2 rounded-lg bg-[#f4f6f8] px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Acct</span>
              <span className="font-mono text-[12.5px] font-semibold text-[#12242f]">
                {revealNumber ? account.fullAccountNumber : account.mask}
              </span>
              <button
                type="button"
                onClick={() => setRevealNumber(!revealNumber)}
                aria-label={revealNumber ? "Hide account number" : "Show account number"}
                className="text-[#5b6770] transition-colors hover:text-[#007db6]"
              >
                {revealNumber ? <EyeOffIcon className="h-3.5 w-3.5" /> : <EyeIcon className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => copyText("acct", account.fullAccountNumber)}
                aria-label="Copy account number"
                className="text-[#5b6770] transition-colors hover:text-[#007db6]"
              >
                {copiedField === "acct" ? (
                  <CheckCircleIcon className="h-3.5 w-3.5 text-[#1e7b45]" />
                ) : (
                  <CopyIcon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-[#f4f6f8] px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7a8894]">Routing</span>
              <span className="font-mono text-[12.5px] font-semibold text-[#12242f]">{account.routingNumber}</span>
              <button
                type="button"
                onClick={() => copyText("aba", account.routingNumber)}
                aria-label="Copy routing number"
                className="text-[#5b6770] transition-colors hover:text-[#007db6]"
              >
                {copiedField === "aba" ? (
                  <CheckCircleIcon className="h-3.5 w-3.5 text-[#1e7b45]" />
                ) : (
                  <CopyIcon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Balances + stats */}
        <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-5 border-t border-[#eef1f4] pt-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7a8894]">{primaryLabel}</p>
            <p className="mt-1 font-display text-[2.3rem] font-extrabold leading-none tabular-nums tracking-tight text-[#12242f] sm:text-[2.7rem]">
              {formatCurrency(animatedPrimary)}
            </p>
          </div>
          <div className="border-l border-[#e2e7ec] pl-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7a8894]">{secondaryLabel}</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#3c4c58]">
              {formatCurrency(animatedSecondary)}
            </p>
          </div>
          {rightStats?.map((st) => (
            <div key={st.label} className="border-l border-[#e2e7ec] pl-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7a8894]">{st.label}</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#12242f]">{st.value}</p>
              {st.sub && <p className="text-[11px] font-medium text-[#007db6]">{st.sub}</p>}
            </div>
          ))}
        </div>

        {/* Action pills */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#eef1f4] pt-5">{actions}</div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. 6-MONTH CASH FLOW BAR CHART
   ============================================================================ */
export function CashFlowChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle: string;
  data: CashFlowMonth[];
}) {
  const [hovered, setHovered] = useState<number>(Math.max(0, data.length - 1));
  const hasActivity = data.some((d) => d.inflow > 0 || d.outflow > 0);

  if (data.length === 0 || !hasActivity) {
    return (
      <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
        <h2 className="font-display text-[17px] font-bold text-[#12242f]">{title}</h2>
        <p className="mt-0.5 text-xs text-[#5b6770]">{subtitle}</p>
        <p className="mt-6 text-sm text-[#5b6770]">
          Monthly cash flow appears automatically once deposits or payments post to this account.
        </p>
      </div>
    );
  }

  const maxVal = Math.max(...data.flatMap((d) => [d.inflow, d.outflow]), 1);
  const active = data[hovered] ?? data[data.length - 1];
  const net = active.inflow - active.outflow;

  return (
    <div className="rounded-xl border border-[#e2e7ec] bg-white p-6 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-[17px] font-bold text-[#12242f]">{title}</h2>
          <p className="mt-0.5 text-xs text-[#5b6770]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-semibold text-[#5b6770]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#007db6]" /> Money in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#9fb4c2]" /> Money out
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 rounded-lg bg-[#f4f6f8] p-3.5 text-left">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7a8894]">{active.month} in</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-[#007db6]">{formatCurrency(active.inflow)}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7a8894]">{active.month} out</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-[#12242f]">{formatCurrency(active.outflow)}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7a8894]">Net</p>
          <p className={`mt-0.5 text-sm font-bold tabular-nums ${net >= 0 ? "text-[#1e7b45]" : "text-[#b3261e]"}`}>
            {formatCurrency(net, true)}
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-6 items-end gap-3 pt-2" style={{ height: 170 }}>
        {data.map((d, i) => {
          const inH = Math.max(12, Math.round((d.inflow / maxVal) * 126));
          const outH = Math.max(12, Math.round((d.outflow / maxVal) * 126));
          const isSelected = hovered === i;
          return (
            <button
              key={d.month}
              type="button"
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
              onClick={() => setHovered(i)}
              className={`group flex h-full flex-col items-center justify-end rounded-lg px-1 pb-1 pt-2 transition-colors ${
                isSelected ? "bg-[#eaf5fb]" : "hover:bg-[#f4f6f8]"
              }`}
            >
              <div className="flex items-end gap-1.5">
                <span
                  className={`w-3.5 rounded-t-sm transition-all duration-300 sm:w-5 ${
                    isSelected ? "bg-[#007db6]" : "bg-[#007db6]/70 group-hover:bg-[#007db6]"
                  }`}
                  style={{ height: inH }}
                />
                <span
                  className={`w-3.5 rounded-t-sm transition-all duration-300 sm:w-5 ${
                    isSelected ? "bg-[#516f82]" : "bg-[#c3d0da] group-hover:bg-[#9fb4c2]"
                  }`}
                  style={{ height: outH }}
                />
              </div>
              <span className={`mt-2.5 text-[11px] font-bold ${isSelected ? "text-[#007db6]" : "text-[#5b6770]"}`}>
                {d.month}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   3. ACTIVITY LIST — Banno-style, grouped by date, pending first
   ============================================================================ */
function txSortTime(dateStr: string): number {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return Date.parse(`${dateStr}T12:00:00Z`);
  }
  const parsed = Date.parse(dateStr);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function methodGlyph(method: TransactionItem["method"]) {
  switch (method) {
    case "Zelle®":
      return "Z";
    case "Mobile Deposit":
      return "📷";
    case "Check":
      return "#";
    case "Wire":
      return "⇄";
    case "Interest":
    case "Reward Credit":
      return "%";
    case "Credit Draw":
      return "↧";
    case "Payment":
      return "✓";
    default:
      return "•";
  }
}

export function TransactionLedger({
  title = "Activity",
  transactions,
  accountMask,
}: {
  title?: string;
  transactions: TransactionItem[];
  accountMask: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "credits" | "debits" | "pending">("all");
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [exported, setExported] = useState(false);
  const [page, setPage] = useState(0);

  const PAGE_SIZE = 20;

  const filtered = useMemo(() => {
    const matched = transactions.filter((t) => {
      if (filter === "credits" && t.amount < 0) return false;
      if (filter === "debits" && t.amount >= 0) return false;
      if (filter === "pending" && t.status !== "Pending") return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          t.merchant.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.method.toLowerCase().includes(q) ||
          t.reference.toLowerCase().includes(q) ||
          (t.memo?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
    return [...matched].sort((a, b) => {
      if (a.status === "Pending" && b.status !== "Pending") return -1;
      if (a.status !== "Pending" && b.status === "Pending") return 1;
      const diff = txSortTime(b.date) - txSortTime(a.date);
      return diff !== 0 ? diff : b.date.localeCompare(a.date);
    });
  }, [transactions, query, filter]);

  useEffect(() => {
    setPage(0);
    setSelectedTx(null);
  }, [query, filter, transactions]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageStart = safePage * PAGE_SIZE;
  const pageItems = useMemo(
    () => filtered.slice(pageStart, pageStart + PAGE_SIZE),
    [filtered, pageStart, PAGE_SIZE],
  );

  const groups = useMemo(() => {
    const pending = pageItems.filter((t) => t.status === "Pending");
    const posted = pageItems.filter((t) => t.status !== "Pending");
    const byDate = new Map<string, TransactionItem[]>();
    for (const t of posted) {
      const arr = byDate.get(t.date) ?? [];
      arr.push(t);
      byDate.set(t.date, arr);
    }
    const out: { label: string; items: TransactionItem[]; pending?: boolean }[] = [];
    if (pending.length) out.push({ label: "Pending transactions", items: pending, pending: true });
    for (const [date, items] of byDate) out.push({ label: formatLedgerDateLabel(date), items });
    return out;
  }, [pageItems]);

  const selectedTxIndex = selectedTx
    ? filtered.findIndex((t) => t.id === selectedTx.id)
    : -1;

  const canGoPrevTx = selectedTxIndex > 0;
  const canGoNextTx = selectedTxIndex >= 0 && selectedTxIndex < filtered.length - 1;

  const stepSelectedTx = (dir: -1 | 1) => {
    if (!selectedTx) return;
    const idx = filtered.findIndex((t) => t.id === selectedTx.id);
    if (idx < 0) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= filtered.length) return;
    setSelectedTx(filtered[nextIdx]);
    setPage(Math.floor(nextIdx / PAGE_SIZE));
  };

  const exportCsv = () => {
    const header = "Date,Description,Category,Method,Status,Reference,Amount\n";
    const rows = filtered
      .map(
        (t) =>
          `"${t.date}","${t.merchant.replace(/"/g, '""')}","${t.category}","${t.method}","${t.status}","${t.reference}",${t.amount.toFixed(2)}`,
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bancofcal-activity-${accountMask.replace(/\D/g, "")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 2400);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-[#e2e7ec] bg-white shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
      <div className="border-b border-[#eef1f4] p-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-[17px] font-bold text-[#12242f]">{title}</h2>
            <p className="mt-0.5 text-xs text-[#7a8894]">Account {accountMask} · {filtered.length} transactions</p>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#cdd7de] bg-white px-4 py-2 text-[12px] font-bold text-[#12242f] transition-colors hover:border-[#007db6] hover:text-[#007db6]"
          >
            {exported ? (
              <>
                <CheckCircleIcon className="h-3.5 w-3.5 text-[#1e7b45]" /> Exported
              </>
            ) : (
              <>
                <DownloadIcon className="h-3.5 w-3.5" /> Export
              </>
            )}
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 md:max-w-sm">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a8894]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search activity"
              className="h-10 w-full rounded-full border border-[#d5dde3] bg-[#f7f9fa] pl-10 pr-4 text-[13px] text-[#12242f] outline-none transition-colors placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:bg-white focus:ring-2 focus:ring-[#007db6]/15"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "credits", label: "Money in" },
                { id: "debits", label: "Money out" },
                { id: "pending", label: "Pending" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors ${
                  filter === f.id
                    ? "bg-[#007db6] text-white"
                    : "bg-[#eef2f5] text-[#51606c] hover:bg-[#e0e8ee] hover:text-[#12242f]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="px-6 py-12 text-center text-sm text-[#5b6770]">No transactions match your search.</p>
      ) : (
        groups.map((group) => (
          <div key={group.label}>
            <div
              className={`flex items-center justify-between px-5 py-2 text-[11px] font-bold uppercase tracking-[0.1em] sm:px-6 ${
                group.pending ? "bg-[#fff8e8] text-[#8a6100]" : "bg-[#f7f9fa] text-[#7a8894]"
              }`}
            >
              <span>{group.label}</span>
              <span>{group.items.length}</span>
            </div>
            <ul className="divide-y divide-[#f0f3f6]">
              {group.items.map((tx) => (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedTx(tx)}
                    className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#f2f8fc] sm:px-6"
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
                        tx.amount >= 0 ? "bg-[#e9f7ef] text-[#1e7b45]" : "bg-[#eef2f5] text-[#51606c]"
                      }`}
                      aria-hidden
                    >
                      {methodGlyph(tx.method)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-[#12242f]">{tx.merchant}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[#7a8894]">
                        <span>{tx.category}</span>
                        <span className="text-[#c3cdd4]">·</span>
                        <span>{tx.method}</span>
                        {tx.checkNumber && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf5fb] px-2 py-0.5 text-[10px] font-bold text-[#007db6]">
                            <CheckBookIcon className="h-3 w-3" /> #{tx.checkNumber}
                          </span>
                        )}
                        {tx.cardholder && (
                          <span className="rounded-full bg-[#f0f3f6] px-2 py-0.5 text-[10px] font-bold text-[#51606c]">
                            {tx.cardholder}
                          </span>
                        )}
                        {group.pending && <span className="font-bold text-[#b27b00]">Pending</span>}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-[14px] font-bold tabular-nums ${
                        tx.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"
                      }`}
                    >
                      {formatCurrency(tx.amount, true)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}

      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between border-t border-[#eef1f4] px-5 py-3.5 text-[12px]">
          <span className="text-[#7a8894]">
            Showing {pageStart + 1}-{Math.min(pageStart + PAGE_SIZE, filtered.length)} of {filtered.length} transactions
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-full border border-[#cdd7de] px-3.5 py-1.5 text-[11px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="rounded-full bg-[#007db6] px-4 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Transaction detail drawer */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c1c26]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="boc-pop w-full max-w-md rounded-t-2xl bg-white p-6 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007db6]">Transaction details</p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#12242f]">{selectedTx.merchant}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Close details"
                className="rounded-full p-1.5 text-[#5b6770] transition-colors hover:bg-[#eef2f5] hover:text-[#12242f]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => stepSelectedTx(-1)}
                disabled={!canGoPrevTx}
                className="rounded-full border border-[#cdd7de] px-3 py-1.5 text-[11px] font-bold text-[#3c4c58] transition-colors hover:border-[#007db6] hover:text-[#007db6] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => stepSelectedTx(1)}
                disabled={!canGoNextTx}
                className="rounded-full bg-[#007db6] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>

            <div className="mt-5 rounded-xl bg-[#f4f6f8] p-4 text-center">
              <p
                className={`font-display text-3xl font-extrabold tabular-nums ${
                  selectedTx.amount >= 0 ? "text-[#1e7b45]" : "text-[#12242f]"
                }`}
              >
                {formatCurrency(selectedTx.amount, true)}
              </p>
              <p className="mt-1 text-[12px] font-semibold text-[#5b6770]">
                {selectedTx.status} · {formatLedgerDateLabel(selectedTx.date)}
              </p>
            </div>

            {selectedTx.checkNumber && (
              <div className="mt-4 rounded-xl border border-[#d5dde3] bg-[#fdfaf0] p-4">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#5b6774]">
                  <span>Check image</span>
                  <span className="font-mono text-[#12242f]">#{selectedTx.checkNumber}</span>
                </div>
                <div className="mt-2 border-b border-dashed border-[#c9d4dc] pb-2 text-xs">
                  <span className="text-[#5b6770]">Pay to: </span>
                  <span className="font-bold text-[#12242f]">{selectedTx.merchant}</span>
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#5b6770]">
                  <span>⑈122238200⑈ {accountMask}</span>
                  <span className="font-bold text-[#1e7b45]">Verified</span>
                </div>
              </div>
            )}

            <dl className="mt-5 divide-y divide-[#f0f3f6] text-[13px]">
              {[
                ["Reference", selectedTx.reference],
                ["Method", selectedTx.method],
                ["Category", selectedTx.category],
                ...(selectedTx.memo ? [["Memo", selectedTx.memo]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[#7a8894]">{k}</dt>
                  <dd className="text-right font-semibold text-[#12242f]">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#7a8894]">
                <ShieldIcon className="h-3.5 w-3.5 text-[#007db6]" /> Fraud monitored
              </span>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-full bg-[#007db6] px-6 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#00608c]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   4. STATEMENTS CARD
   ============================================================================ */
function downloadStatement(accountName: string, period: string, date: string) {
  const lines = [
    "BANC OF CALIFORNIA — ACCOUNT STATEMENT",
    "======================================================",
    `Account:        ${accountName}`,
    `Statement:      ${period}`,
    `Statement date: ${date}`,
    "Routing:        122 238 200",
    "",
    "Official electronic statement · Banc of California, N.A.",
    "Account activity and balances are shown for the selected statement period.",
    "",
    "Questions? Call 877-770-BANC (2262).",
    "Banc of California · Member FDIC · Equal Housing Lender",
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `statement-${accountName.replace(/[^a-z0-9]+/gi, "-")}-${period.replace(/[^a-z0-9]+/gi, "-")}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function StatementsCard({
  accountName,
  openedDate,
}: {
  accountName: string;
  openedDate?: string;
}) {
  const [downloaded, setDownloaded] = useState<string | null>(null);

  const statements = useMemo(() => {
    if (STATEMENTS_LIST.length > 0) return STATEMENTS_LIST;
    const now = new Date();
    const openedTs = openedDate && /^\d{4}-\d{2}-\d{2}$/.test(openedDate)
      ? Date.parse(`${openedDate}T00:00:00Z`)
      : now.getTime();
    const rows: { period: string; status: string; date: string }[] = [];
    for (let offset = 0; offset < 4; offset++) {
      const mStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const mEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset + 1, 0));
      if (mEnd.getTime() < openedTs && offset > 0) break;
      const period = mStart.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      if (offset === 0) {
        rows.push({ period, status: "Current cycle", date: "Closes month-end" });
      } else {
        rows.push({
          period,
          status: "PDF Ready",
          date: mEnd.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC",
          }),
        });
      }
    }
    return rows;
  }, [openedDate]);

  return (
    <div className="rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-[15px] font-bold text-[#12242f]">Statements & documents</h3>
          <p className="mt-0.5 text-[11px] text-[#7a8894]">{accountName}</p>
        </div>
        <FileTextIcon className="h-5 w-5 text-[#007db6]" />
      </div>
      <ul className="mt-4 divide-y divide-[#f0f3f6]">
        {statements.map((st) => (
          <li key={st.period} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#12242f]">{st.period}</p>
              <p className="text-[10.5px] text-[#7a8894]">{st.date}</p>
            </div>
            {st.status === "PDF Ready" ? (
              <button
                type="button"
                onClick={() => {
                  downloadStatement(accountName, st.period, st.date);
                  setDownloaded(st.period);
                  setTimeout(() => setDownloaded(null), 2000);
                }}
                className="shrink-0 rounded-full border border-[#cdd7de] px-3 py-1 text-[10.5px] font-bold text-[#007db6] transition-colors hover:border-[#007db6] hover:bg-[#eaf5fb]"
              >
                {downloaded === st.period ? "Downloaded" : "Download"}
              </button>
            ) : (
              <span className="shrink-0 rounded-full bg-[#eef2f5] px-2.5 py-0.5 text-[10px] font-bold text-[#51606c]">
                Current cycle
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
