import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatCurrency,
  type AccountRecord,
  type TransactionItem,
} from "../../../data/dashboardData";
import { parseLedgerTimestamp, resolveActiveCustomer } from "../../../lib/activeCustomer";
import type { AccountId } from "../../../lib/router";
import type { ActionModalKind } from "../TransferModal";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ChevronDown,
  CloseIcon,
  CopyIcon,
  SearchIcon,
} from "../../icons";
import { BancCard } from "../BancCard";

export type CorpTab = "overview" | "budgets" | "virtual" | "transactions";
export type CorpScreen = "main" | "create" | "detail";

type VirtualCardItem = {
  id: string;
  last4: string;
  fullNumber: string;
  holder: string;
  limit: number;
  spent: number;
  expiry: string;
  cvc: string;
  zip: string;
  type: "Standard Card" | "Auto-Refill Card" | "Guest Access Card";
};

type CorpTxItem = {
  id: string;
  merchant: string;
  holder: string;
  amount: number;
  status: "Pending" | "Posted" | "Declined";
  dateGroup: string;
  badgeLetter?: string;
  category: string;
  cardLast4: string;
};

type BudgetRow = {
  name: string;
  owner: string;
  used: number;
  cap: number;
  active: boolean;
};

function parseDateValue(input: string): number {
  const parsed = Date.parse(input);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function extractLast4(cardholder: string | undefined, fallback: string): string {
  if (!cardholder) return fallback;
  const match = cardholder.match(/(\d{4})\)?\s*$/);
  return match?.[1] ?? fallback;
}

function extractHolder(cardholder: string | undefined, fallback: string): string {
  if (!cardholder) return fallback;
  return cardholder.replace(/\s*\(.*?\)\s*$/, "").trim() || fallback;
}

function deterministicDigits(seed: string, len: number): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const abs = Math.abs(h);
  return String(abs).padStart(len, "0").slice(-len);
}

