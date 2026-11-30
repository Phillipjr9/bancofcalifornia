const SYNC_TIMEOUT_MS = 400;
const pendingTimers = new Map<string, number>();
let hydrationAttempted = false;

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
        const serialized = JSON.stringify(value);
        if (window.localStorage.getItem(key) !== serialized) {
          window.localStorage.setItem(key, serialized);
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
  const apiUrl = getStateApiUrl();
  if (!apiUrl) return;
  fetch(apiUrl, { method: "DELETE" }).catch(() => {
    /* ignore */
  });
}
