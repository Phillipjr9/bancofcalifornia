import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "./dbSync";
import { customerIdentityTokens } from "./activeCustomer";
import { EXTERNAL_ACCOUNTS_KEY } from "./externalAccounts";
import { SECURE_MESSAGES_KEY } from "../components/dashboard/MessagesDrawer";

/**
 * Removing a customer has to take everything that belongs to them, otherwise the profile
 * disappears but their accounts, cards, links and support thread stay behind forever.
 *
 * Returns a per-table summary so the console can show exactly what was removed instead of a
 * vague "customer deleted".
 */
export type CustomerRemovalPlan = {
  name: string;
  customerId: string;
  accounts: number;
  transactions: number;
  cards: number;
  externalLinks: number;
  messages: number;
  transferPin: boolean;
  /** Account ids that will be removed — the ledger is pruned against these. */
  accountIds: string[];
};

type RemovalInput = {
  id: string;
  name: string;
  email?: string;
  username?: string;
};

export const CUSTOMERS_KEY = "banc-admin:customers-v2";
export const ACCOUNTS_KEY = "boc-accounts-v2";
export const TRANSACTIONS_KEY = "boc-transactions-v2";
export const CARDS_KEY = "banc-admin:cards-v2";
export const TRANSFER_PINS_KEY = "boc-transfer-pin-v1";
export const ACTIVE_CUSTOMER_KEY = "boc-active-customer";

function tokensFor(customer: RemovalInput): Set<string> {
  return new Set(customerIdentityTokens(customer));
}

/**
 * PIN entries are keyed `id:<id>`, `email:<address>`, `username:<name>` or `name:<name>`
 * (see transferPin.ts), so the prefix has to come off before comparing identities.
 */
function pinKeyBelongsTo(key: string, tokens: Set<string>): boolean {
  const bare = key.trim().toLowerCase().replace(/^(id|email|username|name):/, "");
  if (!bare || bare === "guest:default") return false;
  return tokens.has(bare);
}

/** Works out what a delete would remove, without changing anything. */
export function planCustomerRemoval(customer: RemovalInput): CustomerRemovalPlan {
  const tokens = tokensFor(customer);
  const owns = (value?: string) => Boolean(value && tokens.has(value.trim().toLowerCase()));

  const accounts = getCachedStateValue<any[]>(ACCOUNTS_KEY, []);
  const ownedAccounts = (Array.isArray(accounts) ? accounts : []).filter(
    (a) =>
      owns(a?.customerId) ||
      owns(a?.ownerEmail) ||
      owns(a?.entityName) ||
      // Some legacy rows only carried the customer name in the subtitle ("Name · Banc of California")
      (typeof a?.subtitle === "string" && owns(a.subtitle.split("·")[0]?.trim())),
  );
  const accountIds = ownedAccounts.map((a) => String(a.id));

  const transactions = getCachedStateValue<any[]>(TRANSACTIONS_KEY, []);
  const ownedTx = (Array.isArray(transactions) ? transactions : []).filter((t) =>
    accountIds.includes(String(t?.accountId)),
  );

  const cards = getCachedStateValue<any[]>(CARDS_KEY, []);
  const ownedCards = (Array.isArray(cards) ? cards : []).filter((c) => owns(c?.customerId));

  const links = getCachedStateValue<any[]>(EXTERNAL_ACCOUNTS_KEY, []);
  const ownedLinks = (Array.isArray(links) ? links : []).filter(
    (l) => owns(l?.customerId) || owns(l?.customerEmail) || owns(l?.accountHolder),
  );

  const messages = getCachedStateValue<any[]>(SECURE_MESSAGES_KEY, []);
  const ownedMessages = (Array.isArray(messages) ? messages : []).filter((m) => {
    const raw = String(m?.customerId ?? "").toLowerCase();
    return raw.startsWith("email:") ? owns(raw.slice(6)) : owns(raw) || owns(m?.customerName);
  });

  const pins = getCachedStateValue<Record<string, unknown>>(TRANSFER_PINS_KEY, {});
  const hasPin = Boolean(pins) && Object.keys(pins).some((key) => pinKeyBelongsTo(key, tokens));

  return {
    name: customer.name,
    customerId: customer.id,
    accounts: ownedAccounts.length,
    transactions: ownedTx.length,
    cards: ownedCards.length,
    externalLinks: ownedLinks.length,
    messages: ownedMessages.length,
    transferPin: hasPin,
    accountIds,
  };
}

