const SYNC_TIMEOUT_MS = 400;
const MAX_LOCAL_STORAGE_CHARS = 1_500_000;
const pendingTimers = new Map<string, number>();
const pendingPayloads = new Map<string, string>();
const memoryStateStore = new Map<string, unknown>();
const memorySerializedStore = new Map<string, string>();
let hydrationAttempted = false;
let hydrationInFlight: Promise<boolean> | null = null;
let lastSyncError = false;

export function hasHydrationAttempted(): boolean {
  return hydrationAttempted;
}

export function hasPendingOrFailedSync(): boolean {
  return pendingTimers.size > 0 || lastSyncError;
}

/**
 * Safely writes serialized JSON to localStorage while always keeping an in-memory copy
 * so oversized ledgers (e.g. 10,000+ transactions exceeding Safari/Chrome 5 MB localStorage quota)
 * never throw QuotaExceededError or abort database hydration.
 */
export function setCachedStateValue(key: string, value: unknown): boolean {
  const serialized = JSON.stringify(value);
  const prevMem = memorySerializedStore.get(key);
  memoryStateStore.set(key, value);
  memorySerializedStore.set(key, serialized);

  if (serialized.length > MAX_LOCAL_STORAGE_CHARS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    return prevMem !== serialized;
  }

  let changed = prevMem !== undefined ? prevMem !== serialized : false;
  try {
    const prevStorage = window.localStorage.getItem(key);
    if (prevStorage !== serialized) {
      changed = true;
      window.localStorage.setItem(key, serialized);
    }
  } catch {
    // QuotaExceededError or storage restricted — evict any stale older snapshot so reload re-hydrates cleanly
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    if (prevMem === undefined) {
      changed = true;
    }
  }
  return changed;
}

/**
 * Reads state from the in-memory store first (guaranteeing oversized hydrated payloads are returned intact),
 * falling back to localStorage and then the caller's fallback.
 */
export function getCachedStateValue<T>(key: string, fallback: T): T {
  if (memoryStateStore.has(key)) {
    return memoryStateStore.get(key) as T;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    memoryStateStore.set(key, parsed);
    memorySerializedStore.set(key, raw);
    return parsed;
  } catch {
    return fallback;
  }
}

