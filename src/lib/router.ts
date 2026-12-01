import { useEffect, useState } from "react";

export type AccountId =
  | "checking"
  | "savings"
  | "cd"
  | "mortgage"
  | "business-checking"
  | "business-savings"
  | "business-card"
  | "business-credit"
  | "commercial-loan"
  | (string & {});

export type DashboardSection = "overview" | AccountId | "payments" | "settings";

export type AdminSection =
  | "overview"
  | "customers"
  | "accounts"
  | "external-accounts"
  | "approvals"
  | "cards"
  | "rates"
  | "staff"
  | "audit";

export type RouteState =
  | { page: "home" }
  | { page: "signin"; portal?: "personal" | "business" }
  | { page: "open-account" }
  | { page: "locations" }
  | { page: "dashboard"; section: DashboardSection }
  | { page: "admin"; section: AdminSection };

const VALID_SECTIONS: DashboardSection[] = [
  "overview",
  "checking",
  "savings",
  "cd",
  "mortgage",
  "business-checking",
  "business-savings",
  "business-card",
  "business-credit",
  "commercial-loan",
  "payments",
  "settings",
];

const VALID_ADMIN_SECTIONS: AdminSection[] = [
  "overview",
  "customers",
  "accounts",
  "external-accounts",
  "approvals",
  "cards",
  "rates",
  "staff",
  "audit",
];

function parse(hash: string): RouteState {
  const clean = hash.replace(/^#\/?/, "").toLowerCase();
  if (!clean) return { page: "home" };

  if (clean.startsWith("signin") || clean.startsWith("login")) {
    const portal = clean.includes("business") ? "business" : clean.includes("personal") ? "personal" : undefined;
    return { page: "signin", portal };
  }

  if (clean.startsWith("open-account") || clean.startsWith("signup") || clean.startsWith("open")) {
    return { page: "open-account" };
  }

  if (clean.startsWith("locations") || clean.startsWith("branches")) {
    return { page: "locations" };
  }

  if (clean.startsWith("admin")) {
    const sub = clean.replace(/^admin\/?/, "");
    const section = VALID_ADMIN_SECTIONS.includes(sub as AdminSection)
      ? (sub as AdminSection)
      : "overview";
    return { page: "admin", section };
  }

  if (clean.startsWith("dashboard")) {
    const sub = clean.replace(/^dashboard\/?/, "");
    const isDynamicAccount =
      sub.startsWith("admin-") ||
      /^(checking|savings|cd|mortgage|business-checking|business-savings|business-card|business-credit|commercial-loan)-/.test(
        sub,
      );
    const section =
      VALID_SECTIONS.includes(sub as DashboardSection) || isDynamicAccount
        ? (sub as DashboardSection)
        : "overview";
    return { page: "dashboard", section };
  }

  return { page: "home" };
}

export function useRoute(): RouteState {
  const [route, setRoute] = useState<RouteState>(() => parse(window.location.hash));

  useEffect(() => {
    const onChange = () => {
      setRoute(parse(window.location.hash));
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  return route;
}

export function dashboardHref(section: DashboardSection = "overview"): string {
  return section === "overview" ? "#/dashboard" : `#/dashboard/${section}`;
}

export function adminHref(section: AdminSection = "overview"): string {
  return section === "overview" ? "#/admin" : `#/admin/${section}`;
}

export function navigate(targetHash: string) {
  if (window.location.hash === targetHash) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  window.location.hash = targetHash;
}
