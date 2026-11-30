const SYNC_TIMEOUT_MS = 400;
const pendingTimers = new Map<string, number>();

function shouldUseApiSync(): boolean {
  // In local Vite dev, /api routes may be unavailable and can trigger overlay errors.
  // Opt in by setting localStorage key boc-enable-dev-api-sync=true.
  if (!import.meta.env.DEV) return true;
  try {
    return window.localStorage.getItem("boc-enable-dev-api-sync") === "true";
  } catch {
    return false;
  }
}

/**
 * Hydrates localStorage from Neon Postgres (/api/state) on initial load.
 * Silently no-ops in local dev when /api/state is unavailable.
 */
export async function hydrateFromDatabase(): Promise<boolean> {
  if (!shouldUseApiSync()) return false;
  try {
    const res = await fetch("/api/state", { headers: { Accept: "application/json" } });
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
  }
}

/**
 * Persists a key/value pair to Neon Postgres (/api/state) with light debouncing.
 */
export function syncKeyToDatabase(key: string, value: unknown): void {
  if (!shouldUseApiSync()) return;
  const existing = pendingTimers.get(key);
  if (existing) window.clearTimeout(existing);

  const timer = window.setTimeout(() => {
    pendingTimers.delete(key);
    fetch("/api/state", {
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
  if (!shouldUseApiSync()) return;
  fetch("/api/state", { method: "DELETE" }).catch(() => {
    /* ignore */
  });
}
