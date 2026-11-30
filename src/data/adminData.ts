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
};

export const ADMIN_CUSTOMERS: AdminCustomer[] = [
  {
    id: "CUS-1001",
    name: "Marina Solano",
    segment: "Private",
    email: "marina.solano@example.com",
    phone: "(949) 555-0119",
    city: "Newport Beach, CA",
    since: "Mar 2019",
    accounts: 4,
    balance: 88239.25,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1002",
    name: "Golden Coast Provisions LLC",
    segment: "Business",
    email: "ops@goldencoast.example",
    phone: "(949) 555-0142",
    city: "Santa Ana, CA",
    since: "Jun 2021",
    accounts: 5,
    balance: 821990.67,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1003",
    name: "Harbor & Vine Hospitality",
    segment: "Business",
    email: "finance@harborvine.example",
    phone: "(310) 555-0187",
    city: "Los Angeles, CA",
    since: "Jan 2020",
    accounts: 6,
    balance: 1240880.1,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1004",
    name: "James Whitfield",
    segment: "Personal",
    email: "j.whitfield@example.com",
    phone: "(714) 555-0163",
    city: "Irvine, CA",
    since: "Nov 2018",
    accounts: 3,
    balance: 46210.88,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1005",
    name: "Solstice Health Systems",
    segment: "Business",
    email: "treasury@solsticehealth.example",
    phone: "(858) 555-0121",
    city: "San Diego, CA",
    since: "Aug 2022",
    accounts: 8,
    balance: 3912750.0,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1006",
    name: "Priya Raman",
    segment: "Personal",
    email: "priya.raman@example.com",
    phone: "(628) 555-0175",
    city: "San Francisco, CA",
    since: "Feb 2023",
    accounts: 2,
    balance: 19840.32,
    kyc: "Pending",
    status: "Active",
  },
  {
    id: "CUS-1007",
    name: "Northgate Capital Partners",
    segment: "Private",
    email: "desk@northgatecapital.example",
    phone: "(213) 555-0193",
    city: "Los Angeles, CA",
    since: "Sep 2017",
    accounts: 11,
    balance: 12840500.75,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1008",
    name: "Cedar Point Logistics",
    segment: "Business",
    email: "ap@cedarpoint.example",
    phone: "(562) 555-0139",
    city: "Long Beach, CA",
    since: "May 2021",
    accounts: 4,
    balance: 684320.4,
    kyc: "Review",
    status: "Restricted",
  },
  {
    id: "CUS-1009",
    name: "Elena Vasquez",
    segment: "Personal",
    email: "elena.v@example.com",
    phone: "(949) 555-0107",
    city: "Laguna Niguel, CA",
    since: "Jul 2024",
    accounts: 2,
    balance: 31290.14,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1010",
    name: "BluePeak Software Inc.",
    segment: "Business",
    email: "ops@bluepeak.example",
    phone: "(408) 555-0154",
    city: "San Jose, CA",
    since: "Oct 2020",
    accounts: 7,
    balance: 2150960.22,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1011",
    name: "Tom & Ana Becker",
    segment: "Personal",
    email: "becker.family@example.com",
    phone: "(760) 555-0128",
    city: "Carlsbad, CA",
    since: "Dec 2019",
    accounts: 5,
    balance: 126540.9,
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "CUS-1012",
    name: "Marina Del Rey Medical Group",
    segment: "Business",
    email: "admin@mdrmedical.example",
    phone: "(424) 555-0111",
    city: "Marina del Rey, CA",
    since: "Apr 2022",
    accounts: 6,
    balance: 1930845.6,
    kyc: "Pending",
    status: "Active",
  },
];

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
  { id: "STF-02", name: "Elena Morales", role: "Branch Manager", email: "e.morales@bancofcal.com", branch: "Orange County CC", lastActive: "12 min ago", status: "Online", username: "e.morales", password: "BancStaff2026!" },
  { id: "STF-03", name: "Marcus Holloway", role: "Operations Manager", email: "m.holloway@bancofcal.com", branch: "Downtown LA", lastActive: "38 min ago", status: "Away", username: "m.holloway", password: "BancStaff2026!" },
  { id: "STF-04", name: "Dana Whitmore", role: "Compliance Officer", email: "d.whitmore@bancofcal.com", branch: "HQ · Santa Ana", lastActive: "1 hr ago", status: "Online", username: "d.whitmore", password: "BancStaff2026!" },
  { id: "STF-05", name: "Sam Ortiz", role: "Support Specialist", email: "s.ortiz@bancofcal.com", branch: "Client Care Center", lastActive: "3 hrs ago", status: "Offline", username: "s.ortiz", password: "BancStaff2026!" },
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
