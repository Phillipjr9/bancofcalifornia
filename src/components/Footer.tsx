import { FOOTER_COLUMNS } from "../data";
import { SOCIAL_GLYPHS } from "./icons";

const SOCIAL_LINKS = ["Facebook", "X", "LinkedIn", "Instagram"] as const;

export function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="w-full border-t-4 border-[#007db6] bg-[#001b2c] pb-12 pt-16 text-white lg:pb-8 lg:pt-12">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
        {/* Top Footer: Logo + Back to Top */}
        <div className="flex flex-col items-start justify-between gap-6 border-b border-white/15 pb-10 sm:flex-row sm:items-center lg:pb-7">
          <a href="/" className="inline-block">
            <img
              src="/boc-logo-rev.svg"
              alt="Banc of California"
              className="h-10 sm:h-12 w-auto object-contain"
            />
          </a>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-extrabold uppercase tracking-[0.12em]">
            <a href="#/dashboard/checking" className="text-white/80 transition-colors hover:text-[#30bced]">
              Personal Checking
            </a>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden />
            <a href="#/dashboard/business-checking" className="text-white/80 transition-colors hover:text-[#30bced]">
              Business Checking
            </a>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden />
            <a href="#/signin" className="text-white/80 transition-colors hover:text-[#30bced]">
              Sign In
            </a>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden />
            <a href="#/open-account" className="text-white/80 transition-colors hover:text-[#30bced]">
              Open an Account
            </a>
          </div>

          <button
            onClick={scrollToTop}
            className="flex items-center gap-2 py-2 px-4 border border-white/40 hover:border-white text-xs uppercase font-extrabold tracking-widest text-white transition-colors"
          >
            <span>Back To Top</span>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Link Columns Grid */}
        <div className="grid grid-cols-1 gap-10 border-b border-white/15 py-12 md:grid-cols-2 lg:grid-cols-4 lg:py-9 xl:gap-12">
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-white mb-5">
                {col.title}
              </h4>
              <ul className="space-y-3">
                {col.links.map((link) => {
                  const dest =
                    link === "Locations"
                      ? "#/locations"
                      : link.includes("Personal")
                        ? "#/dashboard/checking"
                        : link.includes("Business") || link.includes("Industry")
                          ? "#/dashboard/business-checking"
                          : link.includes("Private")
                            ? "#/dashboard/business-savings"
                            : "#/signin";
                  return (
                    <li key={link}>
                      <a
                        href={dest}
                        className="text-xs sm:text-[13px] text-white/75 hover:text-white transition-colors"
                      >
                        {link}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {/* Social Links Column */}
          <div>
            <h4 className="text-sm font-extrabold uppercase tracking-wider text-white mb-5">
              Connect With Us
            </h4>
            <div className="flex items-center space-x-3 mb-6">
              {SOCIAL_LINKS.map((s) => (
                <a
                  key={s}
                  href="#"
                  aria-label={s}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 text-white/80 hover:text-white hover:border-white transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d={SOCIAL_GLYPHS[s]} />
                  </svg>
                </a>
              ))}
            </div>
            <p className="text-[11px] text-white/50 leading-relaxed">
              *By clicking this link, you will be redirected to a third-party website. Banc of California is not responsible for the content, links, privacy policy or security of this website.
            </p>
          </div>
        </div>

        {/* Legal & Regulatory Bottom Row */}
        <div className="flex flex-col items-start justify-between gap-6 pt-8 text-xs text-white/60 md:flex-row md:items-center lg:pt-6">
          <div>
            <p className="leading-relaxed">
              &copy; 2026 Banc of California. All Rights Reserved.
              <br />
              Routing Number: 122 238 200
              <br />
              3 MacArthur Place, Santa Ana, CA 92707
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <img
              src="/real/Equal-Housing-FDIC.svg"
              alt="Equal Housing Lender · Member FDIC"
              className="h-11 w-auto object-contain opacity-90"
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
