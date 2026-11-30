/* Fictional operations data for the Admin Console demo.
   All customers, balances, and events below are illustrative only. */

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

export const SUPER_ADMIN_CREDENTIALS = {
  username: "superadmin",
  email: "a.mercer@bancofcal.com",
  password: "BancAdmin2026!",
};

export const ADMIN_STAFF: AdminStaff[] = [
  { id: "STF-01", name: "Alex Mercer", role: "System Admin", email: "a.mercer@bancofcal.com", branch: "HQ · Santa Ana", lastActive: "Now", status: "Online", username: SUPER_ADMIN_CREDENTIALS.username, password: SUPER_ADMIN_CREDENTIALS.password },
];

export const DEPOSIT_TREND = [
  { month: "Mar", deposits: 8.92, customers: 11240 },
  { month: "Apr", deposits: 9.01, customers: 11405 },
  { month: "May", deposits: 8.87, customers: 11512 },
  { month: "Jun", deposits: 9.14, customers: 11680 },
  { month: "Jul", deposits: 9.28, customers: 11844 },
  { month: "Aug", deposits: 9.22, customers: 11930 },
  { month: "Sep", deposits: 9.41, customers: 12065 },
  { month: "Oct", deposits: 9.55, customers: 12190 },
  { month: "Nov", deposits: 9.49, customers: 12271 },
  { month: "Dec", deposits: 9.66, customers: 12358 },
  { month: "Jan", deposits: 9.74, customers: 12412 },
  { month: "Feb", deposits: 9.84, customers: 12486 },
];

export const WEEKLY_VOLUME = [
  { day: "Thu", count: 7840, volume: 5.9 },
  { day: "Fri", count: 8215, volume: 6.4 },
  { day: "Sat", count: 3120, volume: 1.8 },
  { day: "Sun", count: 2680, volume: 1.5 },
  { day: "Mon", count: 8940, volume: 7.1 },
  { day: "Tue", count: 8560, volume: 6.7 },
  { day: "Wed", count: 8412, volume: 6.2 },
];

export type AuditEntry = {
  id: string;
  time: string;
  actor: string;
  action: string;
  detail: string;
  severity: "info" | "warning" | "critical";
};

export const SEED_AUDIT: AuditEntry[] = [
  { id: "AUD-9006", time: "Today · 9:41 AM", actor: "System", action: "Nightly sweep completed", detail: "Business Checking excess balances swept to Commercial Money Market for 214 accounts.", severity: "info" },
  { id: "AUD-9005", time: "Today · 9:12 AM", actor: "Dana Whitmore", action: "KYC review opened", detail: "Cedar Point Logistics (CUS-1008) flagged for periodic compliance review.", severity: "warning" },
  { id: "AUD-9004", time: "Today · 8:58 AM", actor: "Elena Morales", action: "Rate sheet viewed", detail: "Retail deposit rate sheet opened from Orange County Commercial Center.", severity: "info" },
  { id: "AUD-9003", time: "Yesterday · 4:47 PM", actor: "Marcus Holloway", action: "Wire released", detail: "Fedwire $182,400 to Pacific Freight Systems approved under dual control.", severity: "info" },
  { id: "AUD-9002", time: "Yesterday · 3:15 PM", actor: "System", action: "Failed login threshold", detail: "5 failed sign-in attempts detected for one business user ID. Account challenge issued.", severity: "critical" },
  { id: "AUD-9001", time: "Yesterday · 11:02 AM", actor: "Sam Ortiz", action: "Card replacement issued", detail: "Replacement debit card ordered for account ending 4821 (expedited shipping).", severity: "info" },
];

export const SYSTEM_STATUS = [
  { name: "Core banking API", status: "Operational", uptime: "99.99%" },
  { name: "Card authorization network", status: "Operational", uptime: "99.97%" },
  { name: "ACH & wire processing", status: "Operational", uptime: "99.95%" },
  { name: "Mobile app services", status: "Degraded", uptime: "98.20%" },
  { name: "Statement generation", status: "Operational", uptime: "99.90%" },
];
