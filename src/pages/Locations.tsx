import { useMemo, useState } from "react";
import { Nav } from "../components/Nav";
import { Footer } from "../components/Footer";
import { MapPin, PhoneIcon, SearchIcon } from "../components/icons";
import { ClockIcon } from "../components/dashboard/DashboardIcons";

type Branch = {
  id: string;
  name: string;
  city: string;
  zip: string;
  address: string;
  phone: string;
  lobby: string;
  driveUp: string;
  services: string[];
  flagship?: boolean;
};

const BRANCHES: Branch[] = [
  {
    id: "b1",
    name: "Santa Ana Headquarters",
    city: "Santa Ana",
    zip: "92707",
    address: "3 MacArthur Place, Santa Ana, CA 92707",
    phone: "(714) 555-0100",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "Mon–Fri · 8:30 AM – 6:00 PM · Sat 9:00 AM – 1:00 PM",
    services: ["ATM", "Business Banking", "Mortgage", "Safe Deposit", "Notary"],
    flagship: true,
  },
  {
    id: "b2",
    name: "Irvine Spectrum",
    city: "Irvine",
    zip: "92618",
    address: "770 Spectrum Center Dr, Irvine, CA 92618",
    phone: "(949) 555-0148",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM · Sat 9:00 AM – 1:00 PM",
    driveUp: "Mon–Sat · 8:30 AM – 6:00 PM",
    services: ["ATM", "Business Banking", "Private Banking"],
  },
  {
    id: "b3",
    name: "Newport Beach — Fashion Island",
    city: "Newport Beach",
    zip: "92660",
    address: "1100 Newport Center Dr, Newport Beach, CA 92660",
    phone: "(949) 555-0173",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "ATM only · 24 hours",
    services: ["ATM", "Private Banking", "Mortgage", "Safe Deposit"],
  },
  {
    id: "b4",
    name: "Downtown Los Angeles",
    city: "Los Angeles",
    zip: "90017",
    address: "633 W 5th St, Los Angeles, CA 90017",
    phone: "(213) 555-0126",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "Mon–Fri · 9:00 AM – 5:00 PM",
    services: ["ATM", "Business Banking", "Commercial Lending", "Treasury"],
  },
  {
    id: "b5",
    name: "Pasadena — Lake Avenue",
    city: "Pasadena",
    zip: "91106",
    address: "595 E Colorado Blvd, Pasadena, CA 91106",
    phone: "(626) 555-0159",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM · Sat 9:00 AM – 1:00 PM",
    driveUp: "Mon–Sat · 8:30 AM – 6:00 PM",
    services: ["ATM", "Mortgage", "Safe Deposit"],
  },
  {
    id: "b6",
    name: "Long Beach — Pine Avenue",
    city: "Long Beach",
    zip: "90802",
    address: "200 Pine Ave, Long Beach, CA 90802",
    phone: "(562) 555-0114",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "ATM only · 24 hours",
    services: ["ATM", "Business Banking"],
  },
  {
    id: "b7",
    name: "San Diego — Mission Valley",
    city: "San Diego",
    zip: "92108",
    address: "1640 Camino del Rio N, San Diego, CA 92108",
    phone: "(619) 555-0161",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM · Sat 9:00 AM – 1:00 PM",
    driveUp: "Mon–Sat · 8:30 AM – 6:00 PM",
    services: ["ATM", "Business Banking", "Mortgage", "Notary"],
  },
  {
    id: "b8",
    name: "San Jose — Santana Row",
    city: "San Jose",
    zip: "95128",
    address: "3055 Olin Ave, San Jose, CA 95128",
    phone: "(408) 555-0137",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "Mon–Fri · 9:00 AM – 5:00 PM",
    services: ["ATM", "Technology Banking", "Business Banking"],
  },
  {
    id: "b9",
    name: "San Francisco — Financial District",
    city: "San Francisco",
    zip: "94111",
    address: "425 California St, San Francisco, CA 94111",
    phone: "(415) 555-0192",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "ATM only · 24 hours",
    services: ["ATM", "Private Banking", "Commercial Lending"],
  },
  {
    id: "b10",
    name: "Sacramento — Capitol Mall",
    city: "Sacramento",
    zip: "95814",
    address: "555 Capitol Mall, Sacramento, CA 95814",
    phone: "(916) 555-0145",
    lobby: "Mon–Fri · 9:00 AM – 5:00 PM",
    driveUp: "Mon–Fri · 8:30 AM – 5:30 PM",
    services: ["ATM", "Government Banking", "Business Banking"],
  },
];

