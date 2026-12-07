import { getCachedStateValue } from "./dbSync";
import type { AccountRecord, CashFlowMonth, TransactionItem } from "../data/dashboardData";

export type ActiveCustomerIdentity = {
  id?: string;
  name: string;
  email?: string;
  phone?: string;
  city?: string;
  username?: string;
  segment?: "Personal" | "Business" | "Private";
};

type StoredCustomerRecord = {
  id?: string;
  name?: string;
  email?: string;
  phone?: string;
  city?: string;
  username?: string;
  segment?: "Personal" | "Business" | "Private";
  status?: string;
};

/**
 * Resolves the active customer identity across devices.
 * 1. Matches `boc-active-customer` against the hydrated `banc-admin:customers-v2` directory so fresh edits (name, email, city, phone) on another device are reflected immediately.
 * 2. When only one customer exists in `banc-admin:customers-v2` (and no explicit sign-out cleared session), resolves that sole customer.
 */
export function resolveActiveCustomer(): ActiveCustomerIdentity {
  let localActive: { id?: string; name?: string; email?: string } | null = null;
  try {
    const raw = window.localStorage.getItem("boc-active-customer");
    if (raw) {
      localActive = JSON.parse(raw) as { id?: string; name?: string; email?: string };
    }
  } catch {
    /* ignore */
  }

  const customers = getCachedStateValue<StoredCustomerRecord[]>("banc-admin:customers-v2", []);
  if (Array.isArray(customers) && customers.length > 0) {
    if (localActive && (localActive.id || localActive.email || localActive.name)) {
      const lowerEmail = localActive.email?.trim().toLowerCase();
      const lowerName = localActive.name?.trim().toLowerCase();
      const matched = customers.find(
        (c) =>
          (localActive?.id && c.id === localActive.id) ||
          (lowerEmail && c.email?.trim().toLowerCase() === lowerEmail) ||
          (lowerName && c.name?.trim().toLowerCase() === lowerName),
      );
      if (matched && matched.name) {
        return {
          id: matched.id,
          name: matched.name,
          email: matched.email ?? localActive.email,
          phone: matched.phone,
          city: matched.city,
          username: matched.username,
          segment: matched.segment,
        };
      }
    } else if (customers.length === 1 && customers[0]?.name) {
      const primary = customers[0];
      return {
        id: primary.id,
        name: primary.name!,
        email: primary.email,
        phone: primary.phone,
        city: primary.city,
        username: primary.username,
        segment: primary.segment,
      };
    }
  }

  if (localActive?.name) {
    return {
      id: localActive.id,
      name: localActive.name,
      email: localActive.email,
    };
  }

  const accounts = getCachedStateValue<{ entityName?: string; customerId?: string; ownerEmail?: string }[]>(
    "boc-accounts-v2",
    [],
  );
  if (Array.isArray(customers) && customers.length === 0 && Array.isArray(accounts) && accounts.length > 0) {
    const firstNamedAccount = accounts.find(
      (a) => typeof a?.entityName === "string" && a.entityName.trim().length > 0,
    );
    if (firstNamedAccount?.entityName) {
      return {
        id: firstNamedAccount.customerId,
        name: firstNamedAccount.entityName.trim(),
        email: firstNamedAccount.ownerEmail,
      };
    }
  }

  return { name: "Account Holder" };
}

/**
 * Checks whether an account belongs to the active customer.
 * Ensures multi-customer setups only surface accounts created for the signed-in customer.
 */
/**
 * Emails / usernames / names that count as the same person across session objects,
 * directory records, and ownership tags. Used by every per-customer store so a link,
 * message, or PIN created under one identity form is still found under another.
 */
export function customerIdentityTokens(
  identity: { id?: string; email?: string; username?: string; name?: string },
  options?: { includeName?: boolean },
): string[] {
  const tokens = new Set<string>();
  const add = (value?: string) => {
    const trimmed = value?.trim().toLowerCase();
    if (trimmed && trimmed !== "account holder") tokens.add(trimmed);
  };
  add(identity.id);
  add(identity.email);
  add(identity.username);
  // Sign-in usernames are the local part of the email (see SignIn / OpenAccount)
  add(identity.email?.trim().split("@")[0]);
  // Display names are not unique, so secrets never match on them.
  if (options?.includeName !== false) add(identity.name);
  return Array.from(tokens);
}

