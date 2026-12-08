/* Operations types and bootstrap configuration for the Admin Console.
   All customers, accounts, and ledger events are created via Sign-Up or Admin Console. */

export type AdminCustomer = {
  id: string;
  name: string;
  segment: "Personal" | "Business" | "Private";
  email: string;
  phone: string;
  city: string;
  since: string;
  accounts: number;
  balance: number;
  kyc: "Verified" | "Pending" | "Review";
  status: "Active" | "Restricted";
  /** Administrator hold on outgoing payments; the account itself stays accessible. */
  transferStatus?: "Active" | "Restricted";
  /** Message shown to the customer wherever they try to send money. */
  transferRestrictionReason?: string;
  transferRestrictedAt?: string;
  transferRestrictedBy?: string;
  username?: string;
  password?: string;
};

export const ADMIN_CUSTOMERS: AdminCustomer[] = [];

export type AdminStaff = {
  id: string;
  name: string;
  role: "System Admin" | "Operations Manager" | "Compliance Officer" | "Branch Manager" | "Support Specialist";
  email: string;
  branch: string;
  lastActive: string;
  status: "Online" | "Away" | "Offline";
  permissions?: string[];
  username?: string;
  password?: string;
};

/**
 * Bootstrap administrator profile.
 *
 * Deliberately carries **no password**: a credential compiled into the bundle is readable by
 * anyone who opens devtools. The first person to reach the console claims this profile by
 * choosing a password (see lib/adminAuth.ts), which is stored in the app's own state rather
 * than in the shipped JavaScript.
 */
export const BOOTSTRAP_ADMIN = {
  username: "superadmin",
  email: "admin@bancofcal.com",
};

export const ADMIN_STAFF: AdminStaff[] = [
  {
    id: "STF-01",
    name: "System Administrator",
    role: "System Admin",
    email: BOOTSTRAP_ADMIN.email,
    branch: "Operations HQ",
    lastActive: "Now",
    status: "Online",
    username: BOOTSTRAP_ADMIN.username,
  },
];

export const DEPOSIT_TREND: { month: string; deposits: number; customers: number }[] = [];

export const WEEKLY_VOLUME: { day: string; count: number; volume: number }[] = [];

export type AuditEntry = {
  id: string;
  time: string;
  actor: string;
  action: string;
  detail: string;
  severity: "info" | "warning" | "critical";
};

export const SEED_AUDIT: AuditEntry[] = [];

export const SYSTEM_STATUS = [
  { name: "Core banking API", status: "Operational", uptime: "99.99%" },
  { name: "Card authorization network", status: "Operational", uptime: "99.97%" },
  { name: "ACH & wire processing", status: "Operational", uptime: "99.95%" },
  { name: "Mobile banking services", status: "Operational", uptime: "99.95%" },
  { name: "Statement generation", status: "Operational", uptime: "99.90%" },
];