export function Locations() {
  const [query, setQuery] = useState("");
  const [serviceFilter, setServiceFilter] = useState("All");

  const services = useMemo(
    () => ["All", ...Array.from(new Set(BRANCHES.flatMap((b) => b.services))).sort()],
    [],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BRANCHES.filter((b) => {
      if (serviceFilter !== "All" && !b.services.includes(serviceFilter)) return false;
      if (!q) return true;
      return `${b.name} ${b.city} ${b.zip} ${b.address}`.toLowerCase().includes(q);
    });
  }, [query, serviceFilter]);

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#011a29]">
      <Nav />

      {/* Hero strip */}
      <section className="bg-[#003249] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#7ed3f2]">
            Locations & Hours
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">
            Find a branch or ATM near you
          </h1>
          <p className="mt-2 max-w-xl text-[13.5px] text-white/70">
            60+ offices and loan production centers across California, plus fee-free access to
            55,000+ Allpoint® ATMs nationwide. Call ahead to confirm branch and ATM hours.
          </p>

          <div className="mt-6 flex max-w-xl items-center gap-2 rounded-full bg-white p-1.5 shadow-lg">
            <SearchIcon className="ml-2.5 h-4.5 w-4.5 shrink-0 text-[#007db6]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by city, ZIP, or branch name…"
              className="w-full bg-transparent text-[13.5px] text-[#011a29] outline-none placeholder:text-[#8fa0aa]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="shrink-0 rounded-full bg-[#eef2f4] px-3 py-1.5 text-[11px] font-bold text-[#51606c]"
              >
                Clear
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {services.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setServiceFilter(s)}
                className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold transition-colors ${
                  serviceFilter === s
                    ? "bg-[#30bced] text-[#001b2c]"
                    : "bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Results */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-10 sm:px-6">
        <p className="text-[12px] font-semibold text-[#7a8894]">
          {results.length} location{results.length === 1 ? "" : "s"} found
          {query && (
            <>
              {" "}
              for “<span className="text-[#011a29]">{query}</span>”
            </>
          )}
        </p>

        {results.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#e2e7ec] bg-[#f7f9fa] px-6 py-14 text-center">
            <MapPin className="mx-auto h-8 w-8 text-[#b6c4cd]" />
            <p className="mt-3 font-display text-lg font-bold text-[#12242f]">No branches match your search</p>
            <p className="mx-auto mt-1 max-w-sm text-[12.5px] text-[#7a8894]">
              Try a city name or ZIP code — or call us at 877-770-BANC (2262) and we'll point you to
              the nearest office or fee-free ATM.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {results.map((b) => (
              <article
                key={b.id}
                className="flex flex-col rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)] transition-all hover:-translate-y-0.5 hover:border-[#007db6] hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-[15.5px] font-bold leading-snug text-[#12242f]">
                    {b.name}
                  </h2>
                  {b.flagship && (
                    <span className="shrink-0 rounded-full bg-[#fdf3cb] px-2.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[#9b6d00]">
                      HQ
                    </span>
                  )}
                </div>
                <p className="mt-1.5 flex items-start gap-1.5 text-[12.5px] text-[#51606c]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007db6]" />
                  {b.address}
                </p>
                <a
                  href={`tel:${b.phone.replace(/[^0-9]/g, "")}`}
                  className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#007db6] hover:underline"
                >
                  <PhoneIcon className="h-3.5 w-3.5" />
                  {b.phone}
                </a>

                <dl className="mt-4 space-y-2 border-t border-[#f0f3f6] pt-3.5 text-[11.5px]">
                  <div className="flex gap-2">
                    <ClockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7a8894]" />
                    <div>
                      <dt className="font-bold text-[#12242f]">Lobby</dt>
                      <dd className="text-[#51606c]">{b.lobby}</dd>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <ClockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7a8894]" />
                    <div>
                      <dt className="font-bold text-[#12242f]">Drive-up / ATM</dt>
                      <dd className="text-[#51606c]">{b.driveUp}</dd>
                    </div>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {b.services.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-[#eef2f4] px-2.5 py-0.5 text-[10px] font-bold text-[#51606c]"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-full border border-[#007db6] py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#007db6] transition-colors hover:bg-[#007db6] hover:text-white"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Get directions
                </a>
              </article>
            ))}
          </div>
        )}

        <div className="mt-10 rounded-xl bg-[#001b2c] px-6 py-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold">Can't find a branch nearby?</h2>
            <p className="mt-1 max-w-lg text-[12.5px] text-white/65">
              Bank from anywhere with online and mobile banking — deposits, transfers, Zelle®, and
              card controls included.
            </p>
          </div>
          <a
            href="#/open-account"
            className="mt-4 inline-block shrink-0 rounded-full bg-[#007db6] px-6 py-3 text-[11.5px] font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#30bced] hover:text-[#001b2c] sm:mt-0"
          >
            Open an account
          </a>
        </div>
      </main>

      <Footer />
    </div>
  );
}
