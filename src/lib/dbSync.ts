const SYNC_TIMEOUT_MS = 400;
const pendingTimers = new Map<string, number>();
const memoryStateStore = new Map<string, unknown>();
let hydrationAttempted = false;

export function hasHydrationAttempted(): boolean {
  return hydrationAttempted;
}

/**
 * Safely writes serialized JSON to localStorage while always keeping an in-memory copy
 * so oversized ledgers (e.g. 10,000+ transactions exceeding Safari/Chrome 5 MB localStorage quota)
 * never throw QuotaExceededError or abort database hydration.
 */
export function setCachedStateValue(key: string, value: unknown): boolean {
  memoryStateStore.set(key, value);
  const serialized = JSON.stringify(value);
  try {
    if (window.localStorage.getItem(key) !== serialized) {
      window.localStorage.setItem(key, serialized);
      return true;
    }
    return false;
  } catch {
    // QuotaExceededError or storage restricted — memoryStateStore retains the full value
    return true;
  }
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
    return parsed;
  } catch {
    return fallback;
  }
}

export function removeCachedStateValue(key: string): void {
  memoryStateStore.delete(key);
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
 * Hydrates localStorage from Neon Postgres (/api/state) on initial load.
 * Silently no-ops in local dev when /api/state is unavailable.
 */
export async function hydrateFromDatabase(): Promise<boolean> {
  const apiUrl = getStateApiUrl();
  if (!apiUrl) {
    hydrationAttempted = true;
    return false;
  }
  try {
    const res = await fetch(apiUrl, { headers: { Accept: "application/json" } });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean; data?: Record<string, unknown> };
    if (!json.ok || !json.data) return false;
    let updated = false;
    for (const [key, value] of Object.entries(json.data)) {
      if (value !== null && value !== undefined) {
        if (key === "boc-linked-external-accounts-v1" && Array.isArray(value)) {
          try {
            const localRaw = window.localStorage.getItem(key);
            const localParsed = localRaw ? (JSON.parse(localRaw) as { id?: string }[]) : [];
            if (Array.isArray(localParsed) && localParsed.length > 0 && value.length === 0) {
              // Preserve existing browser-linked external accounts and sync them up to the database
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
              // Merge local + remote by id, preserving Revoked while upgrading any Pending Verification to Active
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
    }
    if (updated) {
      window.dispatchEvent(new Event("boc-db-hydrated"));
    }
    return true;
  } catch {
    return false;
  } finally {
    hydrationAttempted = true;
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

  const timer = window.setTimeout(() => {
    pendingTimers.delete(key);
    fetch(apiUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    }).catch(() => {
      /* Offline or local dev without API — localStorage remains source of truth */
    });
  }, SYNC_TIMEOUT_MS);

  pendingTimers.set(key, timer);
}

/**
 * Clears all persisted app state in Neon Postgres (/api/state).
 */
export function clearDatabaseState(): void {
  memoryStateStore.clear();
  const apiUrl = getStateApiUrl();
  if (!apiUrl) return;
  fetch(apiUrl, { method: "DELETE" }).catch(() => {
    /* ignore */
  });
}
