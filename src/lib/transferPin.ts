import { customerIdentityTokens, resolveCustomerIdentity } from "./activeCustomer";
import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "./dbSync";

type ActiveCustomer = {
  id?: string;
  email?: string;
  username?: string;
  name?: string;
};

type TransferPinStore = Record<string, string>;

const TRANSFER_PIN_KEY = "boc-transfer-pin-v1";

function readActiveCustomer(): ActiveCustomer {
  // Shared identity resolution: falls back to the stored session when the customer
  // directory has not hydrated yet, so a PIN created in that window is not orphaned.
  const resolved = resolveCustomerIdentity();
  if (resolved.id || resolved.email || resolved.username || resolved.name) {
    return resolved;
  }
  return {};
}

function customerKey(customer: ActiveCustomer): string {
  if (customer.id?.trim()) return `id:${customer.id.trim().toLowerCase()}`;
  if (customer.email?.trim()) return `email:${customer.email.trim().toLowerCase()}`;
  if (customer.username?.trim()) return `username:${customer.username.trim().toLowerCase()}`;
  if (customer.name?.trim()) return `name:${customer.name.trim().toLowerCase()}`;
  return "guest:default";
}

/**
 * Finds the PIN entry for the active customer across every key form. A PIN created
 * before the directory resolved an id is stored under a name/email key; without this
 * lookup the customer is asked to create a new PIN every time the session shape changes.
 */
function findPinEntry(store: TransferPinStore, customer: ActiveCustomer): { key: string; pin: string } | null {
  const direct = customerKey(customer);
  if (store[direct]) return { key: direct, pin: store[direct] };

  // Never let a strong key (id / email / username) be claimed through a display name —
  // two customers can share one. Only legacy `name:` entries may match on the name,
  // and they are re-keyed onto the canonical key as soon as they are read.
  const tokens = new Set(customerIdentityTokens(customer, { includeName: false }));
  const legacyName = customer.name?.trim().toLowerCase();
  let nameMatch: { key: string; pin: string } | null = null;
  for (const [key, pin] of Object.entries(store)) {
    if (!pin || key === "guest:default") continue;
    const value = key.slice(key.indexOf(":") + 1).trim().toLowerCase();
    if (value && tokens.has(value)) return { key, pin };
    if (!nameMatch && key.startsWith("name:") && legacyName && legacyName !== "account holder" && value === legacyName) {
      nameMatch = { key, pin };
    }
  }
  return nameMatch;
}

/** Re-keys a legacy PIN entry onto the customer's canonical key (id, then email). */
function migratePinEntry(store: TransferPinStore, customer: ActiveCustomer): TransferPinStore {
  const found = findPinEntry(store, customer);
  if (!found) return store;
  const canonical = customerKey(customer);
  if (found.key === canonical || canonical === "guest:default") return store;
  const next = { ...store, [canonical]: found.pin };
  delete next[found.key];
  return next;
}

function readStore(): TransferPinStore {
  const parsed = getCachedStateValue<TransferPinStore>(TRANSFER_PIN_KEY, {});
  return parsed && typeof parsed === "object" ? { ...parsed } : {};
}

function writeStore(store: TransferPinStore): void {
  setCachedStateValue(TRANSFER_PIN_KEY, store);
  syncKeyToDatabase(TRANSFER_PIN_KEY, store);
}

export function getTransferPinForActiveCustomer(): string | null {
  const active = readActiveCustomer();
  const store = readStore();
  const found = findPinEntry(store, active);
  if (!found) return null;
  if (customerKey(active) !== found.key && customerKey(active) !== "guest:default") {
    writeStore(migratePinEntry(store, active));
  }
  return found.pin;
}

export function hasTransferPinForActiveCustomer(): boolean {
  return Boolean(getTransferPinForActiveCustomer());
}

export function verifyTransferPinForActiveCustomer(pin: string): boolean {
  const saved = getTransferPinForActiveCustomer();
  if (!saved) return false;
  return pin.trim() === saved;
}

export function setInitialTransferPinForActiveCustomer(nextPin: string): {
  ok: boolean;
  error?: string;
} {
  const normalizedNext = nextPin.trim();

  if (!/^\d{4}$/.test(normalizedNext)) {
    return { ok: false, error: "Transfer PIN must be exactly 4 digits." };
  }
  if (hasTransferPinForActiveCustomer()) {
    return { ok: false, error: "Transfer PIN already exists for this profile." };
  }

  try {
    const active = readActiveCustomer();
    const key = customerKey(active);
    const store = migratePinEntry(readStore(), active);
    store[key] = normalizedNext;
    writeStore(store);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save your transfer PIN on this device." };
  }
}

export function updateTransferPinForActiveCustomer(currentPin: string, nextPin: string): {
  ok: boolean;
  error?: string;
} {
  const normalizedCurrent = currentPin.trim();
  const normalizedNext = nextPin.trim();

  if (!/^\d{4}$/.test(normalizedNext)) {
    return { ok: false, error: "Transfer PIN must be exactly 4 digits." };
  }
  if (!hasTransferPinForActiveCustomer()) {
    return {
      ok: false,
      error: "No transfer PIN is set yet. Complete your first transfer to create one.",
    };
  }
  if (!verifyTransferPinForActiveCustomer(normalizedCurrent)) {
    return { ok: false, error: "Current transfer PIN is incorrect." };
  }

  try {
    const active = readActiveCustomer();
    const key = customerKey(active);
    const store = migratePinEntry(readStore(), active);
    store[key] = normalizedNext;
    writeStore(store);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save your transfer PIN on this device." };
  }
}

export { TRANSFER_PIN_KEY };
