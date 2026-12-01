import { useEffect, useState, type FormEvent } from "react";
import { AuthAside, AuthScaffold } from "../components/auth/AuthChrome";
import { ADMIN_STAFF, type AdminStaff } from "../data/adminData";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  hydrateFromDatabase,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../lib/dbSync";
import { navigate } from "../lib/router";
import {
  ArrowRight,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
  LockKeyIcon,
  MailIcon,
  ShieldIcon,
  UserIcon,
} from "../components/icons";

type Mode = "personal" | "business";
type Errors = { userId?: string; password?: string };

type SignInCustomer = {
  id?: string;
  name?: string;
  email?: string;
  username?: string;
  password?: string;
  status?: string;
  segment?: "Personal" | "Business" | "Private";
};

function isJaneCustomer(customer: SignInCustomer): boolean {
  const name = customer.name?.trim().toLowerCase();
  const email = customer.email?.trim().toLowerCase();
  const username = customer.username?.trim().toLowerCase();
  return (
    name === "jane farell" ||
    email === "oldpink82@gmail.com" ||
    username === "oldpink82@gmail.com"
  );
}

function normalizeBusinessOnlyCustomers() {
  try {
    const list = getCachedStateValue<SignInCustomer[]>("banc-admin:customers-v2", []);
    if (!Array.isArray(list) || list.length === 0) return;
    let changed = false;
    const updated = list.map((c) => {
      if (!isJaneCustomer(c)) return c;
      changed = changed || c.segment !== "Business";
      return { ...c, segment: "Business" as const };
    });
    if (changed) {
      setCachedStateValue("banc-admin:customers-v2", updated);
      syncKeyToDatabase("banc-admin:customers-v2", updated);
    }
  } catch {
    /* ignore storage parse errors */
  }
}

function isBusinessOnlyCustomer(customer: SignInCustomer): boolean {
  return customer.segment === "Business" || isJaneCustomer(customer);
}

type StoredAccount = {
  id?: string;
  group?: "personal" | "business";
  name?: string;
  shortName?: string;
  subtitle?: string;
};

function normalizeBusinessCheckingAccount(customer: SignInCustomer) {
  if (!isBusinessOnlyCustomer(customer)) return;
  try {
    const list = getCachedStateValue<StoredAccount[]>("boc-accounts-v2", []);
    if (!Array.isArray(list) || list.length === 0) return;

    let changed = false;
    const updated = list.map((acc) => {
      if (acc.id !== "checking") return acc;

      const next: StoredAccount = {
        ...acc,
        group: "business",
        shortName: "Business Checking",
      };

      if (!acc.name || /checking/i.test(acc.name)) {
        next.name = "Business Advantage Checking";
      }
      if (!acc.subtitle || /personal/i.test(acc.subtitle)) {
        next.subtitle = "Business · Operating Account";
      }

      changed =
        changed ||
        acc.group !== next.group ||
        acc.shortName !== next.shortName ||
        acc.name !== next.name ||
        acc.subtitle !== next.subtitle;

      return next;
    });

    if (changed) {
      setCachedStateValue("boc-accounts-v2", updated);
      syncKeyToDatabase("boc-accounts-v2", updated);
    }
  } catch {
    /* ignore storage parse errors */
  }
}

function isCustomerRestricted(inputUserId: string): boolean {
  try {
    const list = getCachedStateValue<{
      id?: string;
      name?: string;
      email?: string;
      username?: string;
      status?: string;
    }[]>("banc-admin:customers-v2", []);
    if (!Array.isArray(list) || list.length === 0) return false;
    const q = inputUserId.trim().toLowerCase();
    const matched = list.find(
      (c) =>
        c.email?.toLowerCase() === q ||
        c.username?.toLowerCase() === q ||
        c.id?.toLowerCase() === q ||
        c.name?.toLowerCase() === q ||
        (q === "m.solano" && c.name?.toLowerCase().includes("marina solano")),
    );
    return matched ? matched.status === "Restricted" : false;
  } catch {
    return false;
  }
}

