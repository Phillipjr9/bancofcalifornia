import { resolveActiveCustomer } from "./activeCustomer";
import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "./dbSync";

export type LinkedExternalAccountStatus = "Active" | "Pending Verification" | "Revoked";

export type LinkedExternalAccount = {
  id: string;
  bank: string;
  accountHolder: string;
  routingNumber: string;
  accountType: "Checking" | "Savings";
  last4: string;
  accountNumber?: string;
  nickname?: string;
  status: LinkedExternalAccountStatus;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  linkedAt?: string;
  updatedAt?: string;
  reviewedBy?: string;
  revokeReason?: string;
};

export const EXTERNAL_ACCOUNTS_KEY = "boc-linked-external-accounts-v1";

function readActiveCustomerMeta(): { customerId?: string; customerName?: string; customerEmail?: string } {
  const active = resolveActiveCustomer();
  if (active.id || active.email || active.name !== "Account Holder") {
    return {
      customerId: active.id ? String(active.id) : undefined,
      customerName: active.name ? String(active.name) : undefined,
      customerEmail: active.email ? String(active.email) : undefined,
    };
  }
  return {};
}

function sanitizeAccount(raw: LinkedExternalAccount): LinkedExternalAccount | null {
  if (!raw || typeof raw !== "object") return null;
  if (!raw.id || !raw.bank || !raw.last4) return null;
  const normalizedLast4 = String(raw.last4).replace(/\D/g, "").slice(-4);
  const routingDigits = String(raw.routingNumber ?? "").replace(/\D/g, "").slice(0, 9);
  const holder = String(raw.accountHolder ?? "").trim();
  const type = raw.accountType === "Savings" ? "Savings" : "Checking";
  if (normalizedLast4.length !== 4) return null;
  if (routingDigits.length !== 9) return null;
  if (!holder) return null;
  const rawAccountDigits = raw.accountNumber ? String(raw.accountNumber).replace(/\D/g, "") : undefined;
  const normalizedStatus: LinkedExternalAccountStatus =
    raw.status === "Revoked" ? "Revoked" : "Active";

  return {
    id: String(raw.id),
    bank: String(raw.bank),
    accountHolder: holder,
    routingNumber: routingDigits,
    accountType: type,
    last4: normalizedLast4,
    accountNumber: rawAccountDigits && rawAccountDigits.length >= 4 ? rawAccountDigits : undefined,
    nickname: raw.nickname ? String(raw.nickname) : undefined,
    status: normalizedStatus,
    customerId: raw.customerId ? String(raw.customerId) : undefined,
    customerName: raw.customerName ? String(raw.customerName) : undefined,
    customerEmail: raw.customerEmail ? String(raw.customerEmail) : undefined,
    linkedAt: raw.linkedAt ? String(raw.linkedAt) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
    reviewedBy: raw.reviewedBy ? String(raw.reviewedBy) : undefined,
    revokeReason: raw.revokeReason ? String(raw.revokeReason) : undefined,
  };
}

function writeLinkedExternalAccounts(accounts: LinkedExternalAccount[]): void {
  setCachedStateValue(EXTERNAL_ACCOUNTS_KEY, accounts);
  syncKeyToDatabase(EXTERNAL_ACCOUNTS_KEY, accounts);
  window.dispatchEvent(new Event("boc-external-accounts-updated"));
}

export function getLinkedExternalAccounts(options?: { all?: boolean }): LinkedExternalAccount[] {
  try {
    const parsed = getCachedStateValue<LinkedExternalAccount[]>(EXTERNAL_ACCOUNTS_KEY, []);
    if (!Array.isArray(parsed)) return [];
    let needsUpgrade = false;
    const clean = parsed
      .map((item) => {
        if (item && typeof item === "object" && item.status === "Pending Verification") {
          needsUpgrade = true;
        }
        return sanitizeAccount(item);
      })
      .filter((item): item is LinkedExternalAccount => Boolean(item));

    if (needsUpgrade) {
      writeLinkedExternalAccounts(clean);
    }

    if (options?.all) {
      return clean;
    }

    const active = resolveActiveCustomer();
    if (!active.id && !active.email) return [];
    return clean.filter((acc) => {
      if (acc.customerId && active.id) return acc.customerId === active.id;
      if (acc.customerEmail && active.email) {
        return acc.customerEmail.toLowerCase() === active.email.toLowerCase();
      }
      return false;
    });
  } catch {
    return [];
  }
}

export function getActiveLinkedExternalAccounts(): LinkedExternalAccount[] {
  return getLinkedExternalAccounts().filter((account) => account.status === "Active");
}

export function addLinkedExternalAccount(input: {
  bank: string;
  accountHolder: string;
  routingNumber: string;
  accountNumber: string;
  confirmAccountNumber: string;
  accountType: "Checking" | "Savings";
  nickname?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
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

  const customerMeta = readActiveCustomerMeta();
  const nowIso = new Date().toISOString();
  const allAccounts = getLinkedExternalAccounts({ all: true });
  const next: LinkedExternalAccount = {
    id: `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    bank,
    accountHolder,
    routingNumber,
    accountType,
    last4: accountDigits.slice(-4),
    accountNumber: accountDigits,
    nickname: nickname || undefined,
    status: "Active",
    customerId: input.customerId ?? customerMeta.customerId,
    customerName: input.customerName ?? customerMeta.customerName ?? accountHolder,
    customerEmail: input.customerEmail ?? customerMeta.customerEmail,
    linkedAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedAll = [next, ...allAccounts];
  writeLinkedExternalAccounts(updatedAll);
  const returned = input.customerId ? updatedAll : getLinkedExternalAccounts();
  return { ok: true, accounts: returned };
}

export function verifyLinkedExternalAccount(accountId: string, reviewedBy?: string): LinkedExternalAccount[] {
  const nowIso = new Date().toISOString();
  const accounts = getLinkedExternalAccounts({ all: true });
  const updated = accounts.map((account) =>
    account.id === accountId
      ? {
          ...account,
          status: "Active" as const,
          updatedAt: nowIso,
          reviewedBy: reviewedBy ?? account.reviewedBy,
          revokeReason: undefined,
        }
      : account,
  );
  writeLinkedExternalAccounts(updated);
  return updated;
}

export function revokeLinkedExternalAccount(
  accountId: string,
  options?: { reviewedBy?: string; reason?: string },
): LinkedExternalAccount[] {
  const nowIso = new Date().toISOString();
  const accounts = getLinkedExternalAccounts({ all: true });
  const updated = accounts.map((account) =>
    account.id === accountId
      ? {
          ...account,
          status: "Revoked" as const,
          updatedAt: nowIso,
          reviewedBy: options?.reviewedBy ?? account.reviewedBy,
          revokeReason: options?.reason?.trim() || "Revoked by Super Admin",
        }
      : account,
  );
  writeLinkedExternalAccounts(updated);
  return updated;
}

export function removeLinkedExternalAccount(
  accountId: string,
  options?: { all?: boolean },
): LinkedExternalAccount[] {
  const accounts = getLinkedExternalAccounts({ all: true });
  const updated = accounts.filter((account) => account.id !== accountId);
  writeLinkedExternalAccounts(updated);
  return options?.all ? updated : getLinkedExternalAccounts();
}