function defaultCardExpiry(openedDate?: string): string {
  const ts = openedDate ? parseLedgerTimestamp(openedDate) : Date.now();
  const d = new Date(ts || Date.now());
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String((d.getUTCFullYear() + 4) % 100).padStart(2, "0")}`;
}

function buildVirtualCards(
  transactions: TransactionItem[],
  fallbackLast4: string,
  defaultHolder: string,
  defaultExpiry: string,
): VirtualCardItem[] {
  const grouped = new Map<string, { holder: string; last4: string; spent: number }>();
  for (const tx of transactions) {
    if (!tx.cardholder) continue;
    const holder = extractHolder(tx.cardholder, defaultHolder);
    const last4 = extractLast4(tx.cardholder, fallbackLast4);
    const key = `${holder}-${last4}`;
    const prev = grouped.get(key) ?? { holder, last4, spent: 0 };
    if (tx.amount < 0) prev.spent += Math.abs(tx.amount);
    grouped.set(key, prev);
  }

  return Array.from(grouped.values())
    .sort((a, b) => b.spent - a.spent)
    .map((row, idx) => {
      const floorLimit = Math.ceil(Math.max(1500, row.spent * 2) / 500) * 500;
      const type: VirtualCardItem["type"] =
        idx % 3 === 0 ? "Standard Card" : idx % 3 === 1 ? "Auto-Refill Card" : "Guest Access Card";
      const mid4 = deterministicDigits(`${row.holder}-${row.last4}`, 4);
      const cvc = deterministicDigits(`cvc-${row.last4}-${idx}`, 3);
      return {
        id: `vc-gen-${row.last4}-${idx}`,
        last4: row.last4,
        fullNumber: `4532 8810 ${mid4} ${row.last4}`,
        holder: row.holder,
        limit: floorLimit,
        spent: Math.round(row.spent * 100) / 100,
        expiry: defaultExpiry,
        cvc,
        zip: "—",
        type,
      };
    });
}

function buildBudgetRows(transactions: CorpTxItem[]): BudgetRow[] {
  const grouped = new Map<string, { used: number; owner: string }>();
  for (const tx of transactions) {
    if (tx.amount >= 0) continue;
    const key = tx.category || "Uncategorized";
    const prev = grouped.get(key) ?? { used: 0, owner: tx.holder || "Cardholder" };
    prev.used += Math.abs(tx.amount);
    if (tx.holder && tx.holder !== "Cardholder") prev.owner = tx.holder;
    grouped.set(key, prev);
  }

  return Array.from(grouped.entries())
    .map(([name, value]) => {
      const used = Math.round(value.used * 100) / 100;
      const cap = Math.ceil(Math.max(500, used * 1.35) / 100) * 100;
      return { name, owner: value.owner, used, cap, active: true };
    })
    .sort((a, b) => b.used - a.used)
    .slice(0, 8);
}

export function CorpCardApp({
  onGoHome,
  account,
  accounts = [],
  transactions = [],
  onOpenClassicBanking,
  onOpenModal,
  defaultTab = "transactions",
  embeddedInFrame = false,
}: {
  onGoHome: () => void;
  account?: AccountRecord;
  accounts?: AccountRecord[];
  transactions?: TransactionItem[];
  onOpenClassicBanking?: (
    screen: "home" | "account" | "deposit" | "payment" | "alerts" | "delivery",
    accountId?: AccountId,
  ) => void;
  onOpenModal?: (m: ActionModalKind) => void;
  defaultTab?: CorpTab;
  embeddedInFrame?: boolean;
}) {
  const [tab, setTab] = useState<CorpTab>(defaultTab);
  const [screen, setScreen] = useState<CorpScreen>("main");
  const [selectedTx, setSelectedTx] = useState<CorpTxItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<AccountRecord | null>(null);
  const primaryCardAccount =
    account ??
    accounts.find((a) => a.id === "business-card" || a.name.toLowerCase().includes("card"));
  const activeHolderName =
    primaryCardAccount?.entityName || resolveActiveCustomer().name || "Account Holder";
  const fallbackCardDigits =
    primaryCardAccount?.mask.replace(/\D/g, "").slice(-4) ||
    primaryCardAccount?.fullAccountNumber.replace(/\D/g, "").slice(-4) ||
    "0000";
  const baseExpiry = useMemo(
    () => defaultCardExpiry(primaryCardAccount?.openedDate),
    [primaryCardAccount?.openedDate],
  );
  const generatedVirtualCards = useMemo(
    () => buildVirtualCards(transactions, fallbackCardDigits, activeHolderName, baseExpiry),
    [transactions, fallbackCardDigits, activeHolderName, baseExpiry],
  );
  const [virtualCards, setVirtualCards] = useState<VirtualCardItem[]>(generatedVirtualCards);
  const fallbackMasterVirtual: VirtualCardItem = useMemo(
    () => ({
      id: `vc-master-${fallbackCardDigits}`,
      last4: fallbackCardDigits,
      fullNumber: `4532 8810 ${deterministicDigits(activeHolderName, 4)} ${fallbackCardDigits}`,
      holder: activeHolderName,
      limit: primaryCardAccount?.creditLimit ?? 5000,
      spent: primaryCardAccount?.balance ?? 0,
      expiry: baseExpiry,
      cvc: deterministicDigits(`cvc-${fallbackCardDigits}`, 3),
      zip: "—",
      type: "Standard Card",
    }),
    [fallbackCardDigits, activeHolderName, primaryCardAccount?.creditLimit, primaryCardAccount?.balance, baseExpiry],
  );
  const [selectedVirtual, setSelectedVirtual] = useState<VirtualCardItem>(
    generatedVirtualCards[0] ?? fallbackMasterVirtual,
  );
  const [editingVirtual, setEditingVirtual] = useState(false);
  const [editHolder, setEditHolder] = useState(activeHolderName);
  const [editLimit, setEditLimit] = useState("2500");
  const [editExpiry, setEditExpiry] = useState(baseExpiry);
  const [editZip, setEditZip] = useState("");

  const tabRefs = useRef<Record<CorpTab, HTMLButtonElement | null>>({
    overview: null,
    budgets: null,
    virtual: null,
    transactions: null,
  });

  // Scroll the active sub-tab smoothly into view (matching Screenshot B1 & B2)
  useEffect(() => {
    const el = tabRefs.current[tab];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [tab]);

  useEffect(() => {
    setVirtualCards((prev) => {
      const customCards = prev.filter((c) => c.id.startsWith("vc-custom-"));
      return [...customCards, ...generatedVirtualCards];
    });
  }, [generatedVirtualCards]);

  useEffect(() => {
    if (virtualCards.length > 0 && (!selectedVirtual || !virtualCards.some((c) => c.id === selectedVirtual.id))) {
      setSelectedVirtual(virtualCards[0]);
    } else if (virtualCards.length === 0) {
      setSelectedVirtual(fallbackMasterVirtual);
    }
  }, [virtualCards, selectedVirtual, fallbackMasterVirtual]);

  const openDetail = (card: VirtualCardItem) => {
    setSelectedVirtual(card);
    setScreen("detail");
  };

  const createVirtual = (type: VirtualCardItem["type"]) => {
    const rand4 = String(Math.floor(1000 + Math.random() * 9000));
    const mid4 = String(Math.floor(1000 + Math.random() * 9000));
    const cvc = String(Math.floor(100 + Math.random() * 900));
    const card: VirtualCardItem = {
      id: `vc-custom-${Date.now()}`,
      last4: rand4,
      fullNumber: `4532 8810 ${mid4} ${rand4}`,
      holder: activeHolderName,
      limit: 2500,
      spent: 0,
      expiry: baseExpiry,
      cvc,
      zip: "—",
      type,
    };
    setVirtualCards((prev) => [card, ...prev]);
    setSelectedVirtual(card);
    setScreen("detail");
  };

  const activeTitle = selectedAccount
    ? selectedAccount.shortName
    : primaryCardAccount?.shortName ?? "Corporate Card";
  const activeDigits = selectedAccount
    ? selectedAccount.mask.replace(/\D/g, "").slice(-4) || fallbackCardDigits
    : fallbackCardDigits;

  const focusedAccountId = selectedAccount?.id ?? primaryCardAccount?.id;
  const activeAccountTxs: CorpTxItem[] = transactions
    .filter((t) => (focusedAccountId ? t.accountId === focusedAccountId : true))
    .sort((a, b) => parseDateValue(b.date) - parseDateValue(a.date))
    .map((t) => ({
      id: t.id,
      merchant: t.merchant,
      holder: extractHolder(t.cardholder, "Cardholder"),
      amount: t.amount,
      status: t.status === "Pending" ? "Pending" : "Posted",
      dateGroup: t.status === "Pending" ? "Pending" : t.date,
      category: t.category,
      cardLast4: extractLast4(t.cardholder, activeDigits),
    }));

  const budgetRows = useMemo(() => buildBudgetRows(activeAccountTxs), [activeAccountTxs]);

  const filteredTxs = activeAccountTxs.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.merchant.toLowerCase().includes(q) ||
      t.holder.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  // Determine which bottom nav item is active so it matches Screenshots B1, B2, B4 1:1:
  // - `Home` button on the bottom bar exits the Card module and takes the user to the main User Dashboard
  // - Screenshot B2 (`Overview` / `Budgets` / `Virtual Cards` sub-tabs of `Your Account`): `Accounts` is active
  // - Screenshot B4 (`Your Virtual Card` detail screen): `Your Cards` is active
  // - Screenshot B1 (`Transactions` sub-tab of `Your Account`): `Transactions` is active
  const activeBottomNav: "accounts" | "plus" | "cards" | "transactions" =
    screen === "detail"
      ? "cards"
      : screen === "create"
        ? "plus"
        : tab === "transactions"
          ? "transactions"
          : "accounts";

  return (
    <div
      className={`flex flex-col bg-[#f3f5f8] text-[#0d1f33] ${
        embeddedInFrame ? "min-h-[760px]" : "min-h-screen"
      }`}
    >
      {/* Top App Bar (Pure White) */}
      <header className="bg-white">
        <div className="flex h-13 items-center justify-between px-4 pt-1">
          <button
            type="button"
            onClick={() => {
              if (screen !== "main") {
                setScreen("main");
              } else if (selectedAccount) {
                setSelectedAccount(null);
              } else {
                onGoHome();
              }
            }}
            aria-label="Go back"
            className="flex h-9 w-9 items-center justify-start text-[#0d1f33] transition-opacity hover:opacity-70"
          >
            <ArrowLeftIcon className="h-5 w-5" strokeWidth={1.9} />
          </button>

          <h1 className="font-display text-[15.5px] font-bold tracking-[-0.01em] text-[#0d1f33]">
            {screen === "detail"
              ? "Your Virtual Card"
              : screen === "create"
                ? ""
                : "Your Account"}
          </h1>

          {screen === "detail" ? (
            <button
              type="button"
              onClick={() => {
                setEditHolder(selectedVirtual.holder);
                setEditLimit(String(selectedVirtual.limit));
                setEditExpiry(selectedVirtual.expiry);
                setEditZip(selectedVirtual.zip);
                setEditingVirtual(true);
              }}
              className="text-[13.5px] font-bold text-[#0d1f33] hover:text-[#0088b8]"
            >
              Update
            </button>
          ) : screen === "create" ? (
            <button
              type="button"
              onClick={() => setScreen("main")}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-end text-[#0d1f33]"
            >
              <CloseIcon className="h-5 w-5" strokeWidth={1.9} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="Search transactions"
              className="flex h-9 w-9 items-center justify-end text-[#0d1f33] transition-opacity hover:opacity-70"
            >
              <SearchIcon className="h-5 w-5" strokeWidth={1.8} />
            </button>
          )}
        </div>

        {/* Search Input Bar when toggled */}
        {searchOpen && screen === "main" && (
          <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg bg-[#f3f5f8] px-3 py-2">
            <SearchIcon className="h-4 w-4 text-[#7b8794]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search merchant or cardholder..."
              className="w-full bg-transparent text-[13px] text-[#0d1f33] placeholder-[#8e9aa6] outline-none"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-[11px] font-bold text-[#7b8794]"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Corporate Card Header + 4 Sub-Tabs (`Overview | Budgets | Virtual Cards | Transactions`) */}
        {screen === "main" && (
          <>
            <div className="mt-2.5 flex items-center justify-between px-5 pb-1">
              <div className="flex items-center gap-3">
                {/* Mini Banc of California Horizontal Card Thumbnail */}
                <button
                  type="button"
                  onClick={() => openDetail(selectedVirtual)}
                  aria-label="Open virtual card"
                  className="relative flex h-[28px] w-[44px] shrink-0 items-start justify-between overflow-hidden rounded-[4px] p-1.5 shadow-xs transition-transform active:scale-95"
                  style={{
                    background:
                      "radial-gradient(circle at 38% 52%, #005c8a 0%, #003b5c 55%, #002238 100%)",
                  }}
                >
                  <img
                    src="/real/BOC-Gold-Rings.svg"
                    alt=""
                    className="h-2.5 w-2.5 object-contain"
                  />
                  <span className="flex items-center self-end">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#9ea1a5]" />
                    <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-[#d6d8db]" />
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <h2 className="font-display text-[21px] font-bold tracking-[-0.02em] text-[#0d1f33]">
                    {activeTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setAccountPickerOpen(!accountPickerOpen)}
                    title="Switch account"
                    className="inline-flex items-center gap-1 rounded-[5px] bg-[#edf1f5] px-2 py-0.5 font-sans text-[11px] font-extrabold tabular-nums text-[#0d1f33] transition-colors hover:bg-[#dfe6ed]"
                  >
                    <span>{activeDigits}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Optional Account Switcher Popover when card digits pill is tapped */}
            {accountPickerOpen && (
              <div className="mx-4 mt-2 rounded-xl border border-[#e2e7ec] bg-[#f8fafc] p-2.5 text-xs shadow-sm">
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#7b8794]">
                    Switch Account View
                  </span>
                  <button
                    type="button"
                    onClick={() => setAccountPickerOpen(false)}
                    className="text-[11px] font-bold text-[#0088b8]"
                  >
                    Done
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccount(null);
                    setAccountPickerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-bold ${
                    !selectedAccount ? "bg-[#0d1f33] text-white" : "text-[#0d1f33] hover:bg-white"
                  }`}
                >
                  <span>
                    {primaryCardAccount?.shortName ?? "Corporate Card"} (•••• {fallbackCardDigits})
                  </span>
                  <span>{formatCurrency(primaryCardAccount?.balance ?? 0)}</span>
                </button>
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setSelectedAccount(acc);
                      setAccountPickerOpen(false);
                    }}
                    className={`mt-0.5 flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-semibold ${
                      selectedAccount?.id === acc.id
                        ? "bg-[#0d1f33] text-white"
                        : "text-[#0d1f33] hover:bg-white"
                    }`}
                  >
                    <span className="truncate pr-2">
                      {acc.shortName} ({acc.mask})
                    </span>
                    <span className="tabular-nums">{formatCurrency(acc.available)}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Sub-Tabs Bar (`Overview | Budgets | Virtual Cards | Transactions`) */}
            <div
              className="no-scrollbar mt-3.5 flex items-center gap-6 overflow-x-auto border-b border-[#edf0f4] px-5"
              role="tablist"
              aria-label="Your Account sections"
            >
              {(
                [
                  { id: "overview", label: "Overview" },
                  { id: "budgets", label: "Budgets" },
                  { id: "virtual", label: "Virtual Cards" },
                  { id: "transactions", label: "Transactions" },
                ] as const
              ).map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[t.id] = el;
                    }}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`relative shrink-0 pb-3 pt-1 text-[14px] tracking-[-0.01em] transition-colors ${
                      active
                        ? "font-bold text-[#0d1f33]"
                        : "font-semibold text-[#a3adb8] hover:text-[#52606d]"
                    }`}
                  >
                    {t.label}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#0d1f33]" />
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-24">
        <div key={`${screen}-${tab}`} className="anim-fade">
        {screen === "create" ? (
          <CreateVirtualScreen onPick={createVirtual} />
        ) : screen === "detail" ? (
          <VirtualCardDetail
            card={selectedVirtual}
            allCards={virtualCards}
            onSelectCard={setSelectedVirtual}
          />
        ) : (
          <>
            {tab === "overview" && (
              <CorpOverview
                selectedAccount={selectedAccount}
                primaryCardAccount={primaryCardAccount}
                budgetCount={budgetRows.length}
                virtualCardCount={virtualCards.length}
                cardDigits={fallbackCardDigits}
                onOpenBudgets={() => setTab("budgets")}
                onOpenVirtual={() => setTab("virtual")}
                onOpenCardDetail={() => openDetail(selectedVirtual)}
                onOpenClassicBanking={onOpenClassicBanking}
                onOpenModal={onOpenModal}
              />
            )}
            {tab === "budgets" && <CorpBudgets budgets={budgetRows} />}
            {tab === "virtual" && (
              <CorpVirtualList
                cards={virtualCards}
                onOpen={openDetail}
                onCreate={() => setScreen("create")}
              />
            )}
            {tab === "transactions" && (
              <CorpTransactions
                transactions={filteredTxs}
                onSelectTx={setSelectedTx}
              />
            )}
          </>
        )}
        </div>
      </main>

      {/* Update Virtual Card Modal when "Update" in top-right is tapped */}
      {editingVirtual && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#092238]/50 p-4 backdrop-blur-[1px] sm:items-center"
          onClick={() => setEditingVirtual(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[17px] font-bold text-[#0d1f33]">
                Update Virtual Card (•••• {selectedVirtual.last4})
              </h3>
              <button
                type="button"
                onClick={() => setEditingVirtual(false)}
                className="rounded-full p-1 text-[#7b8794] hover:bg-[#f2f5f8]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold uppercase tracking-wider text-[#7b8794]">
                  Name on Card
                </label>
                <input
                  value={editHolder}
                  onChange={(e) => setEditHolder(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#d5dde3] px-3 text-sm font-semibold text-[#0d1f33] outline-none focus:border-[#0088b8]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider text-[#7b8794]">
                    Limit ($)
                  </label>
                  <input
                    type="number"
                    value={editLimit}
                    onChange={(e) => setEditLimit(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#d5dde3] px-2.5 font-mono text-sm font-semibold text-[#0d1f33] outline-none focus:border-[#0088b8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider text-[#7b8794]">
                    Expiry
                  </label>
                  <input
                    value={editExpiry}
                    onChange={(e) => setEditExpiry(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#d5dde3] px-2.5 font-mono text-sm font-semibold text-[#0d1f33] outline-none focus:border-[#0088b8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider text-[#7b8794]">
                    Zipcode
                  </label>
                  <input
                    value={editZip}
                    onChange={(e) => setEditZip(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#d5dde3] px-2.5 font-mono text-sm font-semibold text-[#0d1f33] outline-none focus:border-[#0088b8]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setEditingVirtual(false)}
                className="flex-1 rounded-xl border border-[#d5dde3] py-2.5 text-[13px] font-bold text-[#52606d]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const updated: VirtualCardItem = {
                    ...selectedVirtual,
                    holder: editHolder.trim() || selectedVirtual.holder,
                    limit: Number.parseFloat(editLimit) || selectedVirtual.limit,
                    expiry: editExpiry.trim() || selectedVirtual.expiry,
                    zip: editZip.trim() || selectedVirtual.zip,
                  };
                  setSelectedVirtual(updated);
                  setVirtualCards((prev) =>
                    prev.map((vc) => (vc.id === updated.id ? updated : vc)),
                  );
                  setEditingVirtual(false);
                }}
                className="flex-1 rounded-xl bg-[#072138] py-2.5 text-[13px] font-bold text-white"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Detail Sheet when a row is tapped */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#092238]/50 p-4 backdrop-blur-[1px] sm:items-center"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <TxBadge badgeLetter={selectedTx.badgeLetter} muted={false} />
                <div>
                  <h3 className="text-[16px] font-bold text-[#0d1f33]">{selectedTx.merchant}</h3>
                  <p className="text-[12.5px] text-[#7b8794]">{selectedTx.holder}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-full p-1 text-[#7b8794] hover:bg-[#f2f5f8]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-[#f3f5f8] p-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7b8794]">
                Transaction Amount
              </p>
              <p
                className={`mt-1 font-display text-[28px] font-extrabold tabular-nums ${
                  selectedTx.status === "Declined" ? "text-[#b9382c]" : "text-[#0d1f33]"
                }`}
              >
                {formatCurrency(selectedTx.amount, true)}
              </p>
              <p
                className={`mt-0.5 text-[12px] font-semibold ${
                  selectedTx.status === "Declined"
                    ? "text-[#b9382c]"
                    : selectedTx.status === "Pending"
                      ? "text-[#8e9aa6]"
                      : "text-[#1e7b45]"
                }`}
              >
                {selectedTx.status} · {selectedTx.dateGroup}
              </p>
            </div>

            <dl className="mt-4 divide-y divide-[#eef1f4] text-[13px]">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#7b8794]">Card Used</dt>
                <dd className="font-mono font-semibold text-[#0d1f33]">
                  Corporate Card •••• {selectedTx.cardLast4}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#7b8794]">Spend Category</dt>
                <dd className="font-semibold text-[#0d1f33]">{selectedTx.category}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => setSelectedTx(null)}
              className="mt-4 w-full rounded-xl bg-[#072138] py-3 text-[13px] font-bold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          PIXEL-ACCURATE BOTTOM NAVIGATION BAR (Matches Screenshots B1, B2, B4)
          - Compact 64px white bar
          - Top dark-navy active line flush with the top edge of the bar
          - Concave `#f3f5f8` center cutout cradle around the `#072138` `+` button
          ===================================================================== */}
      <nav
        className={`${
          embeddedInFrame ? "sticky bottom-0" : "fixed inset-x-0 bottom-0"
        } z-40 border-t border-[#e8ecf1] bg-white shadow-[0_-4px_18px_rgba(13,31,51,0.05)]`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Corporate Card Navigation"
      >
        <div className="relative mx-auto h-[64px] max-w-md">
          {/* Center Concave Cutout Cradle + Dark Navy `+` Button */}
          <div className="pointer-events-none absolute left-1/2 -top-[14px] z-20 -translate-x-1/2">
            <div className="flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#f3f5f8] p-[6px]">
              <button
                type="button"
                onClick={() => setScreen(screen === "create" ? "main" : "create")}
                aria-label="Create a virtual card"
                aria-current={activeBottomNav === "plus" ? "page" : undefined}
                className="pointer-events-auto flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#072138] text-white shadow-[0_6px_14px_rgba(7,33,56,0.34)] transition-transform active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`h-6 w-6 transition-transform duration-200 ${
                    screen === "create" ? "rotate-45" : ""
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path d="M12 5.5v13M5.5 12h13" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>

          {/* 5 Equal-Height Columns (`h-full`) so `top: 0` active line is flush with the bar top */}
          <ul className="grid h-full grid-cols-5 items-stretch">
            <CorpNavItem
              label="Home"
              icon={HomeNavIcon}
              active={false}
              onClick={onGoHome}
            />
            <CorpNavItem
              label="Accounts"
              icon={AccountsPieNavIcon}
              active={activeBottomNav === "accounts"}
              onClick={() => {
                setScreen("main");
                setTab("overview");
              }}
            />
            {/* Spacer cell under the absolute center `+` button */}
            <li aria-hidden className="pointer-events-none" />
            <CorpNavItem
              label="Your Cards"
              icon={CardsNavIcon}
              active={activeBottomNav === "cards"}
              onClick={() => {
                setScreen("detail");
              }}
            />
            <CorpNavItem
              label="Transactions"
              icon={ReceiptNavIcon}
              active={activeBottomNav === "transactions"}
              onClick={() => {
                setScreen("main");
                setTab("transactions");
              }}
            />
          </ul>
        </div>
      </nav>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom Nav Item & Exact Icons Matching Screenshots B1, B2, B4       */
/* ------------------------------------------------------------------ */

function CorpNavItem({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  icon: (p: { active: boolean }) => React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li className="relative flex h-full items-center justify-center">
      {active && (
        <span
          className="absolute inset-x-1 -top-[1px] h-[2.5px] bg-[#072138]"
          aria-hidden
        />
      )}
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={`flex h-full w-full flex-col items-center justify-center gap-1 pt-1 text-[10px] tracking-[-0.01em] transition-colors ${
          active ? "font-bold text-[#072138]" : "font-medium text-[#7b8794] hover:text-[#072138]"
        }`}
      >
        <Icon active={active} />
        <span>{label}</span>
      </button>
    </li>
  );
}

function HomeNavIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill={active ? "#072138" : "none"}
      stroke={active ? "#072138" : "#6e7a86"}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3.5 10.8 12 3.8l8.5 7" fill="none" />
      <path d="M5.8 9.2V19.8h12.4V9.2" />
      <path
        d="M9.8 19.8v-6h4.4v6"
        fill={active ? "#ffffff" : "none"}
        stroke={active ? "#ffffff" : "#6e7a86"}
        strokeWidth={1.5}
      />
    </svg>
  );
}

/* Matches Screenshot B1 (outline circle with 12-to-4-o'clock wedge) & Screenshot B2 (wedge filled solid #072138) */
function AccountsPieNavIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="8.2"
        fill="none"
        stroke={active ? "#072138" : "#6e7a86"}
        strokeWidth={active ? 1.7 : 1.5}
      />
      {active ? (
        <path
          d="M12 3.8 A8.2 8.2 0 0 1 17.8 17.8 L12 12 Z"
          fill="#072138"
          stroke="#072138"
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M12 3.8V12l5.8 5.8"
          fill="none"
          stroke="#6e7a86"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/* Matches Screenshot B1/B2 (outline card) & Screenshot B4 (solid #072138 filled card with white stripe) */
function CardsNavIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
      <rect
        x="3.2"
        y="5.8"
        width="17.6"
        height="12.4"
        rx="1.8"
        fill={active ? "#072138" : "none"}
        stroke={active ? "#072138" : "#6e7a86"}
        strokeWidth={1.5}
      />
      <line
        x1="3.2"
        y1="9.6"
        x2="20.8"
        y2="9.6"
        stroke={active ? "#ffffff" : "#6e7a86"}
        strokeWidth={1.5}
      />
      <line
        x1="14"
        y1="14.8"
        x2="17.5"
        y2="14.8"
        stroke={active ? "#ffffff" : "#6e7a86"}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </svg>
  );
}

/* Matches Screenshot B1 (solid #072138 serrated receipt with white lines) & Screenshot B2 (outline receipt) */
function ReceiptNavIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
      <path
        d="M6.2 3.8h11.6v16.4l-1.9-1.5-1.9 1.5-2-1.5-2 1.5-1.9-1.5-1.9 1.5V3.8Z"
        fill={active ? "#072138" : "none"}
        stroke={active ? "#072138" : "#6e7a86"}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <line
        x1="9"
        y1="8.3"
        x2="15"
        y2="8.3"
        stroke={active ? "#ffffff" : "#6e7a86"}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <line
        x1="9"
        y1="11.6"
        x2="15"
        y2="11.6"
        stroke={active ? "#ffffff" : "#6e7a86"}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <line
        x1="9"
        y1="14.8"
        x2="12.5"
        y2="14.8"
        stroke={active ? "#ffffff" : "#6e7a86"}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 1. TRANSACTIONS TAB (Exact 1:1 Match with Screenshot B1)            */
/* ------------------------------------------------------------------ */

function CorpTransactions({
  transactions,
  onSelectTx,
}: {
  transactions: CorpTxItem[];
  onSelectTx: (tx: CorpTxItem) => void;
}) {
  const pending = transactions.filter((t) => t.dateGroup === "Pending");
  const postedByDate = transactions
    .filter((t) => t.dateGroup !== "Pending")
    .reduce<Record<string, CorpTxItem[]>>((acc, tx) => {
      const key = tx.dateGroup;
      if (!acc[key]) acc[key] = [];
      acc[key].push(tx);
      return acc;
    }, {});
  const postedDates = Object.keys(postedByDate).sort(
    (a, b) => parseDateValue(b) - parseDateValue(a),
  );

  return (
    <div className="boc-pop px-4 pt-4">
      <div className="rounded-[18px] bg-white px-4 py-5 shadow-[0_2px_14px_rgba(13,31,51,0.04)]">
        {/* Pending group */}
        <h3 className="text-[13.5px] font-bold text-[#a3adb8]">Pending</h3>
        <ul className="mt-2 divide-y divide-[#f3f5f8]">
          {pending.map((tx, idx) => (
            <li key={tx.id} className="anim-row" style={{ animationDelay: `${idx * 65}ms` }}>
              <button
                type="button"
                onClick={() => onSelectTx(tx)}
                className="flex w-full items-center gap-3.5 py-3.5 text-left transition-colors active:bg-[#f8fafc]"
              >
                <TxBadge badgeLetter={tx.badgeLetter} muted />

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-bold text-[#a3adb8]">
                    {tx.merchant}
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] font-medium text-[#b0b8c2]">
                    {tx.holder}
                  </span>
                </span>

                <span className="shrink-0 text-right">
                  <span className="block text-[14px] font-bold tabular-nums text-[#a3adb8]">
                    {formatCurrency(tx.amount, true)}
                  </span>
                  <span className="mt-0.5 block text-[12px] font-medium text-[#b0b8c2]">
                    Pending
                  </span>
                </span>

                <ChevronRightDark />
              </button>
            </li>
          ))}
        </ul>

        {postedDates.map((date, dateIdx) => (
          <div key={date}>
            <h3 className="mt-6 text-[14px] font-extrabold text-[#0d1f33]">{date}</h3>
            <ul className="mt-2 divide-y divide-[#f3f5f8]">
              {postedByDate[date].map((tx, idx) => {
                const isDeclined = tx.status === "Declined";
                const isCredit = tx.amount > 0;
                return (
                  <li
                    key={tx.id}
                    className="anim-row"
                    style={{ animationDelay: `${(dateIdx * 4 + idx + 3) * 65}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTx(tx)}
                      className="flex w-full items-center gap-3.5 py-3.5 text-left transition-colors active:bg-[#f8fafc]"
                    >
                      <TxBadge badgeLetter={tx.badgeLetter} muted={false} />

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold text-[#0d1f33]">
                          {tx.merchant}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] font-medium text-[#6e7a86]">
                          {tx.holder}
                        </span>
                      </span>

                      <span className="shrink-0 text-right">
                        <span
                          className={`block text-[14px] font-bold tabular-nums ${
                            isDeclined
                              ? "text-[#b9382c]"
                              : isCredit
                                ? "text-[#1e7b45]"
                                : "text-[#0d1f33]"
                          }`}
                        >
                          {formatCurrency(tx.amount, true)}
                        </span>
                        {isDeclined && (
                          <span className="mt-0.5 block text-[12px] font-semibold text-[#b9382c]">
                            Declined
                          </span>
                        )}
                      </span>

                      <ChevronRightDark />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function TxBadge({ badgeLetter, muted }: { badgeLetter?: string; muted: boolean }) {
  if (badgeLetter) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#eaedf1] bg-white text-[12px] font-extrabold text-[#0088b8] shadow-[0_1px_2px_rgba(13,31,51,0.03)]">
        {badgeLetter}
      </span>
    );
  }
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#eaedf1] bg-[#f8fafc] ${
        muted ? "text-[#7b8794]" : "text-[#4a5568]"
      }`}
    >
      <svg
        viewBox="0 0 20 20"
        className="h-4.5 w-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <rect x="3.5" y="3.5" width="6.5" height="13" rx="0.6" />
        <path d="M10 8.5h5.5a0.6 0.6 0 0 1 0.6 0.6v7.4H10" />
        <line x1="5.5" y1="6" x2="8" y2="6" />
        <line x1="5.5" y1="8.5" x2="8" y2="8.5" />
        <line x1="5.5" y1="11" x2="8" y2="11" />
        <line x1="5.5" y1="13.5" x2="8" y2="13.5" />
        <line x1="12" y1="11" x2="14" y2="11" />
        <line x1="12" y1="13.5" x2="14" y2="13.5" />
      </svg>
    </span>
  );
}

function ChevronRightDark() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-4 w-4 shrink-0 text-[#0d1f33]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 2. OVERVIEW TAB (Exact 1:1 Match with Screenshot B2)               */
/* ------------------------------------------------------------------ */

function CorpOverview({
  selectedAccount,
  primaryCardAccount,
  budgetCount,
  virtualCardCount,
  cardDigits,
  onOpenBudgets,
  onOpenVirtual,
  onOpenCardDetail,
  onOpenClassicBanking,
  onOpenModal,
}: {
  selectedAccount: AccountRecord | null;
  primaryCardAccount?: AccountRecord;
  budgetCount: number;
  virtualCardCount: number;
  cardDigits: string;
  onOpenBudgets: () => void;
  onOpenVirtual: () => void;
  onOpenCardDetail: () => void;
  onOpenClassicBanking?: (
    screen: "home" | "account" | "deposit" | "payment" | "alerts" | "delivery",
    accountId?: AccountId,
  ) => void;
  onOpenModal?: (m: ActionModalKind) => void;
}) {
  const [showHelp, setShowHelp] = useState(false);
  const exposure = primaryCardAccount?.balance ?? 0;
  const limit = primaryCardAccount?.creditLimit && primaryCardAccount.creditLimit > 0 ? primaryCardAccount.creditLimit : Math.max(exposure, 1);
  const exposurePct = exposure > 0 ? Math.min(100, Math.round((exposure / limit) * 100)) : 0;

  return (
    <div className="boc-pop space-y-3.5 px-4 pt-4">
      {/* Summary exposure card */}
      <div className="rounded-[16px] bg-white p-5 shadow-[0_2px_14px_rgba(13,31,51,0.04)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[15.5px] font-bold text-[#0d1f33]">Summary</h2>
            <button
              type="button"
              onClick={onOpenVirtual}
              className="text-[12.5px] font-semibold text-[#0088b8]"
            >
              Active cards
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(!showHelp)}
              aria-label="What is Current Exposure?"
              className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#0d1f33] text-[10px] font-bold text-[#0d1f33]"
            >
              ?
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenCardDetail}
            className="text-[12.5px] font-bold text-[#0d1f33] underline underline-offset-2"
          >
            Settings
          </button>
        </div>

        {showHelp && (
          <p className="mt-2.5 rounded-lg bg-[#f3f5f8] px-3 py-2 text-[11.5px] leading-snug text-[#52606d]">
            Current Exposure reflects the combined unsettled balance across active virtual and employee cards tied to card •••• {cardDigits}.
          </p>
        )}

        <div className="mt-4 h-3.5 w-full overflow-hidden rounded-full bg-[#f0f3f7]">
          <div
            className="anim-bar-x h-full rounded-full bg-[#0f294a]"
            style={{ width: `${exposurePct}%` }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="flex items-center gap-2 text-[13px] font-medium text-[#7b8794]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0f294a]" />
            {selectedAccount ? "Available Balance" : "Current Exposure"}
          </p>
          <p className="text-[15px] font-bold tabular-nums text-[#0d1f33]">
            {selectedAccount ? formatCurrency(selectedAccount.available) : formatCurrency(exposure)}
          </p>
        </div>
      </div>

      {/* Budgets Created Card */}
      <button
        type="button"
        onClick={onOpenBudgets}
        className="flex w-full items-center justify-between rounded-[16px] bg-white px-5 py-5 text-left shadow-[0_2px_14px_rgba(13,31,51,0.04)] transition-transform active:scale-[0.99]"
      >
        <span className="text-[15px] font-bold text-[#0d1f33]">Budgets Created</span>
        <span className="flex items-center gap-2 text-[14px] font-semibold text-[#0088b8]">
          {budgetCount} Active
          <ChevronRightDark />
        </span>
      </button>

      {/* Virtual Cards Created Card */}
      <button
        type="button"
        onClick={onOpenVirtual}
        className="flex w-full items-center justify-between rounded-[16px] bg-white px-5 py-5 text-left shadow-[0_2px_14px_rgba(13,31,51,0.04)] transition-transform active:scale-[0.99]"
      >
        <span className="text-[15px] font-bold text-[#0d1f33]">Virtual Cards Created</span>
        <span className="flex items-center gap-2 text-[14px] font-semibold text-[#0088b8]">
          {virtualCardCount} Active
          <ChevronRightDark />
        </span>
      </button>

      {/* Optional Mobile Banking Actions */}
      {(onOpenClassicBanking || onOpenModal) && (
        <div className="rounded-[16px] bg-white p-4 shadow-[0_2px_14px_rgba(13,31,51,0.04)]">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7b8794]">
            Quick Banking Actions
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {onOpenModal && (
              <button
                type="button"
                onClick={() => onOpenModal({ kind: "transfer" })}
                className="flex items-center justify-between rounded-xl bg-[#f3f5f8] px-3.5 py-2.5 text-left text-[12.5px] font-bold text-[#0d1f33]"
              >
                <span>Transfer</span>
                <ChevronRightDark />
              </button>
            )}
            {onOpenClassicBanking && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenClassicBanking("deposit")}
                  className="flex items-center justify-between rounded-xl bg-[#f3f5f8] px-3.5 py-2.5 text-left text-[12.5px] font-bold text-[#0d1f33]"
                >
                  <span>Deposit Check</span>
                  <ChevronRightDark />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenClassicBanking("payment")}
                  className="flex items-center justify-between rounded-xl bg-[#f3f5f8] px-3.5 py-2.5 text-left text-[12.5px] font-bold text-[#0d1f33]"
                >
                  <span>Bill Pay</span>
                  <ChevronRightDark />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenClassicBanking("alerts")}
                  className="flex items-center justify-between rounded-xl bg-[#f3f5f8] px-3.5 py-2.5 text-left text-[12.5px] font-bold text-[#0d1f33]"
                >
                  <span>Alerts</span>
                  <ChevronRightDark />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. BUDGETS TAB                                                     */
/* ------------------------------------------------------------------ */

function CorpBudgets({ budgets }: { budgets: BudgetRow[] }) {
  if (budgets.length === 0) {
    return (
      <div className="boc-pop px-4 pt-4">
        <div className="rounded-[16px] bg-white p-4 text-[13px] text-[#52606d] shadow-[0_2px_14px_rgba(13,31,51,0.04)]">
          Budget categories will appear after transaction history is generated.
        </div>
      </div>
    );
  }

  return (
    <div className="boc-pop space-y-3 px-4 pt-4">
      {budgets.map((b) => {
        const pct = Math.min(100, Math.round((b.used / b.cap) * 100));
        return (
          <div
            key={b.name}
            className="rounded-[16px] bg-white p-4 shadow-[0_2px_14px_rgba(13,31,51,0.04)]"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[14px] font-bold text-[#0d1f33]">{b.name}</p>
                <p className="text-[12px] text-[#7b8794]">{b.owner}</p>
              </div>
              <p className="text-[13.5px] font-bold tabular-nums text-[#0d1f33]">
                {formatCurrency(b.used)}{" "}
                <span className="font-normal text-[#8e9aa6]">/ {formatCurrency(b.cap)}</span>
              </p>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#f0f3f7]">
              <div
                className="anim-bar-x h-full rounded-full bg-[#0f294a]"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. VIRTUAL CARDS TAB                                               */
/* ------------------------------------------------------------------ */

function CorpVirtualList({
  cards,
  onOpen,
  onCreate,
}: {
  cards: VirtualCardItem[];
  onOpen: (c: VirtualCardItem) => void;
  onCreate: () => void;
}) {
  return (
    <div className="boc-pop space-y-3 px-4 pt-4">
      <div className="flex items-center justify-between px-1">
        <span className="text-[12.5px] font-bold text-[#7b8794]">
          {cards.length} Virtual Cards Active
        </span>
        <button
          type="button"
          onClick={onCreate}
          className="text-[13px] font-bold text-[#0088b8]"
        >
          + Create Virtual Card
        </button>
      </div>

      {cards.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onOpen(c)}
          className="flex w-full items-center gap-3.5 rounded-[16px] bg-white p-4 text-left shadow-[0_2px_14px_rgba(13,31,51,0.04)] transition-transform active:scale-[0.99]"
        >
          <span
            className="relative flex h-9 w-14 shrink-0 items-start justify-between overflow-hidden rounded-[5px] p-1.5"
            style={{
              background:
                "radial-gradient(circle at 38% 52%, #005c8a 0%, #003b5c 55%, #002238 100%)",
            }}
          >
            <img src="/real/BOC-Gold-Rings.svg" alt="" className="h-2.5 w-2.5 object-contain" />
            <span className="flex items-center self-end">
              <span className="h-2.5 w-2.5 rounded-full bg-[#9ea1a5]" />
              <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-[#d6d8db]" />
            </span>
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-bold text-[#0d1f33]">{c.holder}</span>
            <span className="block text-[12px] text-[#7b8794]">
              •••• {c.last4} · {c.type}
            </span>
          </span>

          <span className="shrink-0 text-right">
            <span className="block text-[14px] font-bold tabular-nums text-[#0d1f33]">
              ${c.spent.toFixed(2)}
            </span>
            <span className="block text-[11.5px] text-[#8e9aa6]">
              of ${c.limit.toLocaleString()}
            </span>
          </span>

          <ChevronRightDark />
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. CREATE A VIRTUAL CARD SCREEN (Matches Screenshot B3 1:1)        */
/* ------------------------------------------------------------------ */

function CreateVirtualScreen({
  onPick,
}: {
  onPick: (type: VirtualCardItem["type"]) => void;
}) {
  const options: {
    title: VirtualCardItem["type"];
    desc: string;
    badgeType: "standard" | "autorefill" | "guest";
  }[] = [
    {
      title: "Standard Card",
      desc: "The most common option. You can update the balance or duration of the card at any time.",
      badgeType: "standard",
    },
    {
      title: "Auto-Refill Card",
      desc: "Have a regular expense? Create a Virtual Card that automatically refills, based on rules you set.",
      badgeType: "autorefill",
    },
    {
      title: "Guest Access Card",
      desc: "Usually for a one-time use, Guest Access doesn't require recipients to create an Extend profile.",
      badgeType: "guest",
    },
  ];

  return (
    <div className="boc-pop">
      <div className="bg-white px-5 pb-6 pt-2">
        <h2 className="font-display text-[20px] font-bold text-[#0d1f33]">
          Create a Virtual Card
        </h2>
        <p className="mt-1.5 text-[14px] leading-snug text-[#4a5568]">
          Choose the type of card you need to create.
        </p>
      </div>

      <div className="space-y-3.5 px-4 pt-4">
        {options.map((o) => (
          <button
            key={o.title}
            type="button"
            onClick={() => onPick(o.title)}
            className="flex w-full items-center gap-4 rounded-[16px] bg-white p-5 text-left shadow-[0_2px_14px_rgba(13,31,51,0.04)] transition-transform active:scale-[0.99]"
          >
            <GreenTiltedCardIcon kind={o.badgeType} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#0d1f33]">
                {o.title}
                <ChevronRightDark />
              </span>
              <span className="mt-1.5 block text-[12.5px] leading-relaxed text-[#7b8794]">
                {o.desc}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function GreenTiltedCardIcon({ kind }: { kind: "standard" | "autorefill" | "guest" }) {
  return (
    <span className="relative flex h-14 w-16 shrink-0 items-center justify-center">
      <span className="absolute h-12 w-12 rounded-full bg-[#eef2f6]" />
      <svg
        viewBox="0 0 56 38"
        className="relative h-10 w-14 -rotate-[24deg] drop-shadow-xs"
        aria-hidden
      >
        <rect x="2" y="2" width="52" height="34" rx="4" fill="#17b978" />
        {kind === "standard" && (
          <>
            <rect x="7" y="9" width="6" height="4.5" rx="1" fill="#ffffff" fillOpacity="0.85" />
            <line x1="7" y1="22" x2="36" y2="22" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="7" y1="27" x2="24" y2="27" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {kind === "autorefill" && (
          <g fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 14a7 7 0 0 1 11 2" />
            <path d="M34 12v4h-4" />
            <path d="M34 24a7 7 0 0 1-11-2" />
            <path d="M22 26v-4h4" />
          </g>
        )}
        {kind === "guest" && (
          <g fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="6" y1="16" x2="32" y2="16" />
            <line x1="6" y1="22" x2="36" y2="22" />
            <path d="m28 11 9 8-9 8" />
          </g>
        )}
      </svg>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 6. YOUR VIRTUAL CARD DETAIL SCREEN (Matches Screenshot B4 1:1)     */
/* ------------------------------------------------------------------ */

function VirtualCardDetail({
  card,
  allCards,
  onSelectCard,
}: {
  card: VirtualCardItem;
  allCards: VirtualCardItem[];
  onSelectCard: (c: VirtualCardItem) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [walletAdded, setWalletAdded] = useState(false);
  const [showExtra, setShowExtra] = useState(false);

  return (
    <div className="boc-pop bg-white px-5 pb-8 pt-3">
      {/* Optional quick card selector when multiple virtual cards exist */}
      {allCards.length > 1 && (
        <div className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto">
          {allCards.map((vc) => (
            <button
              key={vc.id}
              type="button"
              onClick={() => onSelectCard(vc)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                vc.id === card.id
                  ? "bg-[#072138] text-white"
                  : "bg-[#f3f5f8] text-[#7b8794] hover:text-[#0d1f33]"
              }`}
            >
              {vc.holder.split(" ")[0]} •••• {vc.last4}
            </button>
          ))}
        </div>
      )}

      <BancCard
        holder={card.holder}
        last4={card.last4}
        expiry={card.expiry}
        variant="commercial"
        productLabel="commercial"
        className="!max-w-none"
      />
      <p className="mt-2 text-right text-[11px] text-[#9aa5b1]">
        Rotate device for fullscreen view
      </p>

      <button
        type="button"
        onClick={() => setWalletAdded(true)}
        className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#1a1d21] py-3.5 text-[14px] font-bold text-white shadow-sm active:bg-black"
      >
        {walletAdded ? (
          <>
            <CheckCircleIcon className="h-4.5 w-4.5 text-[#3ee089]" /> Added to Apple Wallet
          </>
        ) : (
          <>
            <WalletIcon className="h-5 w-6" /> Add to Apple Wallet
          </>
        )}
      </button>

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(card.fullNumber).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="inline-flex items-center gap-1.5 py-1 text-[12.5px] font-bold text-[#0d1f33]"
        >
          {copied ? (
            <CheckCircleIcon className="h-4 w-4 text-[#1e7b45]" />
          ) : (
            <CopyIcon className="h-4 w-4" />
          )}
          {copied ? "Copied!" : "Copy Card Number"}
        </button>
      </div>

      <dl className="mt-3 space-y-3.5 border-t border-[#f0f3f7] pt-4">
        <div className="flex items-center justify-between">
          <dt className="text-[13.5px] text-[#7b8794]">Card Number</dt>
          <dd className="font-sans text-[13.5px] font-semibold tabular-nums text-[#0d1f33]">
            {card.fullNumber}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="flex items-center gap-1.5 text-[13.5px] text-[#7b8794]">
            <span>Expiration Date</span>
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#9aa5b1] text-[9.5px] font-bold text-[#7b8794]">
              ?
            </span>
          </dt>
          <dd className="font-sans text-[13.5px] font-semibold tabular-nums text-[#0d1f33]">
            {card.expiry}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[13.5px] text-[#7b8794]">CVC</dt>
          <dd className="font-sans text-[13.5px] font-semibold tabular-nums text-[#0d1f33]">
            {card.cvc}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[13.5px] text-[#7b8794]">Zipcode</dt>
          <dd className="font-sans text-[13.5px] font-semibold tabular-nums text-[#0d1f33]">
            {card.zip}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[13.5px] text-[#7b8794]">Name on Card</dt>
          <dd className="font-sans text-[13.5px] font-semibold text-[#0d1f33]">
            {card.holder}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => setShowExtra(!showExtra)}
        className="mt-5 flex w-full items-center gap-2 border-t border-[#f0f3f7] pt-4 text-[13.5px] font-bold text-[#0d1f33]"
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform ${showExtra ? "rotate-180" : ""}`}
        />
        Additional Payment Info
      </button>
      {showExtra && (
        <div className="mt-2 rounded-xl bg-[#f3f5f8] p-4 text-[12.5px] leading-relaxed text-[#52606d]">
          {card.type} · Spend limit {formatCurrency(card.limit)} · Current exposure{" "}
          {formatCurrency(card.spent)}. Card details for review.
        </div>
      )}
    </div>
  );
}

/* Realistic Apple Wallet multi-color pass icon matching Screenshot B4 */
function WalletIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 22" className={className} aria-hidden>
      <rect x="0.5" y="0.5" width="27" height="21" rx="4" fill="#d9d6cf" />
      <rect x="2.5" y="2.5" width="23" height="4" rx="1.2" fill="#37a8e0" />
      <rect x="2.5" y="5" width="23" height="4" rx="1.2" fill="#f5a623" />
      <rect x="2.5" y="7.5" width="23" height="4" rx="1.2" fill="#67b846" />
      <rect x="2.5" y="10" width="23" height="4" rx="1.2" fill="#e64b3b" />
      <path d="M0.5 11.5h9a4.5 4.5 0 0 0 9 0h9v6a4 4 0 0 1-4 4h-19a4 4 0 0 1-4-4v-6Z" fill="#cfc9be" />
    </svg>
  );
}