export function SignIn({ initialPortal }: { initialPortal?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialPortal ?? "personal");
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);

  useEffect(() => {
    normalizeBusinessOnlyCustomers();
  }, []);

  useEffect(() => {
    if (!submitted) return;
    let target = "#/dashboard";
    if (mode === "business") {
      try {
        const list = getCachedStateValue<{ id?: string; group?: string; kind?: string }[]>(
          "boc-accounts-v2",
          [],
        );
        const hasBizChecking = Array.isArray(list) && list.some((a) => a.id === "business-checking");
        if (hasBizChecking) {
          target = "#/dashboard/business-checking";
        } else {
          const firstBiz = Array.isArray(list)
            ? list.find((a) => a.group === "business" && a.kind === "deposit") ??
              list.find((a) => a.group === "business")
            : undefined;
          target = firstBiz?.id ? `#/dashboard/${firstBiz.id}` : "#/dashboard";
        }
      } catch {
        target = "#/dashboard";
      }
    }
    const timer = window.setTimeout(() => {
      navigate(target);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [submitted, mode]);

  const validate = (): Errors => {
    const next: Errors = {};
    if (!userId.trim()) next.userId = "Enter your user ID to continue.";
    else if (userId.trim().length < 4) next.userId = "User IDs are at least 4 characters.";
    if (!password) next.password = "Enter a password to continue.";
    else if (password.length < 8) next.password = "Passwords must be at least 8 characters.";
    return next;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLockError(null);
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    // On a fresh device/browser, ensure cloud customer & ledger state is hydrated before checking credentials
    if (!hasHydrationAttempted()) {
      await hydrateFromDatabase();
      normalizeBusinessOnlyCustomers();
    }

    // Check if credentials match a Super Admin or Limited Admin
    try {
      const staffList = getCachedStateValue<AdminStaff[]>("banc-admin:staff-v2", ADMIN_STAFF);
      const q = userId.trim().toLowerCase();
      const matchedAdmin = staffList.find(
        (s) =>
          (s.username?.toLowerCase() === q || s.email.toLowerCase() === q) &&
          s.password === password,
      );
      if (matchedAdmin) {
        if (matchedAdmin.status === "Offline") {
          setLockError("This administrator account is currently disabled. Contact a Super Admin to restore access.");
          return;
        }
        setCachedStateValue("banc-admin:active-admin-id", matchedAdmin.id);
        try {
          window.localStorage.setItem("banc-admin:authed", "true");
        } catch {
          /* ignore */
        }
        navigate("#/admin");
        return;
      }
    } catch {
      /* continue to customer sign-in */
    }

    // Check created customer credentials in banc-admin:customers-v2
    try {
      const list = getCachedStateValue<SignInCustomer[]>("banc-admin:customers-v2", []);
      if (Array.isArray(list) && list.length > 0) {
        const q = userId.trim().toLowerCase();
        const matchedCustomer = list.find(
          (c) =>
            c.email?.toLowerCase() === q ||
            c.username?.toLowerCase() === q ||
            c.id?.toLowerCase() === q,
        );
        if (matchedCustomer) {
          if (isBusinessOnlyCustomer(matchedCustomer) && mode !== "business") {
            setLockError(
              "This profile is configured for Business Online access only. Please switch to Business Online to continue.",
            );
            return;
          }
          if (matchedCustomer.status === "Restricted") {
            setLockError(
              "Your online banking access has been temporarily restricted by Banc of California Client Services. For your security, sign-in is disabled until your profile is restored. Please call 877-770-BANC (2262) for assistance.",
            );
            return;
          }
          if (matchedCustomer.password && matchedCustomer.password !== password) {
            setErrors({ password: "Incorrect password for this account." });
            return;
          }
          normalizeBusinessCheckingAccount(matchedCustomer);
          try {
            window.localStorage.setItem(
              "boc-active-customer",
              JSON.stringify({ id: matchedCustomer.id, name: matchedCustomer.name, email: matchedCustomer.email }),
            );
          } catch {
            /* quota full — resolveActiveCustomer() still resolves via hydrated directory */
          }
          setSubmitted(true);
          return;
        }
      }
    } catch {
      /* continue */
    }

    if (isCustomerRestricted(userId)) {
      setLockError(
        "Your online banking access has been temporarily restricted by Banc of California Client Services. For your security, sign-in is disabled until your profile is restored. Please call 877-770-BANC (2262) for assistance.",
      );
      return;
    }
    setSubmitted(true);
  };

  const fillDemo = () => {
    setUserId("m.solano");
    setPassword("Pacific2026!");
    setErrors({});
    setShowPassword(false);
  };

  return (
    <AuthScaffold
      breadcrumb={["Online Banking", "Sign In"]}
      aside={
        <AuthAside
          eyebrow="Online & mobile banking"
          title={
            <>
              Bank on
              <br />
              California
              <br />
              strength.
            </>
          }
          body="One secure place for your accounts, transfers, and cards — backed by bankers who still answer the phone."
          bullets={[
            "Manage personal and business accounts in one dashboard",
            "Freeze cards, deposit checks, and pay bills from anywhere",
            "Real-time alerts on every transaction that matters",
            "24/7 fraud monitoring from a U.S.-based team",
          ]}
          image="/Home-Page-Personal-Banking-1.png"
        />
      }
    >
      <div className="mb-7 flex items-center gap-2.5">
        <span className="text-[11px] font-semibold text-[#5b6770]">Secure account access</span>
      </div>

      {!submitted ? (
        <>
          <h1 className="font-display text-[1.9rem] font-extrabold leading-tight text-[#011a29] sm:text-[2.25rem]">
            Sign in to online banking
          </h1>
          <p className="mt-2.5 max-w-md text-[14px] leading-relaxed text-[#5b6770]">
            Welcome back. Choose the personal or business experience you need.
          </p>

          {/* Personal / business segmented control */}
          <div className="mt-7 flex rounded-sm bg-[#eef2f4] p-1" role="tablist" aria-label="Banking type">
            {(["personal", "business"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setErrors({});
                }}
                className={`flex-1 rounded-sm px-4 py-2.5 text-[12px] font-extrabold uppercase tracking-[0.12em] transition-all ${
                  mode === m ? "bg-white text-[#011a29] shadow-sm" : "text-[#5b6770] hover:text-[#011a29]"
                }`}
              >
                {m === "personal" ? "Personal Online" : "Business Online"}
              </button>
            ))}
          </div>

          {/* Clear, persistent warning */}
          <div className="mt-6 flex gap-3 border-l-4 border-[#fcb900] bg-[#fffbef] p-4">
            <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#a58400]" strokeWidth={2} />
            <p className="text-[12px] leading-relaxed text-[#5a4d20]">
              <strong className="font-extrabold">Secure sign-in.</strong> Banc of California will never ask for your password or one-time code by email, text, or phone.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
            {/* User ID */}
            <div>
              <label htmlFor="userId" className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                {mode === "personal" ? "User ID" : "Business User ID"}
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#8a979f]" />
                <input
                  id="userId"
                  name="userId"
                  autoComplete="off"
                  value={userId}
                  onChange={(e) => {
                    setUserId(e.target.value);
                    if (errors.userId) setErrors({ ...errors, userId: undefined });
                  }}
                  aria-invalid={Boolean(errors.userId)}
                  aria-describedby={errors.userId ? "userId-error" : undefined}
                  placeholder="Enter user ID"
                  className={`h-12 w-full rounded-sm border bg-white pl-11 pr-4 text-[15px] text-[#011a29] outline-none transition-colors placeholder:text-[#a9b3b9] focus:ring-2 focus:ring-[#007db6]/25 ${
                    errors.userId ? "border-[#b3261e]" : "border-[#c9d1d6] focus:border-[#007db6]"
                  }`}
                />
              </div>
              {errors.userId && (
                <p id="userId-error" className="mt-1.5 text-[12px] font-semibold text-[#b3261e]">
                  {errors.userId}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <label htmlFor="password" className="block text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    fillDemo();
                    setRecoveryNotice(
                      "Credentials have been filled in for sign-in recovery.",
                    );
                  }}
                  className="text-[11px] font-bold text-[#007db6] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <LockKeyIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#8a979f]" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="off"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors({ ...errors, password: undefined });
                  }}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  placeholder="Enter password"
                  className={`h-12 w-full rounded-sm border bg-white pl-11 pr-12 text-[15px] text-[#011a29] outline-none transition-colors placeholder:text-[#a9b3b9] focus:ring-2 focus:ring-[#007db6]/25 ${
                    errors.password ? "border-[#b3261e]" : "border-[#c9d1d6] focus:border-[#007db6]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-sm text-[#5b6770] transition-colors hover:bg-[#eef2f4] hover:text-[#011a29]"
                >
                  {showPassword ? <EyeOffIcon className="h-4.5 w-4.5" /> : <EyeIcon className="h-4.5 w-4.5" />}
                </button>
              </div>
              {errors.password && (
                <p id="password-error" className="mt-1.5 text-[12px] font-semibold text-[#b3261e]">
                  {errors.password}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="group flex cursor-pointer items-center gap-2.5 text-[12px] font-semibold text-[#011a29]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  className={`flex h-4.5 w-4.5 items-center justify-center rounded-xs border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#007db6]/40 ${
                    remember ? "border-[#007db6] bg-[#007db6] text-white" : "border-[#9aa8b0] bg-white text-transparent"
                  }`}
                  aria-hidden
                >
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3.4}>
                    <path d="m4.5 12.5 5 5 10-11" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                Remember this device
              </label>
              <button
                type="button"
                onClick={() => {
                  fillDemo();
                  setRecoveryNotice(
                    "Your saved User ID (m.solano) and password have been filled in.",
                  );
                }}
                className="text-[11px] font-bold text-[#007db6] hover:underline"
              >
                Forgot user ID?
              </button>
            </div>

            {lockError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-sm border-l-4 border-[#b3261e] bg-[#fdecec] px-4 py-3 text-xs leading-relaxed text-[#7f1d1d]"
              >
                <LockKeyIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#b3261e]" />
                <div>
                  <p className="font-bold text-[#991b1b]">Online access restricted</p>
                  <p className="mt-0.5">{lockError}</p>
                </div>
              </div>
            )}

            {recoveryNotice && (
              <p className="rounded-sm border-l-4 border-[#007db6] bg-[#eef7fb] px-3 py-2 text-xs font-semibold text-[#011a29]">
                {recoveryNotice}
              </p>
            )}

            <button
              type="submit"
              className="group flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-[#007db6] text-[12px] font-extrabold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#00608c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007db6]"
            >
              Sign In
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
          </form>

          <div className="mt-8 flex flex-col gap-4 border-t border-[#e5e9eb] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-bold text-[#011a29]">New to Banc of California?</p>
              <p className="text-[11px] text-[#5b6770]">Opening an account takes about 10 minutes.</p>
            </div>
            <a
              href="#/open-account"
              className="inline-flex items-center justify-center gap-2 rounded-sm border-2 border-[#007db6] px-5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#007db6] transition-colors hover:bg-[#007db6] hover:text-white"
            >
              Open an Account
            </a>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] font-semibold text-[#5b6770]">
            <span className="inline-flex items-center gap-1.5">
              <LockKeyIcon className="h-3.5 w-3.5 text-[#007db6]" /> 256-bit encryption
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldIcon className="h-3.5 w-3.5 text-[#007db6]" /> FDIC insured
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MailIcon className="h-3.5 w-3.5 text-[#007db6]" /> We never email for passwords
            </span>
          </div>
        </>
      ) : (
        /* ---------- smooth loading transition into dashboard ---------- */
        <div aria-live="polite" className="py-12 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#eaf5fb]">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#007db6]/25 border-t-[#007db6]"
              aria-hidden
            />
          </div>
          <h1 className="mt-6 font-display text-[1.6rem] font-extrabold leading-tight text-[#011a29]">
            Signing you in…
          </h1>
          <p className="mt-2 text-[13.5px] text-[#5b6770]">
            Securing your session and loading your{" "}
            {mode === "business" ? "Business Online" : "Online Banking"} dashboard.
          </p>
          <div className="mx-auto mt-6 h-1.5 w-56 overflow-hidden rounded-full bg-[#e5edf2]">
            <div className="h-full w-full origin-left animate-pulse rounded-full bg-gradient-to-r from-[#007db6] via-[#30bced] to-[#007db6]" />
          </div>
          <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#7a8894]">
            <ShieldIcon className="h-3.5 w-3.5 text-[#007db6]" /> 256-bit TLS encrypted session
          </p>
        </div>
      )}
    </AuthScaffold>
  );
}
