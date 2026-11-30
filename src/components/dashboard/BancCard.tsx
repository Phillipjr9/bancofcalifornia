import { useState } from "react";

/**
 * Authentic Banc of California Card Visuals:
 * - `variant="debit"`: Vertical portrait Debit Mastercard matching the official
 *   Banc of California debit card (real gold ring mark `/real/BOC-Gold-Rings.svg`,
 *   radial halftone dot pattern, multicolor "Experience the Difference" C-arc,
 *   vertical EMV chip + contactless waves, lowercase "debit", and Mastercard circles).
 * - `variant="commercial"`: Horizontal Virtual / Commercial Mastercard matching
 *   the Banc of California virtual card screen (real gold ring mark + single-line
 *   "BANC OF CALIFORNIA", concentric dotted ring motif, and silver Mastercard mark).
 */
export function BancCard({
  holder,
  last4,
  expiry,
  frozen = false,
  variant = "debit",
  productLabel,
  className = "",
}: {
  holder: string;
  last4: string;
  expiry: string;
  frozen?: boolean;
  variant?: "debit" | "commercial";
  productLabel?: string;
  className?: string;
}) {
  const [showBack, setShowBack] = useState(false);

  if (variant === "commercial") {
    return (
      <div
        className={`relative mx-auto w-full max-w-[340px] select-none pt-2 ${
          frozen ? "grayscale opacity-80" : ""
        } ${className}`}
        role="img"
        aria-label={`Banc of California commercial virtual card ending ${last4} for ${holder}`}
      >
        {/* Subtle tilted backing card shadow */}
        <div
          className="pointer-events-none absolute inset-x-3 top-0 aspect-[1.586/1] -rotate-2 rounded-[14px] bg-[#dbe7f3]"
          aria-hidden
        />

        <div
          className="card-gleam-host relative aspect-[1.586/1] w-full overflow-hidden rounded-[14px] shadow-[0_18px_38px_-14px_rgba(1,26,41,0.55)]"
          style={{
            background:
              "radial-gradient(circle at 38% 52%, #005885 0%, #003b5c 48%, #00243a 100%)",
          }}
        >
          <span className="card-gleam-shine z-20" aria-hidden />
          {/* Concentric arc & dotted pattern matching the Virtual Card screenshot */}
          <svg
            viewBox="0 0 360 227"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
          >
            {/* Left concentric rings */}
            {[55, 68, 82, 96, 110, 124].map((r) => (
              <circle
                key={r}
                cx="34"
                cy="118"
                r={r}
                fill="none"
                stroke="#187bb0"
                strokeOpacity="0.28"
                strokeWidth="5"
              />
            ))}
            {/* Right concentric dotted rings */}
            {[48, 60, 72, 84, 96, 108, 120].map((r) => (
              <circle
                key={`d-${r}`}
                cx="265"
                cy="110"
                r={r}
                fill="none"
                stroke="#298ec4"
                strokeOpacity="0.32"
                strokeWidth="2"
                strokeDasharray="1.5 6"
                strokeLinecap="round"
              />
            ))}
          </svg>

          {/* Top-left: REAL Gold Rings SVG + single-line BANC OF CALIFORNIA */}
          <div className="relative z-10 flex items-center gap-2.5 px-6 pt-6">
            <img
              src="/real/BOC-Gold-Rings.svg"
              alt=""
              className="h-7 w-7 shrink-0 object-contain"
            />
            <span className="font-display text-[13px] font-extrabold uppercase tracking-[0.06em] text-white">
              BANC OF CALIFORNIA
            </span>
          </div>

          {/* Optional subtle card metadata */}
          <div className="absolute bottom-5 left-6 z-10 text-left">
            <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-white/80">
              •••• {last4}
            </p>
            <p className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-white/55">
              {holder} · {expiry}
            </p>
          </div>

          {/* Bottom-right: Silver Mastercard circles + wordmark */}
          <div className="absolute bottom-4 right-5 z-10 flex flex-col items-center">
            <div className="flex items-center">
              <span className="h-8 w-8 rounded-full border border-white/60 bg-[#8d9094]/90" />
              <span className="-ml-3 h-8 w-8 rounded-full border border-white/60 bg-[#c8cacd]/90" />
            </div>
            <span className="mt-0.5 font-sans text-[10px] font-semibold tracking-tight text-white">
              mastercard
            </span>
          </div>

          {frozen && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#061826]/65 backdrop-blur-[1px]">
              <span className="rounded-full border border-white/40 bg-[#061826]/90 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white">
                Card Locked
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------
     PORTRAIT VERTICAL DEBIT CARD (matches the uploaded Banc of California debit card)
     ------------------------------------------------------------------------ */
  return (
    <div
      className={`card-gleam-host relative mx-auto aspect-[0.635/1] w-full max-w-[262px] select-none overflow-hidden rounded-[18px] shadow-[0_22px_48px_-16px_rgba(1,26,41,0.65)] transition-all duration-500 ${
        frozen ? "grayscale opacity-80" : ""
      } ${className}`}
      style={{
        background:
          "radial-gradient(110% 85% at 72% 46%, #134b8a 0%, #0d3769 48%, #0b2951 82%, #092244 100%)",
      }}
      role="button"
      tabIndex={0}
      aria-label={`Banc of California debit card ${showBack ? "back" : "front"} ending ${last4} for ${holder}`}
      onClick={() => setShowBack((prev) => !prev)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setShowBack((prev) => !prev);
        }
      }}
    >
      <div
        className="relative h-full w-full transition-transform duration-700"
        style={{
          transformStyle: "preserve-3d",
          transform: showBack ? "rotateY(180deg)" : "rotateY(0deg)",
        }}
      >
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
        >
          <span className="card-gleam-shine z-20" aria-hidden />
          {/* Radial halftone dots concentrated around the right C-ring */}
          <svg
            viewBox="0 0 262 412"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
          >
            {[78, 88, 98, 108, 118, 128, 138, 148, 158, 168].map((r, idx) => (
              <circle
                key={r}
                cx="192"
                cy="192"
                r={r}
                fill="none"
                stroke="#2f7fd1"
                strokeOpacity={Math.max(0.12, 0.55 - idx * 0.045)}
                strokeWidth={idx < 4 ? "3.2" : "2.2"}
                strokeDasharray="0.8 7.5"
                strokeLinecap="round"
              />
            ))}
          </svg>

          {/* Top-left: REAL Banc of California Gold Rings SVG + stacked BANC OF / CALIFORNIA */}
          <div className="relative z-10 flex items-center gap-3 px-6 pt-7">
            <img
              src="/real/BOC-Gold-Rings.svg"
              alt=""
              className="h-9 w-9 shrink-0 object-contain drop-shadow-xs"
            />
            <div className="font-display text-[13px] font-extrabold uppercase leading-[1.12] tracking-[0.04em] text-white">
              BANC OF
              <br />
              CALIFORNIA
            </div>
          </div>

          {/* Right-center: Multicolor segmented C-ring + "Experience the Difference" */}
          <div
            className="pointer-events-none absolute right-[-22px] top-[108px] flex h-[172px] w-[172px] items-center justify-center"
            aria-hidden
          >
            <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
              {[
                { color: "#061b3a", from: 8, to: 52 },
                { color: "#1c82c8", from: -42, to: 6 },
                { color: "#72caf0", from: -90, to: -44 },
                { color: "#7bbb42", from: -140, to: -92 },
                { color: "#de7526", from: -176, to: -142 },
                { color: "#f1a81b", from: 138, to: 183 },
              ].map((seg, i) => {
                const r = 78;
                const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
                const x1 = 100 + r * Math.cos(rad(seg.from));
                const y1 = 100 + r * Math.sin(rad(seg.from));
                const x2 = 100 + r * Math.cos(rad(seg.to));
                const y2 = 100 + r * Math.sin(rad(seg.to));
                return (
                  <path
                    key={i}
                    d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="7"
                  />
                );
              })}
            </svg>

            <div className="relative -translate-x-2 text-center">
              <span className="block font-sans text-[11px] font-medium tracking-[0.01em] text-[#35b6ed]">
                Experience the
              </span>
              <span
                className="mt-0.5 block text-[26px] leading-none text-white"
                style={{ fontFamily: "'Yellowtail', 'Brush Script MT', cursive" }}
              >
                Difference
              </span>
            </div>
          </div>

          {/* Contactless Waves + Vertical Metallic EMV Chip */}
          <div className="absolute bottom-[60px] left-[88px] z-10 flex flex-col items-center">
            {/* Contactless icon */}
            <svg
              viewBox="0 0 28 24"
              className="mb-2.5 h-6 w-7 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M6 15.5c1.8-2.1 1.8-4.9 0-7" />
              <path d="M10.5 17.8c2.9-3.4 2.9-8.2 0-11.6" />
              <path d="M15 20.2c4-4.8 4-11.6 0-16.4" />
              <path d="M19.5 22.5c5.2-6.2 5.2-14.8 0-21" />
            </svg>

            {/* Vertical EMV Chip */}
            <div
              className="relative h-[48px] w-[38px] overflow-hidden rounded-[6px] border border-[#9d8b61] shadow-inner"
              style={{
                background:
                  "linear-gradient(145deg, #efe4c6 0%, #d4c08d 48%, #b59b5e 100%)",
              }}
              aria-hidden
            >
              <div className="absolute inset-y-0 left-1/3 w-px bg-[#7a683b]/65" />
              <div className="absolute inset-y-0 right-1/3 w-px bg-[#7a683b]/65" />
              <div className="absolute inset-x-0 top-1/4 h-px bg-[#7a683b]/65" />
              <div className="absolute inset-x-0 top-2/4 h-px bg-[#7a683b]/65" />
              <div className="absolute inset-x-0 top-3/4 h-px bg-[#7a683b]/65" />
              <div className="absolute inset-x-[24%] inset-y-[22%] rounded-[3px] border border-[#7a683b]/70 bg-[#dfd0a6]" />
            </div>
          </div>

          {/* Bottom row: "debit" bottom-left + Mastercard circles bottom-right */}
          <div className="absolute inset-x-5 bottom-4 z-10 flex items-end justify-between">
            <div>
              <span className="font-display text-[17px] font-extrabold lowercase tracking-tight text-white">
                {productLabel ?? "debit"}
              </span>
            </div>

            {/* Mastercard overlapping red & orange-gold circles */}
            <div className="flex items-center" aria-hidden>
              <span className="h-11 w-11 rounded-full bg-[#eb001b]" />
              <span className="-ml-4 h-11 w-11 rounded-full bg-[#f79e1b]/95" />
            </div>
          </div>
        </div>

        <div
          className="absolute inset-0"
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
            background: "linear-gradient(180deg, #0a2142 0%, #081936 52%, #07162f 100%)",
          }}
        >
          <div className="mt-6 h-11 w-full bg-[#070d18] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" />

          <div className="px-4 pt-4">
            <div className="rounded-[4px] bg-[#d7dbe0] p-1.5">
              <div className="flex h-8 items-center justify-between bg-white px-2">
                <span className="font-display text-[10px] font-bold tracking-[0.06em] text-[#21364f]">
                  {holder.toUpperCase()}
                </span>
                <span className="rounded-[2px] bg-[#eef2f6] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0d1f33]">
                  {String(Number(last4) % 1000).padStart(3, "0")}
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-[8px] border border-white/10 bg-white/5 px-3 py-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/60">
                Card details
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3 text-white">
                <div>
                  <p className="text-[8px] font-semibold uppercase tracking-[0.12em] text-white/55">Ending</p>
                  <p className="mt-0.5 font-mono text-[12px] font-bold">•••• {last4}</p>
                </div>
                <div className="text-right">
                  <p className="text-[8px] font-semibold uppercase tracking-[0.12em] text-white/55">Expires</p>
                  <p className="mt-0.5 font-mono text-[12px] font-bold">{expiry}</p>
                </div>
              </div>
            </div>

            <p className="mt-3 text-[8.5px] leading-relaxed text-white/50">
              This card is property of Banc of California, N.A. If found, please call 877-770-BANC.
            </p>

            <p className="mt-1 text-[8px] tracking-[0.06em] text-white/45">
              Member FDIC · Unauthorized use prohibited.
            </p>
          </div>
        </div>
      </div>

      {frozen && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#061826]/65 backdrop-blur-[1px]">
          <span className="rounded-full border border-white/40 bg-[#061826]/90 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white">
            Card Locked
          </span>
        </div>
      )}
    </div>
  );
}