/** Removes the customer and every record that belongs to them. */
export function removeCustomer(customer: RemovalInput): CustomerRemovalPlan {
  const plan = planCustomerRemoval(customer);
  const tokens = tokensFor(customer);
  const owns = (value?: string) => Boolean(value && tokens.has(value.trim().toLowerCase()));

  const customers = getCachedStateValue<any[]>(CUSTOMERS_KEY, []);
  const nextCustomers = (Array.isArray(customers) ? customers : []).filter((c) => c?.id !== customer.id);
  setCachedStateValue(CUSTOMERS_KEY, nextCustomers);
  syncKeyToDatabase(CUSTOMERS_KEY, nextCustomers);

  const accounts = getCachedStateValue<any[]>(ACCOUNTS_KEY, []);
  const nextAccounts = (Array.isArray(accounts) ? accounts : []).filter(
    (a) => !plan.accountIds.includes(String(a.id)),
  );
  setCachedStateValue(ACCOUNTS_KEY, nextAccounts);
  syncKeyToDatabase(ACCOUNTS_KEY, nextAccounts);

  const transactions = getCachedStateValue<any[]>(TRANSACTIONS_KEY, []);
  const nextTx = (Array.isArray(transactions) ? transactions : []).filter(
    (t) => !plan.accountIds.includes(String(t?.accountId)),
  );
  setCachedStateValue(TRANSACTIONS_KEY, nextTx);
  syncKeyToDatabase(TRANSACTIONS_KEY, nextTx);

  const cards = getCachedStateValue<any[]>(CARDS_KEY, []);
  const nextCards = (Array.isArray(cards) ? cards : []).filter((c) => !owns(c?.customerId));
  setCachedStateValue(CARDS_KEY, nextCards);
  syncKeyToDatabase(CARDS_KEY, nextCards);

  const links = getCachedStateValue<any[]>(EXTERNAL_ACCOUNTS_KEY, []);
  const nextLinks = (Array.isArray(links) ? links : []).filter(
    (l) => !(owns(l?.customerId) || owns(l?.customerEmail) || owns(l?.accountHolder)),
  );
  setCachedStateValue(EXTERNAL_ACCOUNTS_KEY, nextLinks);
  syncKeyToDatabase(EXTERNAL_ACCOUNTS_KEY, nextLinks);

  const messages = getCachedStateValue<any[]>(SECURE_MESSAGES_KEY, []);
  const nextMessages = (Array.isArray(messages) ? messages : []).filter((m) => {
    const raw = String(m?.customerId ?? "").toLowerCase();
    const owned = raw.startsWith("email:") ? owns(raw.slice(6)) : owns(raw) || owns(m?.customerName);
    return !owned;
  });
  setCachedStateValue(SECURE_MESSAGES_KEY, nextMessages);
  syncKeyToDatabase(SECURE_MESSAGES_KEY, nextMessages);

  const pins = getCachedStateValue<Record<string, unknown>>(TRANSFER_PINS_KEY, {});
  if (pins && typeof pins === "object") {
    const nextPins = Object.fromEntries(
      Object.entries(pins).filter(([key]) => !pinKeyBelongsTo(key, tokens)),
    );
    setCachedStateValue(TRANSFER_PINS_KEY, nextPins);
    syncKeyToDatabase(TRANSFER_PINS_KEY, nextPins);
  }

  // If the deleted profile is the one signed in on this device, end that session too.
  try {
    const rawSession = window.localStorage.getItem(ACTIVE_CUSTOMER_KEY);
    if (rawSession) {
      const session = JSON.parse(rawSession) as { id?: string; email?: string; name?: string };
      if (
        (session.id && session.id === customer.id) ||
        (session.email && owns(session.email)) ||
        (session.name && owns(session.name))
      ) {
        window.localStorage.removeItem(ACTIVE_CUSTOMER_KEY);
      }
    }
  } catch {
    /* ignore */
  }
  // Sign-in compares against the cached copy of the key, not localStorage itself.
  const cachedSession = getCachedStateValue<{ id?: string; email?: string; name?: string } | null>(
    ACTIVE_CUSTOMER_KEY,
    null,
  );
  if (
    cachedSession &&
    ((cachedSession.id && cachedSession.id === customer.id) ||
      (cachedSession.email && owns(cachedSession.email)) ||
      (cachedSession.name && owns(cachedSession.name)))
  ) {
    setCachedStateValue(ACTIVE_CUSTOMER_KEY, null);
    syncKeyToDatabase(ACTIVE_CUSTOMER_KEY, null);
  }

  return plan;
}

export function describeRemoval(plan: CustomerRemovalPlan): string {
  const parts = [
    `${plan.accounts} account${plan.accounts === 1 ? "" : "s"}`,
    `${plan.transactions} transaction${plan.transactions === 1 ? "" : "s"}`,
    `${plan.cards} card${plan.cards === 1 ? "" : "s"}`,
    `${plan.externalLinks} external link${plan.externalLinks === 1 ? "" : "s"}`,
    `${plan.messages} support message${plan.messages === 1 ? "" : "s"}`,
  ];
  if (plan.transferPin) parts.push("transfer PIN");
  return parts.join(", ");
}
