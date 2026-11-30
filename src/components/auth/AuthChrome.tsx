import type { ReactNode } from "react";
import { PhoneIcon, ShieldIcon } from "../icons";

/**
 * Sandbox ribbon. Present on every auth screen so this prototype can never be
 * mistaken for the real bank's online banking, and to make clear that nothing
 * is transmitted or stored.
 */
export function DemoBanner() {
  return null;
}

export function AuthHeader({ backLabel = "Back to homepage" }: { backLabel?: string }) {
  return (
    <>
      <DemoBanner />
      <div className="bg-[#001b2c] text-white">
        <div className="mx-auto flex h-9 max-w-[1320px] items-center justify-between gap-4 px-4 text-[10px] font-semibold uppercase tracking-[0.14em] sm:px-6 sm:text-[11px]">
          <a href="tel:+18777702262" className="flex items-center gap-1.5 text-white/80 transition-colors hover:text-white">
            <PhoneIcon className="h-3.5 w-3.5 text-[#30bced]" />
            <span>877-770-BANC (2262)</span>
          </a>
          <div className="flex items-center gap-5">
            <span className="hidden items-center gap-1.5 text-white/55 sm:flex">
              <ShieldIcon className="h-3.5 w-3.5 text-[#30bced]" />
              Secure connection
            </span>
            <a href="#" className="text-white/80 transition-colors hover:text-white">
              {backLabel}
            </a>
          </div>
        </div>
      </div>
      <header className="sticky top-0 z-40 bg-[#003c57] text-white shadow-sm">
        <div className="mx-auto flex h-[72px] max-w-[1320px] items-center justify-between px-4 sm:px-6">
          <a href="#" aria-label="Banc of California home" className="flex items-center">
            <img src="/boc-logo-rev.svg" alt="Banc of California" className="h-10 w-auto object-contain sm:h-11" />
          </a>
          <nav className="hidden items-center gap-7 md:flex" aria-label="Authentication help">
            <a href="#/dashboard" className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/90 transition-colors hover:text-[#30bced]">
              Account Dashboards
            </a>
            <a href="#/locations" className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/90 transition-colors hover:text-[#30bced]">
              Locations
            </a>
            <a href="#" className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/90 transition-colors hover:text-[#30bced]">
              Security Center
            </a>
          </nav>
          <a
            href="#"
            className="inline-flex items-center gap-2 border-2 border-white px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-white transition-colors hover:bg-white hover:text-[#003c57] sm:px-5 sm:py-2"
          >
            Back to Home
          </a>
        </div>
        <div className="w-full bg-[#003249] py-2">
          <div className="mx-auto flex max-w-[1320px] items-center gap-3.5 px-4 sm:px-6">
            <img src="/real/US-FDIC-Logo-White.svg" alt="FDIC Logo" className="h-3.5 w-auto object-contain" />
            <p className="text-[11px] font-semibold italic text-white">
              FDIC-Insured - Backed by the full faith and credit of the U.S. Government
            </p>
          </div>
        </div>
      </header>
    </>
  );
}

export function AuthFooter() {
  return (
    <footer className="mt-auto border-t-4 border-[#007db6] bg-[#001b2c] text-white">
      <div className="mx-auto max-w-[1320px] px-4 py-9 sm:px-6">
        <div className="flex flex-col gap-6 border-b border-white/10 pb-7 sm:flex-row sm:items-center sm:justify-between">
          <img src="/boc-logo-rev.svg" alt="Banc of California" className="h-9 w-auto object-contain" />
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[11px] font-semibold text-white/65">
            {["Privacy Policy", "Terms of Use", "Information Security", "Accessibility", "FDIC Information"].map((l) => (
              <a key={l} href="#" className="transition-colors hover:text-white">
                {l}
              </a>
            ))}
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/70">
            <img
              src="/real/Equal-Housing-FDIC.svg"
              alt="Equal Housing Lender · Member FDIC"
              className="h-10 w-auto object-contain opacity-90"
            />
            <span className="text-white/40">Routing 122 238 200</span>
          </div>
          <p className="text-[10px] leading-relaxed text-white/35">
            © 2026 Banc of California. All rights reserved. 3 MacArthur Place, Santa Ana, CA 92707.
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Split screen scaffold shared by sign-in and account opening. */
export function AuthScaffold({
  breadcrumb,
  aside,
  children,
}: {
  breadcrumb: string[];
  aside: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#eef2f4]">
      <AuthHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 sm:py-12 lg:py-16">
          <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5b6770]">
            <a href="#" className="transition-colors hover:text-[#007db6]">
              Home
            </a>
            {breadcrumb.map((crumb, i) => (
              <span key={crumb} className="flex items-center gap-2">
                <span className="text-[#b7c1c7]">/</span>
                <span className={i === breadcrumb.length - 1 ? "text-[#011a29]" : ""}>{crumb}</span>
              </span>
            ))}
          </nav>
          <div className="grid overflow-hidden bg-white shadow-[0_30px_70px_-40px_rgba(1,26,41,0.45)] ring-1 ring-black/5 lg:grid-cols-[0.82fr_1.18fr]">
            {aside}
            <div className="p-6 sm:p-9 lg:p-12">{children}</div>
          </div>
          <p className="mt-6 flex items-start justify-center gap-2 text-center text-[11px] leading-relaxed text-[#5b6770]">
            <LockKeyIcon />
            <span className="max-w-2xl">
              For security, Banc of California will never ask for your password, one-time code, or
              account number by email, text, or phone.
            </span>
          </p>
        </div>
      </main>
      <AuthFooter />
    </div>
  );
}

function LockKeyIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-[#007db6]" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="1.8" />
      <path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" />
    </svg>
  );
}

/** Navy brand panel used beside both forms. */
export function AuthAside({
  eyebrow,
  title,
  body,
  bullets,
  image,
}: {
  eyebrow: string;
  title: ReactNode;
  body: string;
  bullets: string[];
  image: string;
}) {
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#01283c] p-10 text-white lg:flex lg:p-12">
      <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
      <div className="absolute inset-0 bg-gradient-to-br from-[#011a29]/95 via-[#013248]/85 to-[#00597f]/70" />
      <svg viewBox="0 0 600 300" className="pointer-events-none absolute -bottom-6 left-0 h-64 w-[130%] opacity-30" fill="none" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            d="M0 150 C 100 110, 200 190, 300 150 S 500 110, 600 150"
            stroke="#30bced"
            strokeWidth={i === 0 ? 2 : 1}
            transform={`translate(0 ${i * 22})`}
            opacity={1 - i * 0.15}
          />
        ))}
      </svg>
      <div className="relative">
        <span className="inline-flex items-center gap-2 border border-[#30bced]/50 bg-[#30bced]/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#a6e4f9]">
          <ShieldIcon className="h-3.5 w-3.5" />
          Member FDIC
        </span>
        <p className="mt-7 text-[11px] font-extrabold uppercase tracking-[0.28em] text-[#7ed3f2]">{eyebrow}</p>
        <h2 className="mt-3 font-display text-[2.35rem] font-black uppercase leading-[1.02] tracking-tight text-white">
          {title}
        </h2>
        <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/70">{body}</p>
        <ul className="mt-8 space-y-3.5">
          {bullets.map((b) => (
            <li key={b} className="flex items-start gap-3 text-[13px] leading-snug text-white/85">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#30bced]/20 text-[#7ed3f2]">
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden>
                  <path d="m4.5 12.5 5 5 10-11" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              {b}
            </li>
          ))}
        </ul>
      </div>
      <div className="relative mt-12 border-t border-white/15 pt-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#7ed3f2]">Need a hand?</p>
        <a href="tel:+18777702262" className="mt-1.5 block text-lg font-bold text-white">
          877-770-BANC (2262)
        </a>
        <p className="mt-1 text-[11px] text-white/45">Mon–Fri 6am–7pm PT · Sat 8am–4pm PT</p>
      </div>
    </aside>
  );
}
