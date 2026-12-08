import { useState, type FormEvent } from "react";
import { AuthAside, AuthScaffold } from "../components/auth/AuthChrome";
import {
  hasHiddenWhitespace,
  localIsoDate,
  normalizePassword,
  writeStoredSession,
} from "../lib/activeCustomer";
import { readPublishedRates } from "../lib/rates";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  hydrateFromDatabase,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../lib/dbSync";
import {
  ArrowLeftIcon,
  ArrowRight,
  BuildingIcon,
  CardIcon,
  CheckCircleIcon,
  ClipboardIcon,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
  LockKeyIcon,
  PiggyIcon,
  ShieldIcon,
} from "../components/icons";

type Step = 0 | 1 | 2;
type Errors = Record<string, string>;

const PRODUCTS = [
  {
    id: "personal-checking",
    group: "Personal",
    name: "Essential Checking",
    blurb: "Everyday spending with no monthly service fee.",
    detail: "$0 monthly fee",
    Icon: CardIcon,
  },
  {
    id: "personal-savings",
    group: "Personal",
    name: "High-Yield Savings",
    blurb: "Put reserves to work with a competitive tiered rate.",
    detail: `${readPublishedRates().savings.toFixed(2)}% APY*`,
    Icon: PiggyIcon,
  },
  {
    id: "business-checking",
    group: "Business",
    name: "Business Checking",
    blurb: "Cash management built for growing companies.",
    detail: "From $15 / month",
    Icon: BuildingIcon,
  },
  {
    id: "business-lending",
    group: "Business",
    name: "Business Credit Line",
    blurb: "Flexible working capital with a named banker.",
    detail: "From 7.25% APR*",
    Icon: ClipboardIcon,
  },
] as const;

const STEPS = ["Account type", "Your details", "Review & finish"];

const EMPTY = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  dob: "",
  street: "",
  city: "",
  state: "CA",
  zip: "",
  businessName: "",
  password: "",
  confirmPassword: "",
};

