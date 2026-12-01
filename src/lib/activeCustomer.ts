import { getCachedStateValue } from "./dbSync";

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
 * 2. When a new device opens `#/dashboard` before setting `boc-active-customer` (or in private browsing), falls back to the sole/primary customer in `banc-admin:customers-v2` or `entityName` on `boc-accounts-v2`.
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

  const accounts = getCachedStateValue<{ entityName?: string }[]>("boc-accounts-v2", []);
  const firstNamedAccount = Array.isArray(accounts)
    ? accounts.find((a) => typeof a?.entityName === "string" && a.entityName.trim().length > 0)
    : undefined;
  if (firstNamedAccount?.entityName) {
    const entityLower = firstNamedAccount.entityName.trim().toLowerCase();
    const matchedByEntity = Array.isArray(customers)
      ? customers.find((c) => c.name?.trim().toLowerCase() === entityLower)
      : undefined;
    if (matchedByEntity?.name) {
      return {
        id: matchedByEntity.id,
        name: matchedByEntity.name,
        email: matchedByEntity.email,
        phone: matchedByEntity.phone,
        city: matchedByEntity.city,
        username: matchedByEntity.username,
        segment: matchedByEntity.segment,
      };
    }
    return { name: firstNamedAccount.entityName.trim() };
  }

  return { name: "Account Holder" };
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