export function removeCachedStateValue(key: string): void {
  memoryStateStore.delete(key);
  memorySerializedStore.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function getStateApiUrl(): string | null {
  if (!import.meta.env.DEV) return "/api/state";

  // In local Vite dev, default to /api/state and let Vite proxy it to live API.
  // Override endpoint with localStorage boc-state-api-url, or disable with boc-disable-dev-api-sync=true.
  try {
    if (window.localStorage.getItem("boc-disable-dev-api-sync") === "true") return null;
    const custom = window.localStorage.getItem("boc-state-api-url")?.trim();
    return custom || "/api/state";
  } catch {
    return "/api/state";
  }
}

/**
 * Hydrates state from Neon Postgres (/api/state) on initial load, focus/visibility, and background poll.
 * Dedupes concurrent requests and skips keys that currently have local writes in flight.
 */
export async function hydrateFromDatabase(): Promise<boolean> {
  if (hydrationInFlight) return hydrationInFlight;

  hydrationInFlight = (async () => {
    const apiUrl = getStateApiUrl();
    if (!apiUrl) {
      hydrationAttempted = true;
      return false;
    }
    try {
      const res = await fetch(`${apiUrl}?t=${Date.now()}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return false;
      const json = (await res.json()) as { ok?: boolean; data?: Record<string, unknown> };
      if (!json.ok || !json.data) return false;
      lastSyncError = false;
      let updated = false;

      for (const [key, value] of Object.entries(json.data)) {
        if (value === null || value === undefined) continue;
        // Never overwrite a key that has an unsent debounced write queued on this device
        if (pendingTimers.has(key)) continue;

        if (key === "boc-linked-external-accounts-v1" && Array.isArray(value)) {
          try {
            const localParsed = getCachedStateValue<{ id?: string }[]>(key, []);
            if (Array.isArray(localParsed) && localParsed.length > 0 && value.length === 0) {
              const upgradedLocal = localParsed.map((item) => {
                if (!item || typeof item !== "object") return item;
                const rec = item as Record<string, unknown>;
                return { ...rec, status: rec.status === "Revoked" ? "Revoked" : "Active" };
              });
              setCachedStateValue(key, upgradedLocal);
              fetch(apiUrl, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ key, value: upgradedLocal }),
              }).catch(() => {});
              updated = true;
              continue;
            }
            if (Array.isArray(localParsed) && localParsed.length > 0 && value.length > 0) {
              const mergedMap = new Map<string, Record<string, unknown>>();
              for (const item of value as Record<string, unknown>[]) {
                if (item && typeof item.id === "string") {
                  mergedMap.set(item.id, {
                    ...item,
                    status: item.status === "Revoked" ? "Revoked" : "Active",
                  });
                }
              }
              let addedFromLocal = false;
              for (const item of localParsed as Record<string, unknown>[]) {
                if (item && typeof item.id === "string" && !mergedMap.has(item.id)) {
                  mergedMap.set(item.id, {
                    ...item,
                    status: item.status === "Revoked" ? "Revoked" : "Active",
                  });
                  addedFromLocal = true;
                }
              }
              const merged = Array.from(mergedMap.values());
              if (setCachedStateValue(key, merged)) {
                updated = true;
              }
              if (addedFromLocal) {
                fetch(apiUrl, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ key, value: merged }),
                }).catch(() => {});
              }
              continue;
            }
          } catch {
            /* fall through to standard hydration */
          }
        }

        if (setCachedStateValue(key, value)) {
          updated = true;
        }
      }

      if (updated) {
        window.dispatchEvent(new Event("boc-db-hydrated"));
      }
      return true;
    } catch {
      return false;
    } finally {
      hydrationAttempted = true;
      hydrationInFlight = null;
    }
  })();

  return hydrationInFlight;
}

function sendKeyNow(apiUrl: string, serializedBody: string, keepalive = false): void {
  fetch(apiUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: serializedBody,
    keepalive: keepalive && serializedBody.length < 60000,
  })
    .then((res) => {
      if (!res.ok) lastSyncError = true;
      else lastSyncError = false;
    })
    .catch(() => {
      lastSyncError = true;
    });
}

/**
 * Flushes all pending debounced writes immediately (e.g. before tab close or route switch).
 */
export function flushPendingDatabaseSyncs(): void {
  const apiUrl = getStateApiUrl();
  if (!apiUrl || pendingTimers.size === 0) return;
  for (const [key, timer] of pendingTimers.entries()) {
    window.clearTimeout(timer);
    pendingTimers.delete(key);
    const body = pendingPayloads.get(key);
    pendingPayloads.delete(key);
    if (body) {
      sendKeyNow(apiUrl, body, true);
    }
  }
}

/**
 * Persists a key/value pair to Neon Postgres (/api/state) with light debouncing.
 */
export function syncKeyToDatabase(key: string, value: unknown): void {
  const apiUrl = getStateApiUrl();
  if (!apiUrl) return;
  if (!hydrationAttempted) return;

  const existing = pendingTimers.get(key);
  if (existing) window.clearTimeout(existing);

  const serializedBody = JSON.stringify({ key, value });
  pendingPayloads.set(key, serializedBody);

  const timer = window.setTimeout(() => {
    pendingTimers.delete(key);
    pendingPayloads.delete(key);
    sendKeyNow(apiUrl, serializedBody, false);
  }, SYNC_TIMEOUT_MS);

  pendingTimers.set(key, timer);
}

/**
 * Clears all persisted app state in Neon Postgres (/api/state).
 */
export function clearDatabaseState(): void {
  for (const timer of pendingTimers.values()) {
    window.clearTimeout(timer);
  }
  pendingTimers.clear();
  pendingPayloads.clear();
  memoryStateStore.clear();
  memorySerializedStore.clear();
  const apiUrl = getStateApiUrl();
  if (!apiUrl) return;
  fetch(apiUrl, { method: "DELETE" }).catch(() => {
    /* ignore */
  });
}