/**
 * True when two identity forms describe the same customer — shared id, email,
 * username, email local part, or display name.
 */
export function identitiesMatch(
  a: { id?: string; email?: string; username?: string; name?: string },
  b: { id?: string; email?: string; username?: string; name?: string },
): boolean {
  const left = new Set(customerIdentityTokens(a));
  if (left.size === 0) return false;
  return customerIdentityTokens(b).some((token) => left.has(token));
}

export function accountBelongsToCustomer(
  account: Pick<AccountRecord, "customerId" | "ownerEmail" | "entityName" | "subtitle">,
  customer: ActiveCustomerIdentity,
  totalCustomersCount?: number,
): boolean {
  const hasRealIdentity = Boolean(
    customer.id || customer.email || (customer.name && customer.name !== "Account Holder"),
  );
  if (!hasRealIdentity) {
    return false;
  }

  if (account.customerId && customer.id) {
    return account.customerId === customer.id;
  }
  if (account.ownerEmail && customer.email) {
    return account.ownerEmail.trim().toLowerCase() === customer.email.trim().toLowerCase();
  }
  if (account.entityName && customer.name) {
    if (account.entityName.trim().toLowerCase() === customer.name.trim().toLowerCase()) {
      return true;
    }
  }
  // Legacy/untagged accounts created when there was only a single customer in the console
  const customers =
    typeof totalCustomersCount === "number"
      ? totalCustomersCount
      : getCachedStateValue<unknown[]>("banc-admin:customers-v2", []).length;
  if (!account.customerId && !account.ownerEmail && !account.entityName && customers <= 1) {
    return true;
  }
  if (!account.customerId && !account.ownerEmail && customers === 1) {
    return true;
  }
  return false;
}

export function resolveSessionLocationLabel(customerCity?: string): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) {
      const parts = tz.split("/");
      const cityPart = (parts[parts.length - 1] || tz).replace(/_/g, " ");
      const shortTz =
        new Intl.DateTimeFormat("en-US", { timeZoneName: "short" })
          .formatToParts(new Date())
          .find((p) => p.type === "timeZoneName")?.value ?? "";
      return shortTz ? `${cityPart} (${shortTz})` : cityPart;
    }
  } catch {
    /* fallback */
  }
  return customerCity?.trim() || "Verified Session";
}

export function localIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatLedgerDateLabel(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parsed = new Date(`${dateStr}T12:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    }
  }
  return dateStr;
}

export function parseLedgerTimestamp(dateStr: string): number {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00Z` : dateStr;
  const ts = Date.parse(normalized);
  return Number.isNaN(ts) ? 0 : ts;
}

/**
 * Computes a rolling 6-month cash flow series from actual ledger transactions.
 */
export function buildRollingCashFlow(
  transactions: TransactionItem[],
  accountIds?: string[],
): CashFlowMonth[] {
  const allowed = accountIds ? new Set(accountIds) : null;
  const now = new Date();
  const buckets: { key: string; month: string; inflow: number; outflow: number }[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const month = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    buckets.push({ key, month, inflow: 0, outflow: 0 });
  }
  const bucketMap = new Map(buckets.map((b) => [b.key, b]));

  for (const tx of transactions) {
    if (allowed && !allowed.has(tx.accountId)) continue;
    const ts = parseLedgerTimestamp(tx.date);
    if (!ts) continue;
    const d = new Date(ts);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const bucket = bucketMap.get(key);
    if (!bucket) continue;
    if (tx.amount >= 0) {
      bucket.inflow = Math.round((bucket.inflow + tx.amount) * 100) / 100;
    } else {
      bucket.outflow = Math.round((bucket.outflow + Math.abs(tx.amount)) * 100) / 100;
    }
  }

  return buckets.map(({ month, inflow, outflow }) => ({ month, inflow, outflow }));
}
