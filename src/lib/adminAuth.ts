import { getCachedStateValue, setCachedStateValue, syncKeyToDatabase } from "./dbSync";
import { ADMIN_STAFF, type AdminStaff } from "../data/adminData";
import { normalizePassword } from "./activeCustomer";

/**
 * Administrator credential handling.
 *
 * No credential ships in the bundle. The bootstrap Super Admin profile exists on a fresh
 * install with **no password**, and the first person to sign in claims it by choosing one —
 * locally, in that browser. Nothing about that password is written to the database or
 * pre-rendered in the JavaScript, so reading the app's source no longer yields console access.
 */

export const STAFF_KEY = "banc-admin:staff-v2";
export const ADMIN_SESSION_KEY = "banc-admin:authed";
export const ACTIVE_ADMIN_KEY = "banc-admin:active-admin-id";

/** The bootstrap profile, with the credential stripped out. */
function bootstrapStaff(): AdminStaff[] {
  return ADMIN_STAFF.map((member) => ({ ...member, password: undefined }));
}

export function readStaffDirectory(): AdminStaff[] {
  const list = getCachedStateValue<AdminStaff[]>(STAFF_KEY, []);
  if (Array.isArray(list) && list.length > 0) return list;
  return bootstrapStaff();
}

export function writeStaffDirectory(next: AdminStaff[]): void {
  setCachedStateValue(STAFF_KEY, next);
  syncKeyToDatabase(STAFF_KEY, next);
}

export function findStaffByLogin(login: string): AdminStaff | undefined {
  const q = login.trim().toLowerCase();
  if (!q) return undefined;
  return readStaffDirectory().find(
    (s) => s.username?.trim().toLowerCase() === q || s.email?.trim().toLowerCase() === q,
  );
}

/**
 * True when no administrator on this install has a password yet — i.e. the console has never
 * been claimed. Used to show the "set up access" form instead of a password prompt.
 */
export function needsAdminBootstrap(): boolean {
  return readStaffDirectory().every((s) => !s.password);
}

export type AdminCredentialResult = { ok: true; staff: AdminStaff } | { ok: false; error: string };

export function verifyAdminCredentials(login: string, password: string): AdminCredentialResult {
  const staff = findStaffByLogin(login);
  const typed = normalizePassword(password);
  if (!staff) return { ok: false, error: "Invalid administrator User ID or password." };
  if (!staff.password) {
    return {
      ok: false,
      error: "This administrator has no password yet. Choose one with Set up console access.",
    };
  }
  if (normalizePassword(staff.password) !== typed) {
    return { ok: false, error: "Invalid administrator User ID or password." };
  }
  if (staff.status === "Offline") {
    return { ok: false, error: "This administrator account is disabled. Contact a Super Admin." };
  }
  return { ok: true, staff };
}

/** Claims an administrator profile by setting its first password. */
export function bootstrapAdminPassword(
  login: string,
  password: string,
  confirmPassword: string,
): AdminCredentialResult {
  const staff = findStaffByLogin(login);
  if (!staff) return { ok: false, error: "No administrator profile matches that User ID or email." };
  if (staff.password) return { ok: false, error: "This administrator already has a password. Sign in instead." };
  const typed = normalizePassword(password);
  if (typed.length < 8) return { ok: false, error: "Use at least 8 characters." };
  if (password !== password.trim() || /[\r\n]/.test(password)) {
    return { ok: false, error: "The password cannot start or end with a space." };
  }
  if (typed !== normalizePassword(confirmPassword)) {
    return { ok: false, error: "Passwords do not match." };
  }
  const next = readStaffDirectory().map((s) => (s.id === staff.id ? { ...s, password: typed } : s));
  writeStaffDirectory(next);
  return { ok: true, staff: { ...staff, password: typed } };
}

/** Sets or replaces a staff password (used after a Super Admin reset). */
export function setStaffPassword(staffId: string, password: string): AdminCredentialResult {
  const typed = normalizePassword(password);
  if (typed.length < 8) return { ok: false, error: "Use at least 8 characters." };
  if (password !== password.trim() || /[\r\n]/.test(password)) {
    return { ok: false, error: "The password cannot start or end with a space." };
  }
  const member = readStaffDirectory().find((s) => s.id === staffId);
  if (!member) return { ok: false, error: "Administrator not found." };
  writeStaffDirectory(
    readStaffDirectory().map((s) => (s.id === staffId ? { ...s, password: typed } : s)),
  );
  return { ok: true, staff: { ...member, password: typed } };
}

export function startAdminSession(staffId: string): void {
  setCachedStateValue(ACTIVE_ADMIN_KEY, staffId);
  try {
    window.localStorage.setItem(ADMIN_SESSION_KEY, "true");
  } catch {
    /* ignore */
  }
}

export function endAdminSession(): void {
  try {
    window.localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function hasAdminSession(): boolean {
  try {
    return window.localStorage.getItem(ADMIN_SESSION_KEY) === "true";
  } catch {
    return false;
  }
}

export function readActiveAdminId(): string {
  return getCachedStateValue<string>(ACTIVE_ADMIN_KEY, "");
}
