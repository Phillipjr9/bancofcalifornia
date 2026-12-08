import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "./dbSync";
import { resolveCustomerIdentity, customerIdentityTokens } from "./activeCustomer";

/**
 * Access holds are set by an administrator on the customer record
 * (`banc-admin:customers-v2`). They are deliberately stored on the record rather than
 * in component state so the customer sees them on every device after hydration:
 *
 * - `status: "Restricted"`  → full sign-in block (already existed)
 * - `transferStatus: "Restricted"` → the customer can sign in and read their accounts,
 *   but every payment out of the bank is refused with the administrator's message.
 */
export type CustomerAccessRecord = {
  id?: string;
  name?: string;
  email?: string;
  username?: string;
  status?: string;
  transferStatus?: string;
  transferRestrictionReason?: string;
  transferRestrictedAt?: string;
  transferRestrictedBy?: string;
};

export type TransferRestriction = {
  /** True when an administrator has paused outgoing payments for this customer. */
  restricted: boolean;
  /** The administrator-authored message shown to the customer. */
  reason: string;
  since?: string;
  by?: string;
  /** Customer name the hold was recorded against, for the dashboard banner. */
  customerName?: string;
};

export const DEFAULT_TRANSFER_RESTRICTION_MESSAGE =
  "Outgoing payments are paused on this profile. Contact Client Services at 877-770-BANC (2262) to resume transfers.";

export const DEFAULT_TRANSFER_RESTRICTION_HELPER =
  "A Banc of California administrator paused outgoing transfers for this customer. Their balances stay visible and deposits and card purchases keep working.";

const CUSTOMERS_KEY = "banc-admin:customers-v2";

export function readCustomerDirectory(): CustomerAccessRecord[] {
  const list = getCachedStateValue<CustomerAccessRecord[]>(CUSTOMERS_KEY, []);
  return Array.isArray(list) ? list : [];
}

/**
 * Finds the customer record for the signed-in session.
 *
 * Records carry `id` for anything created since the Customer ID was introduced, but older
 * profiles exist and sign-in allowed email / username / display name, so this matches on
 * every identity form the sign-in screen accepts. A record with no identity at all is
 * never matched — otherwise a guest would inherit the first customer's holds.
 */
export function findCustomerAccessRecord(
  identity?: { id?: string; email?: string; username?: string; name?: string },
): CustomerAccessRecord | null {
  const target = identity ?? resolveCustomerIdentity();
  const tokens = new Set(customerIdentityTokens(target));
  if (tokens.size === 0) return null;

  const list = readCustomerDirectory();
  const byToken = (record: CustomerAccessRecord) => {
    const recTokens = customerIdentityTokens(record);
    return recTokens.some((token) => tokens.has(token));
  };

  // Prefer an exact Customer ID match — the only form that is guaranteed unique.
  const idMatch = target.id
    ? list.find((c) => c.id && c.id.trim().toLowerCase() === target.id!.trim().toLowerCase())
    : undefined;
  return idMatch ?? list.find(byToken) ?? null;
}

/** Decides whether a customer record is under a transfer hold. */
export function transferRestrictionForRecord(record: CustomerAccessRecord | null): TransferRestriction {
  if (!record) return { restricted: false, reason: "" };
  const restricted = (record.transferStatus ?? "").trim().toLowerCase() === "restricted";
  if (!restricted) return { restricted: false, reason: "" };
  return {
    restricted: true,
    reason: record.transferRestrictionReason?.trim() || DEFAULT_TRANSFER_RESTRICTION_MESSAGE,
    since: record.transferRestrictedAt,
    by: record.transferRestrictedBy,
    customerName: record.name,
  };
}

/** The transfer hold for the signed-in customer (empty when unrestricted or signed out). */
export function getActiveTransferRestriction(): TransferRestriction {
  return transferRestrictionForRecord(findCustomerAccessRecord());
}

export function transferRestrictionMessage(restriction: TransferRestriction): string {
  return restriction.reason || DEFAULT_TRANSFER_RESTRICTION_MESSAGE;
}

/**
 * Administration side: applies or clears a transfer hold on a customer record and writes
 * it through to local storage and the shared database so the customer sees it immediately.
 */
export function applyTransferRestriction(
  customerId: string,
  restricted: boolean,
  reason: string,
  adminName: string,
): { ok: boolean; error?: string; record?: CustomerAccessRecord } {
  const list = readCustomerDirectory();
  const record = list.find((c) => c.id === customerId);
  if (!record) return { ok: false, error: "Customer not found." };

  const trimmedReason = reason.trim();
  if (restricted && !trimmedReason) {
    return { ok: false, error: "Enter the message the customer should see when they try to transfer." };
  }

  const updated: CustomerAccessRecord[] = list.map((c) =>
    c.id === customerId
      ? {
          ...c,
          transferStatus: restricted ? "Restricted" : "Active",
          transferRestrictionReason: restricted ? trimmedReason : undefined,
          transferRestrictedAt: restricted ? new Date().toISOString().slice(0, 10) : undefined,
          transferRestrictedBy: restricted ? adminName : undefined,
        }
      : c,
  );

  setCachedStateValue(CUSTOMERS_KEY, updated);
  syncKeyToDatabase(CUSTOMERS_KEY, updated);
  return { ok: true, record: updated.find((c) => c.id === customerId) };
}

/**
 * Every screen that can start a payment consults this before touching balances. The modal
 * is disabled up front, but a hold applied in another tab (or a stale component) must
 * still not be able to move money.
 */
export function blockedTransferError(kind: "payment" | "deposit" = "payment"): string | null {
  const restriction = getActiveTransferRestriction();
  if (!restriction.restricted) return null;
  if (kind === "deposit") return null; // incoming deposits are never blocked by a payment hold
  return transferRestrictionMessage(restriction);
}
