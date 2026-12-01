export type LinkedExternalAccount = {
  id: string;
  bank: string;
  last4: string;
  nickname?: string;
  status: "Active" | "Pending Verification";
};

export const EXTERNAL_ACCOUNTS_KEY = "boc-linked-external-accounts-v1";

const DEFAULT_LINKED_EXTERNAL_ACCOUNTS: LinkedExternalAccount[] = [
  {
    id: "ext-vanguard-8910",
    bank: "Vanguard Institutional Treasury",
    last4: "8910",
    status: "Active",
  },
  {
    id: "ext-fidelity-4402",
    bank: "Fidelity Brokerage Personal Cash",
    last4: "4402",
    status: "Active",
  },
];

function sanitizeAccount(raw: LinkedExternalAccount): LinkedExternalAccount | null {
  if (!raw || typeof raw !== "object") return null;
  if (!raw.id || !raw.bank || !raw.last4) return null;
  const normalizedLast4 = raw.last4.replace(/\D/g, "").slice(-4);
  if (normalizedLast4.length !== 4) return null;
  return {
    id: String(raw.id),
    bank: String(raw.bank),
    last4: normalizedLast4,
    nickname: raw.nickname ? String(raw.nickname) : undefined,
    status: raw.status === "Pending Verification" ? "Pending Verification" : "Active",
  };
}

function writeLinkedExternalAccounts(accounts: LinkedExternalAccount[]): void {
  window.localStorage.setItem(EXTERNAL_ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getLinkedExternalAccounts(): LinkedExternalAccount[] {
  try {
    const raw = window.localStorage.getItem(EXTERNAL_ACCOUNTS_KEY);
    if (!raw) {
      writeLinkedExternalAccounts(DEFAULT_LINKED_EXTERNAL_ACCOUNTS);
      return [...DEFAULT_LINKED_EXTERNAL_ACCOUNTS];
    }
    const parsed = JSON.parse(raw) as LinkedExternalAccount[];
    if (!Array.isArray(parsed)) {
      writeLinkedExternalAccounts(DEFAULT_LINKED_EXTERNAL_ACCOUNTS);
      return [...DEFAULT_LINKED_EXTERNAL_ACCOUNTS];
    }
    const clean = parsed
      .map((item) => sanitizeAccount(item))
      .filter((item): item is LinkedExternalAccount => Boolean(item));

    if (clean.length === 0) {
      writeLinkedExternalAccounts(DEFAULT_LINKED_EXTERNAL_ACCOUNTS);
      return [...DEFAULT_LINKED_EXTERNAL_ACCOUNTS];
    }

    return clean;
  } catch {
    return [...DEFAULT_LINKED_EXTERNAL_ACCOUNTS];
  }
}

export function addLinkedExternalAccount(input: {
  bank: string;
  accountNumber: string;
  nickname?: string;
}): { ok: true; accounts: LinkedExternalAccount[] } | { ok: false; error: string } {
  const bank = input.bank.trim();
  const accountDigits = input.accountNumber.replace(/\D/g, "");
  const nickname = input.nickname?.trim();

  if (!bank) {
    return { ok: false, error: "Enter the external bank or institution name." };
  }
  if (accountDigits.length < 4) {
    return { ok: false, error: "Enter at least 4 digits for the external account." };
  }

  const accounts = getLinkedExternalAccounts();
  const next: LinkedExternalAccount = {
    id: `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    bank,
    last4: accountDigits.slice(-4),
    nickname: nickname || undefined,
    status: "Pending Verification",
  };

  const updated = [next, ...accounts];
  writeLinkedExternalAccounts(updated);
  return { ok: true, accounts: updated };
}

export function removeLinkedExternalAccount(accountId: string): LinkedExternalAccount[] {
  const accounts = getLinkedExternalAccounts();
  const updated = accounts.filter((account) => account.id !== accountId);
  writeLinkedExternalAccounts(updated);
  return updated;
}
