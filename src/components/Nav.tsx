import { useState } from "react";
import { NAV_LINKS, SIGN_IN_OPTIONS } from "../data";
import {
  ArrowRight,
  ChevronDown,
  CloseIcon,
  LockKeyIcon,
  MapPin,
  MenuIcon,
  PhoneIcon,
  SearchIcon,
} from "./icons";

export function Nav() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [hoaOpen, setHoaOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <header className="sticky top-0 z-50 w-full bg-[#003c57] text-white shadow-md">
      {/* 1. Top Secondary Header Row (Matches .secondary-header-container on #003c57) */}
      <div className="mx-auto max-w-[1200px] px-4 pt-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 text-[12px] font-semibold tracking-wide">
          <a
            href="tel:+18777702262"
            className="inline-flex items-center gap-1.5 py-1.5 text-white/95 transition-colors hover:text-[#30bced]"
          >
            <PhoneIcon className="h-3.5 w-3.5 text-white" />
            <span>877-770-BANC (2262)</span>
          </a>

          <a
            href="#/locations"
            className="hidden items-center gap-1.5 py-1.5 uppercase text-white/95 transition-colors hover:text-[#30bced] sm:inline-flex"
          >
            <MapPin className="h-3.5 w-3.5 text-white" />
            <span>LOCATIONS</span>
          </a>

          {/* HOA SERVICES (2px solid #fff outlined button matching .top_menu_hoa_services) */}
          <div
            className="relative hidden md:block"
            onMouseEnter={() => setHoaOpen(true)}
            onMouseLeave={() => setHoaOpen(false)}
          >
            <button
              type="button"
              onClick={() => setHoaOpen(!hoaOpen)}
              className="inline-flex items-center gap-2 border-2 border-white px-3.5 py-1.5 text-[11.5px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-white hover:text-[#003c57]"
            >
              <span>HOA SERVICES</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {hoaOpen && (
              <div className="absolute right-0 top-full z-50 w-72 pt-1.5">
                <div className="anim-modal border-t-2 border-[#007db6] bg-white py-2 text-left text-[#011a29] shadow-2xl">
                  <a
                    href="#/signin/personal"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-[#007db6] hover:text-white"
                  >
                    <LockKeyIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Homeowner – Make a Payment</span>
                  </a>
                  <a
                    href="#/signin/business"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-[#007db6] hover:text-white"
                  >
                    <LockKeyIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>HOA Management – Login</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* SIGN IN (2px solid #fff outlined button matching .online-banking-menu) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSignInOpen(!signInOpen)}
              onBlur={() => setTimeout(() => setSignInOpen(false), 220)}
              className="inline-flex items-center gap-2 border-2 border-white px-3.5 py-1.5 text-[11.5px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-white hover:text-[#003c57]"
            >
              <LockKeyIcon className="h-3.5 w-3.5" />
              <span>SIGN IN</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {signInOpen && (
              <div className="anim-modal absolute right-0 top-full z-50 mt-1.5 w-80 rounded-xs border-t-4 border-[#007db6] bg-white py-2 text-left normal-case tracking-normal text-[#011a29] shadow-2xl">
                <div className="border-b border-[#dddbdb] px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#5b6770]">
                  Online Banking Sign In
                </div>
                <div className="py-1">
                  {SIGN_IN_OPTIONS.map((opt) => (
                    <a
                      key={opt.label}
                      href={opt.href}
                      className="flex items-center justify-between px-4 py-2 text-xs font-semibold transition-colors hover:bg-[#007db6] hover:text-white"
                    >
                      <span className="flex items-center gap-2">
                        <LockKeyIcon className="h-3.5 w-3.5 opacity-75" />
                        {opt.label}
                      </span>
                      <span className="text-[10px] font-normal uppercase opacity-75">{opt.category}</span>
                    </a>
                  ))}
                </div>

                <div className="border-t border-[#dddbdb] bg-[#f7f9fa] px-4 py-2.5">
                  <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#5b6770]">
                    Interactive Demo Account Dashboards
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-bold">
                    <a
                      href="#/dashboard/checking"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      Personal Checking
                    </a>
                    <a
                      href="#/dashboard/savings"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      High-Yield Savings
                    </a>
                    <a
                      href="#/dashboard/cd"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      12-Month CD
                    </a>
                    <a
                      href="#/dashboard/mortgage"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      Home Mortgage
                    </a>
                    <a
                      href="#/dashboard/business-checking"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      Business Checking
                    </a>
                    <a
                      href="#/dashboard/business-savings"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      Business Reserve
                    </a>
                    <a
                      href="#/dashboard/business-card"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      BancEdge® Card
                    </a>
                    <a
                      href="#/dashboard/business-credit"
                      className="rounded bg-white px-2 py-1.5 text-[#011a29] ring-1 ring-gray-200 hover:text-[#007db6] hover:ring-[#007db6]"
                    >
                      Credit Line
                    </a>
                  </div>
                </div>

                <div className="border-t border-[#dddbdb] pt-1">
                  <a
                    href="#/dashboard"
                    className="flex items-center justify-between px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#007db6] transition-colors hover:bg-[#f0f8fc]"
                  >
                    <span>All Accounts Overview</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href="#/open-account"
                    className="flex items-center justify-between px-4 py-2 text-[11px] font-bold text-[#011a29] transition-colors hover:text-[#007db6]"
                  >
                    <span>Enroll – Personal & Business Online</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Navigation Row on #003c57 with Official Reversed Logo */}
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 pb-5 pt-2 sm:px-6">
        <a href="#" className="flex items-center" aria-label="Banc of California Home">
          <img
            src="/boc-logo-rev.svg"
            alt="Banc of California Logo"
            width={255}
            height={68}
            className="h-11 w-auto object-contain sm:h-[54px]"
          />
        </a>

        {/* Desktop Main Menu */}
        <nav className="hidden items-center lg:flex" aria-label="Global: Main Menu">
          {NAV_LINKS.map((item) => (
            <div
              key={item.label}
              className="relative"
              onMouseEnter={() => setActiveDropdown(item.label)}
              onMouseLeave={() => setActiveDropdown(null)}
            >
              <a
                href={item.href}
                className="inline-flex items-center gap-1 px-4 py-2.5 text-[15px] font-normal text-white transition-colors hover:text-[#30bced]"
              >
                <span>{item.label}</span>
              </a>

              {/* Real Banc of California Mega Menu with Authentic Pictograms, Icons & Logos */}
              {activeDropdown === item.label && (
                <div className="fixed inset-x-0 top-[118px] z-50 mx-auto max-w-[1200px] px-4 pt-1">
                  <div className="anim-modal overflow-hidden rounded-b-md border-t-4 border-[#007db6] bg-white text-left text-[#011a29] shadow-[0_30px_70px_-20px_rgba(1,26,41,0.55)]">
                    <div className="grid grid-cols-12 gap-6 p-7">
                      {/* Left Pictogram Feature Column */}
                      <div className="col-span-3 flex flex-col justify-between border-r border-[#e5eaee] pr-6">
                        <div>
                          {item.pictogram && (
                            <img
                              src={item.pictogram}
                              alt={`${item.label} Pictogram`}
                              className="mb-4 h-20 w-auto object-contain"
                            />
                          )}
                          <h3 className="font-display text-lg font-extrabold text-[#011a29]">
                            {item.subgroups[0]?.title ?? item.label}
                          </h3>
                          {item.subgroups[0]?.subtitle && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5b6770]">
                              {item.subgroups[0].subtitle}
                            </p>
                          )}
                        </div>

                        <div className="mt-6 rounded-md bg-[#001b2c] p-4 text-white">
                          <img
                            src="/real/BWS-Tag-Reversed_Transparent_noPadding_b.png"
                            alt="Banc With Strength"
                            className="h-8 w-auto object-contain"
                          />
                          <p className="mt-2 text-[11px] font-semibold text-[#7ed3f2]">
                            {item.featured ?? "National Reach, Local Expertise"}
                          </p>
                        </div>
                      </div>

                      {/* Subgroups Columns */}
                      <div
                        className={`col-span-9 grid gap-7 ${
                          item.subgroups.length === 1
                            ? "grid-cols-1"
                            : item.subgroups.length === 2
                              ? "grid-cols-2"
                              : "grid-cols-3"
                        }`}
                      >
                        {item.subgroups.map((group) => (
                          <div key={group.title} className="flex flex-col justify-between">
                            <div>
                              <h4 className="mb-3 border-b border-[#e5eaee] pb-2 text-xs font-extrabold uppercase tracking-wider text-[#003c57]">
                                {group.title}
                              </h4>
                              <ul className="space-y-3.5">
                                {group.links.map((link) => (
                                  <li key={link.name}>
                                    <a
                                      href={link.href ?? "#/dashboard"}
                                      className="group flex items-start gap-3 rounded-sm p-1.5 transition-colors hover:bg-[#f4f8fb]"
                                    >
                                      {link.icon && (
                                        <img
                                          src={link.icon}
                                          alt=""
                                          className="mt-0.5 h-8 w-8 shrink-0 object-contain"
                                        />
                                      )}
                                      <div className="min-w-0 flex-1">
                                        {link.logo && (
                                          <img
                                            src={link.logo}
                                            alt={link.name}
                                            className="mb-1.5 h-6 w-auto object-contain"
                                          />
                                        )}
                                        {link.image && (
                                          <img
                                            src={link.image}
                                            alt={link.name}
                                            className="mb-2 h-20 w-full rounded-xs object-cover"
                                          />
                                        )}
                                        <div className="text-[13px] font-bold text-[#011a29] transition-colors group-hover:text-[#007db6]">
                                          {link.name}
                                        </div>
                                        <div className="mt-0.5 text-[11px] leading-snug text-[#5b6770]">
                                          {link.desc}
                                        </div>
                                      </div>
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {group.keyLinks && group.keyLinks.length > 0 && (
                              <div className="mt-4 border-t border-[#e5eaee] pt-3">
                                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#5b6770]">
                                  Key Links:
                                </span>
                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                                  {group.keyLinks.map((kl) => (
                                    <a
                                      key={kl}
                                      href="#/dashboard"
                                      className="text-[11px] font-bold text-[#007db6] hover:underline"
                                    >
                                      {kl}
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Search Icon */}
          <button
            type="button"
            onClick={() => setSearchOpen(!searchOpen)}
            aria-label="Search Banc of California"
            className="ml-2 p-2.5 text-white transition-colors hover:text-[#30bced]"
          >
            <SearchIcon className="h-4.5 w-4.5" />
          </button>
        </nav>

        {/* Mobile Hamburger */}
        <div className="flex items-center gap-2 lg:hidden">
          <a
            href="#/dashboard"
            className="border border-white/60 px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-white"
          >
            Online Banking
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Global: Main Menu"
            className="p-2 text-white"
          >
            {mobileMenuOpen ? <CloseIcon className="h-6 w-6" /> : <MenuIcon className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Expandable Search Drawer */}
      {searchOpen && (
        <div className="anim-section border-t border-white/15 bg-[#002b3f] px-6 py-4">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <SearchIcon className="h-5 w-5 text-[#30bced]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="How Can we Help you? Enter term you would like to search for..."
              className="w-full bg-transparent text-sm text-white placeholder-white/55 focus:outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="bg-[#007db6] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#30bced] hover:text-[#001b2c]"
            >
              Search
            </button>
          </div>
        </div>
      )}

      {/* 3. Authentic FDIC Disclaimer Wrapper (#fdic-landing-page-disclaimer-wrapper on #003249) */}
      <div className="w-full bg-[#003249] py-2.5">
        <div className="mx-auto flex max-w-[1200px] items-center gap-4 px-4 sm:px-6">
          <div className="flex w-[44px] shrink-0 flex-col justify-center">
            <img
              src="/real/US-FDIC-Logo-White.svg"
              alt="FDIC Logo"
              className="h-auto w-full object-contain"
            />
          </div>
          <p className="text-[11px] font-semibold italic leading-tight text-white">
            FDIC-Insured - Backed by the full faith and credit of the U.S. Government
          </p>
        </div>
      </div>

      {/* Mobile Accordion Menu */}
      {mobileMenuOpen && (
        <div className="border-t border-white/15 bg-[#002b3f] px-4 py-6 text-white shadow-2xl lg:hidden">
          <div className="space-y-4">
            {NAV_LINKS.map((item) => (
              <div key={item.label} className="border-b border-white/10 pb-3">
                <div className="mb-2 text-sm font-extrabold uppercase tracking-wider text-[#30bced]">
                  {item.label}
                </div>
                <div className="grid grid-cols-1 gap-1.5 pl-2">
                  {item.subgroups.flatMap((g) => g.links).map((link) => (
                    <a
                      key={link.name}
                      href={link.href ?? "#/dashboard"}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block py-1 text-xs font-medium text-white/90 hover:text-white"
                    >
                      {link.name}
                    </a>
                  ))}
                </div>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <a
                href="#/signin"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center border-2 border-white py-2.5 text-xs font-extrabold uppercase tracking-wider text-white"
              >
                Sign In
              </a>
              <a
                href="#/open-account"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center bg-[#007db6] py-2.5 text-xs font-extrabold uppercase tracking-wider text-white"
              >
                Open Account
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
