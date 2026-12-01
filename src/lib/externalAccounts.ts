export type LinkedExternalAccount = {
  id: string;
  bank: string;
  accountHolder: string;
  routingNumber: string;
  accountType: "Checking" | "Savings";
  last4: string;
  nickname?: string;
  status: "Active" | "Pending Verification";
};

export const EXTERNAL_ACCOUNTS_KEY = "boc-linked-external-accounts-v1";

function sanitizeAccount(raw: LinkedExternalAccount): LinkedExternalAccount | null {
  if (!raw || typeof raw !== "object") return null;
  if (!raw.id || !raw.bank || !raw.last4) return null;
  const normalizedLast4 = raw.last4.replace(/\D/g, "").slice(-4);
  const routingDigits = String(raw.routingNumber ?? "").replace(/\D/g, "").slice(0, 9);
  const holder = String(raw.accountHolder ?? "").trim();
  const type = raw.accountType === "Savings" ? "Savings" : "Checking";
  if (normalizedLast4.length !== 4) return null;
  if (routingDigits.length !== 9) return null;
  if (!holder) return null;
  return {
    id: String(raw.id),
    bank: String(raw.bank),
    accountHolder: holder,
    routingNumber: routingDigits,
    accountType: type,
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
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LinkedExternalAccount[];
    if (!Array.isArray(parsed)) return [];
    const clean = parsed
      .map((item) => sanitizeAccount(item))
      .filter((item): item is LinkedExternalAccount => Boolean(item));

    return clean;
  } catch {
    return [];
  }
}

export function addLinkedExternalAccount(input: {
  bank: string;
  accountHolder: string;
  routingNumber: string;
  accountNumber: string;
  confirmAccountNumber: string;
  accountType: "Checking" | "Savings";
  nickname?: string;
}): { ok: true; accounts: LinkedExternalAccount[] } | { ok: false; error: string } {
  const bank = input.bank.trim();
  const accountHolder = input.accountHolder.trim();
  const routingNumber = input.routingNumber.replace(/\D/g, "").slice(0, 9);
  const accountDigits = input.accountNumber.replace(/\D/g, "");
  const confirmDigits = input.confirmAccountNumber.replace(/\D/g, "");
  const accountType = input.accountType;
  const nickname = input.nickname?.trim();

  if (!bank) {
    return { ok: false, error: "Enter the external bank or institution name." };
  }
  if (!accountHolder) {
    return { ok: false, error: "Enter the account holder or beneficiary name." };
  }
  if (routingNumber.length !== 9) {
    return { ok: false, error: "Enter a valid 9-digit ABA routing number." };
  }
  if (accountDigits.length < 4) {
    return { ok: false, error: "Enter at least 4 digits for the external account." };
  }
  if (accountDigits !== confirmDigits) {
    return { ok: false, error: "Account number and confirmation do not match." };
  }

  const accounts = getLinkedExternalAccounts();
  const next: LinkedExternalAccount = {
    id: `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    bank,
    accountHolder,
    routingNumber,
    accountType,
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
