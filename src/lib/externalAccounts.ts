import { customerIdentityTokens, resolveActiveCustomer } from "./activeCustomer";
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
  customerUsername?: string;
  linkedAt?: string;
  updatedAt?: string;
  reviewedBy?: string;
  revokeReason?: string;
};

export const EXTERNAL_ACCOUNTS_KEY = "boc-linked-external-accounts-v1";

function readActiveCustomerMeta(): {
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerUsername?: string;
} {
  const active = resolveActiveCustomer();
  if (active.id || active.email || active.username || active.name !== "Account Holder") {
    return {
      customerId: active.id ? String(active.id) : undefined,
      customerName: active.name ? String(active.name) : undefined,
      customerEmail: active.email ? String(active.email) : undefined,
      customerUsername: active.username ? String(active.username) : undefined,
    };
  }
  return {};
}

const same = (a?: string, b?: string): boolean =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

/**
 * Resolves the signed-in customer identity used for ownership. Falls back to the
 * stored session object when the directory has not hydrated yet, so a freshly
 * signed-in customer is never treated as an anonymous guest.
 */
function resolveOwnerIdentity(): {
  id?: string;
  name?: string;
  email?: string;
  username?: string;
} {
  const meta = readActiveCustomerMeta();
  if (meta.customerId || meta.customerEmail) {
    return {
      id: meta.customerId,
      name: meta.customerName,
      email: meta.customerEmail,
      username: meta.customerUsername,
    };
  }

  try {
    const raw = window.localStorage.getItem("boc-active-customer");
    if (raw) {
      const session = JSON.parse(raw) as { id?: string; name?: string; email?: string; username?: string };
      if (session && (session.id || session.email || session.username)) {
        return {
          id: session.id ? String(session.id) : undefined,
          name: session.name ? String(session.name) : meta.customerName,
          email: session.email ? String(session.email) : undefined,
          username: session.username ? String(session.username) : undefined,
        };
      }
    }
  } catch {
    /* storage unavailable — fall through to whatever the directory resolved */
  }

  return { name: meta.customerName, id: meta.customerId, email: meta.customerEmail, username: meta.customerUsername };
}

/** True when a stored external link belongs to the active customer. */
function isOwnedByActiveCustomer(
  account: LinkedExternalAccount,
  owner: { id?: string; name?: string; email?: string; username?: string },
): boolean {
  // One identity token set covers id, email, username, email local part, and name so a
  // link cannot be lost when the session resolves the customer in a different form.
  const ownerTokens = new Set(customerIdentityTokens(owner));
  const linkTokens = [
    account.customerId?.replace(/^email:/i, ""),
    account.customerEmail,
    account.customerUsername,
    account.customerName,
    account.accountHolder,
  ]
    .filter((token): token is string => Boolean(token))
    .map((token) => token.trim().toLowerCase());
  if (linkTokens.some((token) => ownerTokens.has(token))) return true;

  // Pre-ownership links (and the holder name typed on the form) can differ from the
  // signed-in profile name, so fall back to the stored entity name.
  if (!account.customerId && !account.customerEmail && !account.customerUsername) {
    return same(owner.name, account.accountHolder) || same(owner.name, account.customerName);
  }
  return false;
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
    customerUsername: raw.customerUsername ? String(raw.customerUsername) : undefined,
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

    const owner = resolveOwnerIdentity();
    if (!owner.id && !owner.email && !owner.username && !owner.name) return [];
    return clean.filter((acc) => isOwnedByActiveCustomer(acc, owner));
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
  customerUsername?: string;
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

  const owner = resolveOwnerIdentity();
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
    // Always stamp an owner key so the new link is visible to the customer who created it.
    customerId: input.customerId ?? owner.id ?? (owner.email ? `email:${owner.email.toLowerCase()}` : undefined),
    customerName: input.customerName ?? owner.name ?? accountHolder,
    customerEmail: input.customerEmail ?? owner.email,
    customerUsername: input.customerUsername ?? owner.username,
    linkedAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedAll = [next, ...allAccounts];
  writeLinkedExternalAccounts(updatedAll);
  // Admin Console passes an explicit customerId and needs the full book; customers only see their own.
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
