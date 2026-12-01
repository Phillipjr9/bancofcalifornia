import { resolveActiveCustomer } from "./activeCustomer";
import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "./dbSync";

type ActiveCustomer = {
  id?: string;
  email?: string;
  name?: string;
};

type TransferPinStore = Record<string, string>;

const TRANSFER_PIN_KEY = "boc-transfer-pin-v1";
const JANE_DEFAULT_PIN = "1988";

function isJaneCustomer(customer: ActiveCustomer): boolean {
  const id = customer.id?.trim().toLowerCase();
  const email = customer.email?.trim().toLowerCase();
  const name = customer.name?.trim().toLowerCase();
  return (
    id === "cus-1001" ||
    email === "oldpink82@gmail.com" ||
    name === "jane farell"
  );
}

function readActiveCustomer(): ActiveCustomer {
  const resolved = resolveActiveCustomer();
  if (resolved.id || resolved.email || resolved.name !== "Account Holder") {
    return resolved;
  }
  return {};
}

function customerKey(customer: ActiveCustomer): string {
  if (customer.id?.trim()) return `id:${customer.id.trim().toLowerCase()}`;
  if (customer.email?.trim()) return `email:${customer.email.trim().toLowerCase()}`;
  if (customer.name?.trim()) return `name:${customer.name.trim().toLowerCase()}`;
  return "guest:default";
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
  const key = customerKey(active);
  const store = readStore();
  const existing = store[key];
  if (existing) return existing;

  if (isJaneCustomer(active)) {
    store[key] = JANE_DEFAULT_PIN;
    try {
      writeStore(store);
    } catch {
      /* ignore storage write failures and still provide the default in-memory */
    }
    return JANE_DEFAULT_PIN;
  }

  return null;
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
    const store = readStore();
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
    const store = readStore();
    store[key] = normalizedNext;
    writeStore(store);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save your transfer PIN on this device." };
  }
}

export { TRANSFER_PIN_KEY };