export function OpenAccount() {
  const [step, setStep] = useState<Step>(0);
  const [product, setProduct] = useState<string>(PRODUCTS[0].id);
  const [fields, setFields] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeEsign, setAgreeEsign] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  const selected = PRODUCTS.find((p) => p.id === product) ?? PRODUCTS[0];
  const isBusiness = selected.group === "Business";

  const setField = (key: keyof typeof EMPTY) => (value: string) => {
    setFields((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  const score = [
    fields.password.length >= 8,
    /[A-Z]/.test(fields.password),
    /[0-9]/.test(fields.password),
    /[^A-Za-z0-9]/.test(fields.password),
  ].filter(Boolean).length;
  const strength = ["Too short", "Weak", "Fair", "Good", "Strong"][score];

  const validateDetails = () => {
    const e: Errors = {};
    if (!fields.firstName.trim()) e.firstName = "First name is required.";
    if (!fields.lastName.trim()) e.lastName = "Last name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fields.email.trim())) e.email = "Enter a valid email address.";
    if (fields.phone.replace(/\D/g, "").length < 10) e.phone = "Enter a 10-digit phone number.";
    if (!fields.dob) e.dob = "Date of birth is required.";
    if (!fields.street.trim()) e.street = "Street address is required.";
    if (!fields.city.trim()) e.city = "City is required.";
    if (!/^\d{5}$/.test(fields.zip)) e.zip = "Enter a 5-digit ZIP code.";
    if (fields.password.length < 8) e.password = "Use at least 8 characters.";
    else if (hasHiddenWhitespace(fields.password)) e.password = "Password cannot start or end with a space.";
    if (fields.confirmPassword !== fields.password) e.confirmPassword = "Passwords do not match.";
    if (isBusiness && !fields.businessName.trim()) e.businessName = "Legal business name is required.";
    return e;
  };

  const next = () => {
    if (step === 0) {
      setStep(1);
      setErrors({});
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const found = validateDetails();
    setErrors(found);
    if (Object.keys(found).length === 0) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const e2: Errors = {};
    if (!agreeTerms) e2.terms = "Please acknowledge the account application disclosure.";
    if (!agreeEsign) e2.esign = "Please accept the electronic records consent to continue.";
    setErrors(e2);
    if (Object.keys(e2).length === 0) {
      if (!hasHydrationAttempted()) {
        await hydrateFromDatabase();
      }
      const random = Math.random().toString(36).slice(2, 7).toUpperCase();
      setReference(`APP-${new Date().getFullYear()}-${random}`);
      // Hand off to the dashboard so it can greet the new account holder.
      try {
        const sectionByProduct: Record<string, string> = {
          "personal-checking": "checking",
          "personal-savings": "savings",
          "business-checking": "business-checking",
          "business-lending": "business-credit",
        };
        try {
          localStorage.setItem(
            "boc-demo-just-opened",
            JSON.stringify({
              productName: selected.name,
              section: sectionByProduct[product] ?? "checking",
              firstName: fields.firstName,
              ts: Date.now(),
            }),
          );
        } catch {
          /* ignore */
        }

        // Register the new applicant so they appear in Admin Console & can sign in
        const fullName = `${fields.firstName.trim()} ${fields.lastName.trim()}`.trim();
        const ownerName = isBusiness && fields.businessName.trim() ? fields.businessName.trim() : fullName;
        const existing = getCachedStateValue<{ id?: string; email?: string; username?: string }[]>(
          "banc-admin:customers-v2",
          [],
        );
        const applicantEmail = fields.email.trim();
        // One profile per email: a second record with the same address lets one sign-in
        // shadow the other's password whenever a password is changed or reset.
        const emailTaken = (Array.isArray(existing) ? existing : []).some(
          (c) => c.email?.trim().toLowerCase() === applicantEmail.toLowerCase(),
        );
        if (emailTaken) {
          setErrors({
            email: "An online banking profile already exists for this email. Sign in instead, or use a different email.",
          });
          setStep(1);
          return;
        }
        const usedIds = new Set((Array.isArray(existing) ? existing : []).map((c) => c.id));
        const maxNumericId = (Array.isArray(existing) ? existing : []).reduce((max, c) => {
          const match = typeof c?.id === "string" ? /^CUS-(\d+)$/.exec(c.id) : null;
          const num = match ? Number.parseInt(match[1], 10) : 0;
          return num > max ? num : max;
        }, 1000);
        let nextIdNumber = maxNumericId + 1;
        while (usedIds.has(`CUS-${nextIdNumber}`)) nextIdNumber += 1;
        const newRecord = {
          id: `CUS-${nextIdNumber}`,
          name: ownerName,
          segment: isBusiness ? "Business" : "Personal",
          email: applicantEmail,
          username: applicantEmail.split("@")[0],
          password: normalizePassword(fields.password),
          phone: fields.phone.trim() || "Not provided",
          city: `${fields.city.trim()}, ${fields.state}`,
          since: new Date().toLocaleDateString("en-US", { month: "short", year: "numeric" }),
          accounts: 1,
          balance: 0,
          kyc: "Pending",
          status: "Active",
        };
        const updatedCustomers = [newRecord, ...(Array.isArray(existing) ? existing : [])];
        setCachedStateValue("banc-admin:customers-v2", updatedCustomers);
        writeStoredSession({
          id: newRecord.id,
          name: newRecord.name,
          email: newRecord.email,
          username: newRecord.username,
        });
        syncKeyToDatabase("banc-admin:customers-v2", updatedCustomers);

        // Provision the applied account in boc-accounts-v2 for this customer so the dashboard opens directly
        const baseTargetId = sectionByProduct[product] ?? "checking";
        const existingAccts = getCachedStateValue<{ id?: string; customerId?: string }[]>("boc-accounts-v2", []);
        const acctList = Array.isArray(existingAccts) ? existingAccts : [];
        const alreadyOwned = acctList.some(
          (a) => a.customerId === newRecord.id && (a.id === baseTargetId || a.id?.startsWith(`${baseTargetId}-`)),
        );
        if (!alreadyOwned) {
          const idTaken = acctList.some((a) => a.id === baseTargetId);
          const provisionedId = idTaken ? `${baseTargetId}-${newRecord.id.toLowerCase()}` : baseTargetId;
          const isCreditProduct = product === "business-lending";
          const newAccountRecord = {
            id: provisionedId,
            group: isBusiness ? "business" : "personal",
            kind: isCreditProduct ? "credit" : "deposit",
            name: selected.name,
            shortName: selected.name,
            subtitle: `${ownerName} · Banc of California`,
            mask: `•••• ${String(Math.floor(1000 + Math.random() * 9000))}`,
            fullAccountNumber: `4028${Math.floor(100000 + Math.random() * 900000)}`,
            routingNumber: "122238200",
            balance: 0,
            available: isCreditProduct ? 50000 : 0,
            creditLimit: isCreditProduct ? 50000 : undefined,
            apy: product === "personal-savings" ? readPublishedRates().savings : undefined,
            apr: isCreditProduct ? 7.25 : undefined,
            status: "Active",
            entityName: ownerName,
            customerId: newRecord.id,
            ownerEmail: newRecord.email,
            openedDate: localIsoDate(),
            monthlyFee: product === "business-checking" ? "$15.00 / mo" : "$0.00 / mo",
          };
          const updatedAccts = [...acctList, newAccountRecord];
          setCachedStateValue("boc-accounts-v2", updatedAccts);
          syncKeyToDatabase("boc-accounts-v2", updatedAccts);
        }
      } catch {
        /* storage unavailable */
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  /* ---------------- success screen ---------------- */
  if (reference) {
    return (
      <AuthScaffold
        breadcrumb={["Open an Account", "Submitted"]}
        aside={
          <AuthAside
            eyebrow="Welcome aboard"
            title={
              <>
                One step
                <br />
                closer to
                <br />
                confident banking.
              </>
            }
            body="A dedicated banker, a clear fee schedule, and digital tools that stay out of the way. That is the plan."
            bullets={[
              "Dedicated support team for every account",
              "No overdraft fees on Essential Checking",
              "55,000+ fee-free ATMs nationwide",
              "Support that answers in under two minutes",
            ]}
            image="/Home-Page-Business-Banking.png"
          />
        }
      >
        <div aria-live="polite">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e6f4ea] text-[#1e7b3c]">
            <CheckCircleIcon className="h-7 w-7" />
          </span>
          <h1 className="mt-6 font-display text-[1.9rem] font-extrabold leading-tight text-[#011a29]">
            Application submitted
          </h1>
          <p className="mt-3 max-w-md text-[14px] leading-relaxed text-[#5b6770]">
            Thanks, {fields.firstName || "Valued Customer"}. Your application has been received for review.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#c9d1d6] bg-[#f7f9fa] px-5 py-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#5b6770]">Application reference</p>
              <p className="mt-1 font-mono text-lg font-bold tracking-wide text-[#011a29]">{reference}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 bg-[#fdf3cb] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#7a5d00]">
              <InfoIcon className="h-3.5 w-3.5" /> Not an account number
            </span>
          </div>

          <h2 className="mt-8 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#011a29]">
            What would happen next in a real application
          </h2>
          <ol className="mt-4 space-y-4">
            {[
              {
                t: "Identity verification",
                d: "The bank would confirm your details through an approved identity service. We ask for none of that here.",
              },
              {
                t: "Account agreement & funding",
                d: "You would review disclosures, then fund the account with a transfer or check.",
              },
              {
                t: "Welcome kit & digital access",
                d: "A debit card, account numbers, and enrollment instructions would follow by mail or secure message.",
              },
            ].map((item, i) => (
              <li key={item.t} className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#007db6] text-[11px] font-extrabold text-white">
                  {i + 1}
                </span>
                <div>
                  <p className="text-[13px] font-bold text-[#011a29]">{item.t}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#5b6770]">{item.d}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href={
                product === "personal-savings"
                  ? "#/dashboard/savings"
                  : product === "business-checking"
                    ? "#/dashboard/business-checking"
                    : product === "business-lending"
                      ? "#/dashboard/business-credit"
                      : "#/dashboard/checking"
              }
              className="inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-[#007db6] px-5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#00608c]"
            >
              Go to {selected.name} Dashboard
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#/dashboard"
              className="inline-flex h-11 items-center justify-center rounded-sm border-2 border-[#007db6] px-5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#007db6] transition-colors hover:bg-[#007db6] hover:text-white"
            >
              All Accounts Overview
            </a>
          </div>
        </div>
      </AuthScaffold>
    );
  }

  /* ---------------- wizard ---------------- */
  return (
    <AuthScaffold
      breadcrumb={["Personal & Business", "Open an Account"]}
      aside={
        <AuthAside
          eyebrow="Open an account"
          title={
            <>
              Strength
              <br />
              starts with
              <br />
              a step.
            </>
          }
          body="Tell us what you need and we'll show you the rest — with a banker behind every account and no surprises in the fee schedule."
          bullets={[
            "Apply in about 10 minutes, entirely online",
            "$0 monthly service fee on Essential Checking",
            "A real person reviews every business application",
            "256-bit TLS encrypted identity verification",
          ]}
          image="/Home-Page-Industry-1.png"
        />
      }
    >
      {/* header */}
      {step === 0 && (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-[#fdf3cb] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#7a5d00]">
              <InfoIcon className="h-3.5 w-3.5" strokeWidth={2.2} />
              Online application
            </span>
            <span className="text-[11px] font-semibold text-[#5b6770]">Secure application</span>
          </div>
          <h1 className="font-display text-[1.9rem] font-extrabold leading-tight text-[#011a29] sm:text-[2.25rem]">
            Open an account
          </h1>
          <p className="mt-2.5 max-w-lg text-[14px] leading-relaxed text-[#5b6770]">
            Choose the account that fits your personal or business banking needs.
          </p>
        </>
      )}

      {/* progress */}
      <div className="mt-7">
        <ol className="flex items-center gap-2" aria-label="Application progress">
          {STEPS.map((label, i) => {
            const state = i < step ? "done" : i === step ? "current" : "upcoming";
            return (
              <li key={label} className="flex flex-1 items-center gap-2">
                <span
                  aria-current={state === "current" ? "step" : undefined}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold transition-colors ${
                    state === "done"
                      ? "bg-[#007db6] text-white"
                      : state === "current"
                        ? "bg-[#011a29] text-white"
                        : "border border-[#c9d1d6] bg-white text-[#8a979f]"
                  }`}
                >
                  {state === "done" ? (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3.2}>
                      <path d="m4.5 12.5 5 5 10-11" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span
                  className={`hidden text-[10px] font-extrabold uppercase tracking-[0.1em] sm:block ${
                    state === "upcoming" ? "text-[#9aa8b0]" : "text-[#011a29]"
                  }`}
                >
                  {label}
                </span>
                {i < STEPS.length - 1 && <span className="ml-auto h-px flex-1 bg-[#dde3e6]" aria-hidden />}
              </li>
            );
          })}
        </ol>
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#e5e9eb]">
          <div
            className="h-full bg-[#007db6] transition-all duration-500"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
        <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#5b6770] sm:hidden">
          Step {step + 1} of {STEPS.length} — {STEPS[step]}
        </p>
      </div>

      {/* ---------------- STEP 1 ---------------- */}
      {step === 0 && (
        <div className="mt-7">
          <fieldset>
            <legend className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
              Select an account
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {PRODUCTS.map((p) => {
                const active = product === p.id;
                return (
                  <label
                    key={p.id}
                    className={`group relative flex cursor-pointer gap-3.5 rounded-sm border p-4 transition-all ${
                      active
                        ? "border-[#007db6] bg-[#f2fafd] ring-1 ring-[#007db6]"
                        : "border-[#d5dde1] bg-white hover:border-[#007db6]/60 hover:bg-[#fafcfd]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="product"
                      value={p.id}
                      checked={active}
                      onChange={() => setProduct(p.id)}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-sm ${
                        active ? "bg-[#007db6] text-white" : "bg-[#eef2f4] text-[#375a6c]"
                      }`}
                    >
                      <p.Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-extrabold leading-snug text-[#011a29]">{p.name}</span>
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            active ? "border-[#007db6] bg-[#007db6]" : "border-[#b9c6cc] bg-white"
                          }`}
                          aria-hidden
                        >
                          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                      </span>
                      <span className="mt-1 block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#007db6]">
                        {p.group} · {p.detail}
                      </span>
                      <span className="mt-1.5 block text-[11.5px] leading-relaxed text-[#5b6770]">{p.blurb}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5 grid gap-2 border border-[#e5e9eb] bg-[#f7f9fa] p-4 sm:grid-cols-3">
            {[
              { icon: ShieldIcon, text: "FDIC-insured up to $250,000" },
              { icon: LockKeyIcon, text: "256-bit encrypted session" },
              { icon: CheckCircleIcon, text: "No credit check to apply" },
            ].map(({ icon: Icon, text }) => (
              <p key={text} className="flex items-center gap-2 text-[10.5px] font-semibold text-[#375a6c]">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#007db6]" />
                {text}
              </p>
            ))}
          </div>

          <button
            type="button"
            onClick={next}
            className="group mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-[#007db6] text-[12px] font-extrabold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#00608c]"
          >
            Continue to your details
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      )}

      {/* ---------------- STEP 2 ---------------- */}
      {step === 1 && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
          className="mt-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
              {isBusiness ? "Business & contact details" : "Tell us about you"}
            </p>
          </div>

          {isBusiness && (
            <Field
              id="businessName"
              label="Legal business name"
              value={fields.businessName}
              onChange={setField("businessName")}
              error={errors.businessName}
              placeholder="e.g. Your Registered Business Name LLC"
              hint="Enter your registered legal business name."
            />
          )}

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field
              id="firstName"
              label="First name"
              value={fields.firstName}
              onChange={setField("firstName")}
              error={errors.firstName}
              placeholder="Jordan"
              autoComplete="off"
            />
            <Field
              id="lastName"
              label="Last name"
              value={fields.lastName}
              onChange={setField("lastName")}
              error={errors.lastName}
              placeholder="Rivera"
              autoComplete="off"
            />
            <Field
              id="email"
              label="Email address"
              type="email"
              value={fields.email}
              onChange={setField("email")}
              error={errors.email}
              placeholder="jordan@example.com"
              autoComplete="off"
            />
            <Field
              id="phone"
              label="Mobile phone"
              type="tel"
              value={fields.phone}
              onChange={(v) => setField("phone")(v.replace(/[^\d()\-\s+]/g, "").slice(0, 16))}
              error={errors.phone}
              placeholder="(949) 555-0142"
              autoComplete="off"
            />
            <Field
              id="dob"
              label="Date of birth"
              type="date"
              value={fields.dob}
              onChange={setField("dob")}
              error={errors.dob}
              placeholder=""
              hint="You must be at least 18 years old to open an account."
              autoComplete="bday"
            />
            <div>
              <label htmlFor="state" className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                State
              </label>
              <select
                id="state"
                value={fields.state}
                onChange={(e) => setField("state")(e.target.value)}
                className="h-11 w-full rounded-sm border border-[#c9d1d6] bg-white px-3 text-[14px] text-[#011a29] outline-none transition-colors focus:border-[#007db6] focus:ring-2 focus:ring-[#007db6]/25"
              >
                {["CA", "AZ", "NV", "OR", "WA", "TX", "NY", "FL"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10.5px] text-[#5b6770]">Banc of California serves customers across all 50 states.</p>
            </div>
          </div>

          <p className="mb-3 mt-7 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">Home address</p>
          <div className="grid gap-5">
            <Field
              id="street"
              label="Street address"
              value={fields.street}
              onChange={setField("street")}
              error={errors.street}
              placeholder="123 Harbor Way"
              autoComplete="off"
            />
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_0.55fr]">
            <Field
              id="city"
              label="City"
              value={fields.city}
              onChange={setField("city")}
              error={errors.city}
              placeholder="Santa Ana"
              autoComplete="off"
            />
            <Field
              id="zip"
              label="ZIP code"
              inputMode="numeric"
              value={fields.zip}
              onChange={(v) => setField("zip")(v.replace(/\D/g, "").slice(0, 5))}
              error={errors.zip}
              placeholder="92707"
              autoComplete="off"
            />
          </div>

          <p className="mb-1.5 mt-7 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
            Create a password
          </p>
          <p className="mb-3 flex items-start gap-2 text-[11px] leading-relaxed text-[#5b6770]">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a58400]" />
            Please use a throwaway password. Do not reuse a password from any real account.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="password" className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="off"
                  value={fields.password}
                  onChange={(e) => setField("password")(e.target.value)}
                  aria-invalid={Boolean(errors.password)}
                  placeholder="At least 8 characters"
                  className={`h-11 w-full rounded-sm border bg-white px-3 pr-11 text-[14px] text-[#011a29] outline-none transition-colors placeholder:text-[#a9b3b9] focus:ring-2 focus:ring-[#007db6]/25 ${
                    errors.password ? "border-[#b3261e]" : "border-[#c9d1d6] focus:border-[#007db6]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-sm text-[#5b6770] hover:bg-[#eef2f4]"
                >
                  {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                </button>
              </div>
              {fields.password && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex flex-1 gap-1">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={`h-1 flex-1 rounded-full transition-colors ${
                          i < score ? (score >= 3 ? "bg-[#1e7b3c]" : "bg-[#fcb900]") : "bg-[#e5e9eb]"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="w-14 text-right text-[10px] font-bold uppercase tracking-wider text-[#5b6770]">
                    {strength}
                  </span>
                </div>
              )}
              {errors.password && <p className="mt-1.5 text-[12px] font-semibold text-[#b3261e]">{errors.password}</p>}
            </div>
            <Field
              id="confirmPassword"
              label="Confirm password"
              type={showPassword ? "text" : "password"}
              value={fields.confirmPassword}
              onChange={setField("confirmPassword")}
              error={errors.confirmPassword}
              placeholder="Re-enter password"
              autoComplete="off"
            />
          </div>

          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => {
                setStep(0);
                setErrors({});
              }}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-sm border-2 border-[#b9c6cc] px-5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#375a6c] transition-colors hover:border-[#011a29] hover:text-[#011a29]"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              Back
            </button>
            <button
              type="submit"
              className="group inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-[#007db6] px-6 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#00608c]"
            >
              Review application
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </form>
      )}

      {/* ---------------- STEP 3 ---------------- */}
      {step === 2 && (
        <form onSubmit={submit} noValidate className="mt-7">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">Review your application</p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#5b6770]">
            Check the details below. Editing them is safe — they exist only in this tab.
          </p>

          <div className="mt-5 divide-y divide-[#e5e9eb] border-y border-[#e5e9eb]">
            <ReviewRow label="Account" onEdit={() => setStep(0)}>
              <p className="font-bold text-[#011a29]">{selected.name}</p>
              <p className="text-[11px] text-[#5b6770]">
                {selected.group} · {selected.detail}
              </p>
            </ReviewRow>
            <ReviewRow label="Primary applicant" onEdit={() => setStep(1)}>
              <p className="font-bold text-[#011a29]">
                {fields.firstName} {fields.lastName}
              </p>
              {isBusiness && <p className="text-[11px] text-[#5b6770]">{fields.businessName}</p>}
              <p className="text-[11px] text-[#5b6770]">{fields.email}</p>
              <p className="text-[11px] text-[#5b6770]">{fields.phone}</p>
            </ReviewRow>
            <ReviewRow label="Address" onEdit={() => setStep(1)}>
              <p className="text-[12px] text-[#011a29]">{fields.street}</p>
              <p className="text-[11px] text-[#5b6770]">
                {fields.city}, {fields.state} {fields.zip}
              </p>
            </ReviewRow>
            <ReviewRow label="Security" onEdit={() => setStep(1)}>
              <p className="text-[12px] text-[#011a29]">
                Password set · <span className="font-mono tracking-widest">••••••••</span>
              </p>
              <p className="text-[11px] text-[#5b6770]">Stored only in component state; cleared on refresh.</p>
            </ReviewRow>
          </div>

          <div className="mt-5 space-y-3">
            <CheckRow checked={agreeTerms} onChange={() => setAgreeTerms(!agreeTerms)} error={errors.terms}>
              I understand that this application is subject to approval and that I should not enter real personal information unless authorized.
            </CheckRow>
            <CheckRow checked={agreeEsign} onChange={() => setAgreeEsign(!agreeEsign)} error={errors.esign}>
              I would accept the electronic records and disclosures consent in a real application.
              (Provided for layout purposes; no agreement is formed.)
            </CheckRow>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setErrors({});
              }}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-sm border-2 border-[#b9c6cc] px-5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#375a6c] transition-colors hover:border-[#011a29] hover:text-[#011a29]"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              Back
            </button>
            <button
              type="submit"
              className="group inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-[#007db6] px-6 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#00608c]"
            >
              Submit application
              <CheckCircleIcon className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-3 text-center text-[10.5px] text-[#5b6770]">
            Nothing is uploaded. Submission only reveals the confirmation screen.
          </p>
        </form>
      )}

      {step < 2 && (
        <div className="mt-6 flex items-center justify-center gap-2 border-t border-[#e5e9eb] pt-5 text-[11px] text-[#5b6770]">
          <LockKeyIcon className="h-3.5 w-3.5 text-[#007db6]" />
          Your entries stay in this browser tab and are never sent anywhere.
        </div>
      )}
      {step === 2 && (
        <p className="mt-5 border-t border-[#e5e9eb] pt-4 text-center text-[11px] text-[#5b6770]">
          Already enrolled?{" "}
          <a href="#/signin" className="font-bold text-[#007db6] hover:underline">
            Sign in to online banking
          </a>
        </p>
      )}
    </AuthScaffold>
  );
}

/* ---------------- small field helpers ---------------- */

function Field({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  hint,
  type = "text",
  autoComplete = "off",
  inputMode,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  placeholder?: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "numeric" | "text" | "tel" | "email";
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#011a29]">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`h-11 w-full rounded-sm border bg-white px-3 text-[14px] text-[#011a29] outline-none transition-colors placeholder:text-[#a9b3b9] focus:ring-2 focus:ring-[#007db6]/25 ${
          error ? "border-[#b3261e]" : "border-[#c9d1d6] focus:border-[#007db6]"
        }`}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-[12px] font-semibold text-[#b3261e]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[10.5px] text-[#5b6770]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function ReviewRow({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 py-4 sm:grid-cols-[130px_1fr_auto] sm:items-start sm:gap-4">
      <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#5b6770]">{label}</p>
      <div className="space-y-0.5 text-[12px] leading-relaxed">{children}</div>
      <button
        type="button"
        onClick={onEdit}
        className="justify-self-start text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-[#007db6] hover:underline sm:justify-self-end"
      >
        Edit
      </button>
    </div>
  );
}

function CheckRow({
  checked,
  onChange,
  error,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-[12px] leading-relaxed text-[#375a6c]">
        <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
        <span
          className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-xs border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#007db6]/40 ${
            checked ? "border-[#007db6] bg-[#007db6] text-white" : "border-[#9aa8b0] bg-white text-transparent"
          }`}
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3.4}>
            <path d="m4.5 12.5 5 5 10-11" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>{children}</span>
      </label>
      {error && <p className="mt-1 pl-7 text-[12px] font-semibold text-[#b3261e]">{error}</p>}
    </div>
  );
}
