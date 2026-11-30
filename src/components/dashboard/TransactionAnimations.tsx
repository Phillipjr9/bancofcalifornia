import { useEffect, useState, type CSSProperties } from "react";

export type TxAnimationKind =
  | "transfer"
  | "deposit"
  | "payment"
  | "zelle"
  | "wire"
  | "reward";

const STEP_COPY: Record<TxAnimationKind, [string, string, string]> = {
  transfer: [
    "Verifying available funds",
    "Moving funds between accounts",
    "Posting instant ledger entry",
  ],
  deposit: [
    "Scanning check front & MICR routing",
    "Verifying endorsement & amount",
    "Crediting deposit to account",
  ],
  payment: [
    "Authorizing payment source",
    "Dispatching remittance to payee",
    "Confirming delivery schedule",
  ],
  zelle: [
    "Verifying enrolled Zelle® recipient",
    "Sending instant payment packet",
    "Confirming delivery",
  ],
  wire: [
    "Validating ABA routing & dual control",
    "Transmitting encrypted Fedwire",
    "Issuing IMAD wire reference",
  ],
  reward: [
    "Verifying BancEdge® points balance",
    "Converting 50,000 points to $500",
    "Applying statement credit",
  ],
};

/**
 * Rich, transaction-type-specific animation shown immediately after clicking
 * "Confirm Transfer", "Confirm Deposit", "Confirm Payment", "Confirm & Send",
 * "Confirm & Send Wire", or "Confirm Redeem".
 */
export function TransactionProcessingState({
  kind = "transfer",
  title,
  subtitle,
  amountLabel,
  fromLabel = "Source Account",
  toLabel = "Destination",
  checkNumber = "1094",
}: {
  kind?: TxAnimationKind;
  title?: string;
  subtitle?: string;
  amountLabel?: string;
  fromLabel?: string;
  toLabel?: string;
  checkNumber?: string;
}) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setStepIndex(1), 620);
    const t2 = window.setTimeout(() => setStepIndex(2), 1260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [kind]);

  const steps = STEP_COPY[kind];
  const shortFrom = fromLabel.length > 18 ? `${fromLabel.slice(0, 17)}…` : fromLabel;
  const shortTo = toLabel.length > 18 ? `${toLabel.slice(0, 17)}…` : toLabel;

  return (
    <div className="anim-stage flex flex-col items-center justify-center py-5 text-center">
      {/* Transaction-Specific Visual Animation Stage */}
      <div className="w-full max-w-[340px] rounded-2xl border border-[#e3ebf1] bg-gradient-to-b from-[#f7fafd] to-[#eef5fa] px-4 py-5 shadow-inner">
        {kind === "transfer" && (
          <TransferScene from={shortFrom} to={shortTo} />
        )}
        {kind === "deposit" && (
          <CheckDepositScene
            checkNumber={checkNumber}
            amountLabel={amountLabel ?? "$450.00"}
            to={shortTo}
          />
        )}
        {kind === "payment" && (
          <BillPaymentScene from={shortFrom} to={shortTo} />
        )}
        {kind === "zelle" && (
          <ZelleScene to={shortTo} />
        )}
        {kind === "wire" && (
          <WireScene to={shortTo} />
        )}
        {kind === "reward" && (
          <RewardScene amountLabel={amountLabel ?? "$500.00"} />
        )}
      </div>

      {/* Amount & Title */}
      {amountLabel && (
        <p className="mt-4 font-display text-2xl font-black tabular-nums text-[#011a29]">
          {amountLabel}
        </p>
      )}
      {title && (
        <h3 className="mt-1 font-display text-[15px] font-extrabold text-[#011a29]">
          {title}
        </h3>
      )}
      {subtitle && <p className="mt-0.5 text-[11.5px] text-[#5b6770]">{subtitle}</p>}

      {/* Progressive 3-Step Verification Rail */}
      <ol className="mt-4 w-full max-w-[300px] space-y-2 text-left">
        {steps.map((label, idx) => {
          const done = idx < stepIndex;
          const active = idx === stepIndex;
          return (
            <li
              key={label}
              className={`flex items-center gap-2.5 text-[11.5px] transition-all duration-300 ${
                done
                  ? "font-semibold text-[#16794a]"
                  : active
                    ? "font-bold text-[#011a29]"
                    : "font-medium text-[#98a6b0]"
              }`}
            >
              {done ? (
                <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#1e7b45] text-white">
                  <svg
                    viewBox="0 0 16 16"
                    className="h-3 w-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m3.5 8.2 3 3 6-6.2" />
                  </svg>
                </span>
              ) : active ? (
                <span className="relative flex h-4.5 w-4.5 shrink-0 items-center justify-center">
                  <span className="anim-spin-smooth h-4 w-4 rounded-full border-2 border-[#cce4f2] border-t-[#007db6]" />
                </span>
              ) : (
                <span className="h-4.5 w-4.5 shrink-0 rounded-full border border-[#cfd8df] bg-white" />
              )}
              <span>{label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ============================================================================
   1. TRANSFER SCENE — Source Account ===[ $ ]===> Destination Account
   ============================================================================ */
function TransferScene({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex flex-col items-center">
      <div className="relative flex w-full items-center justify-between px-1">
        {/* Source Node */}
        <div className="z-10 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#001b2c] text-white shadow-md">
            <img src="/real/BOC-Gold-Rings.svg" alt="" className="h-6 w-6 object-contain" />
          </div>
          <span className="mt-1.5 max-w-[82px] truncate text-[10px] font-extrabold text-[#011a29]">
            {from}
          </span>
        </div>

        {/* Animated Dashed Transfer Rail + Gliding Dollar Coin */}
        <div className="relative mx-1 flex h-12 flex-1 items-center">
          <svg viewBox="0 0 180 24" className="h-6 w-full" aria-hidden>
            <line
              x1="4"
              y1="12"
              x2="176"
              y2="12"
              stroke="#c4d9e8"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <line
              x1="4"
              y1="12"
              x2="176"
              y2="12"
              stroke="#007db6"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="tx-rail-flow"
            />
          </svg>

          {/* Gliding Dollar Packet */}
          <span className="tx-coin-glide absolute left-0 top-1/2 -mt-4 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#007db6] to-[#30bced] font-display text-sm font-black text-white shadow-lg">
            $
          </span>
        </div>

        {/* Destination Node */}
        <div className="z-10 flex flex-col items-center">
          <div className="tx-node-pop flex h-12 w-12 items-center justify-center rounded-xl bg-[#007db6] text-white shadow-md">
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 20h18M4 17h16M6 17V9M10 17V9M14 17V9M18 17V9M3 9l9-5 9 5H3Z" />
            </svg>
          </div>
          <span className="mt-1.5 max-w-[82px] truncate text-[10px] font-extrabold text-[#011a29]">
            {to}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. CHECK DEPOSIT SCENE — Camera Reticle + Laser Scan Line + ENDORSED Stamp
   ============================================================================ */
function CheckDepositScene({
  checkNumber,
  amountLabel,
  to,
}: {
  checkNumber: string;
  amountLabel: string;
  to: string;
}) {
  return (
    <div className="flex flex-col items-center">
      {/* Camera Viewfinder Corner Brackets around Paper Check */}
      <div className="relative w-full max-w-[264px] p-2.5">
        {/* Viewfinder corners */}
        <span className="absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-[#007db6]" />
        <span className="absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-[#007db6]" />
        <span className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-[#007db6]" />
        <span className="absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-[#007db6]" />

        {/* Paper Check Visual */}
        <div className="relative overflow-hidden rounded-md border border-[#d6ccb2] bg-[#fdfaf0] px-3.5 py-3 text-left shadow-sm">
          <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-[#6d7a84]">
            <span>Banc of California</span>
            <span className="font-mono text-[#011a29]">#{checkNumber}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between border-b border-dashed border-[#d2c8ae] pb-1.5">
            <span className="text-[10px] font-bold text-[#011a29]">Pay to: {to}</span>
            <span className="font-mono text-xs font-extrabold text-[#007db6]">{amountLabel}</span>
          </div>
          <div className="mt-2 font-mono text-[9px] tracking-widest text-[#7a8894]">
            ⑆122238200⑆ 004821 ⑈{checkNumber}⑈
          </div>

          {/* Animated Endorsed Stamp */}
          <div className="tx-stamp-slam pointer-events-none absolute right-2.5 top-5 rounded border-2 border-[#1e7b45] bg-[#e9f7ef]/90 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-[#1e7b45]">
            ENDORSED ✓
          </div>

          {/* Glowing Cyan OCR Laser Scan Line */}
          <div
            className="tx-laser-scan pointer-events-none absolute inset-x-0 h-[3px] bg-gradient-to-r from-transparent via-[#30bced] to-transparent shadow-[0_0_12px_3px_rgba(48,188,237,0.75)]"
            aria-hidden
          />
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   3. BILL PAYMENT SCENE — Invoice + PAID Stamp + Arcing Payment Envelope
   ============================================================================ */
function BillPaymentScene({ from, to }: { from: string; to: string }) {
  return (
    <div className="relative flex w-full items-center justify-between px-1 pt-2">
      {/* Invoice Node with PAID Stamp */}
      <div className="relative z-10 flex flex-col items-center">
        <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-[#d6e2eb] bg-white text-[#001b2c] shadow-sm">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3Z" />
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
          <span className="tx-stamp-slam absolute -right-2 -top-2 rounded bg-[#1e7b45] px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-white shadow">
            PAID
          </span>
        </div>
        <span className="mt-1.5 max-w-[82px] truncate text-[10px] font-extrabold text-[#011a29]">
          {from}
        </span>
      </div>

      {/* Curved Arc + Flying Payment Envelope */}
      <div className="relative mx-1 flex h-14 flex-1 items-center">
        <svg viewBox="0 0 180 54" className="h-14 w-full" aria-hidden>
          <path
            d="M 8 36 Q 90 2 172 36"
            fill="none"
            stroke="#007db6"
            strokeWidth="2"
            strokeLinecap="round"
            className="tx-rail-flow"
          />
        </svg>

        <span className="tx-bill-arc absolute left-1 top-6 flex h-7 w-7 items-center justify-center rounded-full bg-[#007db6] text-white shadow-md">
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 3 10 14" />
            <path d="m21 3-7 18-4-7-7-4 18-7Z" />
          </svg>
        </span>
      </div>

      {/* Payee Node */}
      <div className="z-10 flex flex-col items-center">
        <div className="tx-node-pop flex h-12 w-12 items-center justify-center rounded-xl bg-[#001b2c] text-[#30bced] shadow-md">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 21V6l8-3v18M12 21h8V10l-8-4" />
            <path d="M7 9h2M7 13h2M15 12h2M15 16h2M3 21h18" />
          </svg>
        </div>
        <span className="mt-1.5 max-w-[88px] truncate text-[10px] font-extrabold text-[#011a29]">
          {to}
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
   4. ZELLE® INSTANT SCENE — Expanding Pulse Waves + Lightning Streak
   ============================================================================ */
function ZelleScene({ to }: { to: string }) {
  return (
    <div className="relative flex w-full items-center justify-between px-2 py-1">
      {/* Zelle Bolt Emitter */}
      <div className="relative flex h-14 w-14 items-center justify-center">
        <span className="tx-zelle-wave absolute inset-0 rounded-full border-2 border-[#6d1ed4]" />
        <span
          className="tx-zelle-wave absolute inset-0 rounded-full border-2 border-[#30bced]"
          style={{ animationDelay: "0.45s" }}
        />
        <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#6d1ed4] to-[#007db6] text-white shadow-lg">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" />
          </svg>
        </span>
      </div>

      {/* High-Speed Instant Streak */}
      <div className="relative mx-2 h-8 flex-1 overflow-hidden">
        <span className="tx-zip-streak absolute left-0 top-1/2 h-1.5 w-16 -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-[#6d1ed4] to-[#30bced]" />
        <span
          className="tx-zip-streak absolute left-0 top-1/2 mt-2 h-1 w-10 -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent to-[#007db6]"
          style={{ animationDelay: "0.3s" }}
        />
      </div>

      {/* Recipient Node */}
      <div className="z-10 flex flex-col items-center">
        <span className="tx-node-pop flex h-12 w-12 items-center justify-center rounded-full bg-[#001b2c] font-display text-sm font-black text-white shadow-md">
          {to.slice(0, 2).toUpperCase()}
        </span>
        <span className="mt-1 max-w-[88px] truncate text-[10px] font-extrabold text-[#011a29]">
          {to}
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
   5. WIRE SCENE — Encrypted Fedwire Relay Bridge (BoC -> Fedwire -> Beneficiary)
   ============================================================================ */
function WireScene({ to }: { to: string }) {
  return (
    <div className="w-full py-1">
      <div className="relative flex items-center justify-between px-1">
        {/* Continuous bridge line */}
        <div className="absolute inset-x-8 top-5 h-[2px] bg-[#c7d9e6]" aria-hidden />
        {/* Hopping Encrypted Packet */}
        <span
          className="tx-wire-hop absolute top-[13px] z-20 flex h-4 w-4 items-center justify-center rounded-full bg-[#fcb900] shadow-[0_0_10px_2px_rgba(252,185,0,0.7)]"
          aria-hidden
        />

        {[
          { label: "Banc of Cal", sub: "Originator", dark: true },
          { label: "Fedwire®", sub: "Encrypted Relay", dark: false },
          { label: to, sub: "Beneficiary", dark: true },
        ].map((node, i) => (
          <div key={node.label + i} className="relative z-10 flex flex-col items-center">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full border-2 shadow-sm ${
                node.dark
                  ? "border-white bg-[#001b2c] text-white"
                  : "border-[#007db6] bg-white text-[#007db6]"
              }`}
            >
              {i === 0 ? (
                <img src="/real/BOC-Gold-Rings.svg" alt="" className="h-5 w-5 object-contain" />
              ) : i === 1 ? (
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect x="4.5" y="10.5" width="15" height="9.5" rx="1.8" />
                  <path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M3 20h18M4 17h16M6 17V9M10 17V9M14 17V9M18 17V9M3 9l9-5 9 5H3Z" />
                </svg>
              )}
            </span>
            <span className="mt-1.5 max-w-[82px] truncate text-[10px] font-extrabold text-[#011a29]">
              {node.label}
            </span>
            <span className="text-[9px] font-semibold text-[#7a8894]">{node.sub}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   6. REWARD REDEMPTION SCENE — Gold Points Burst -> Statement Credit
   ============================================================================ */
function RewardScene({ amountLabel }: { amountLabel: string }) {
  return (
    <div className="flex items-center justify-center gap-4 py-1">
      <div className="flex flex-col items-center">
        <span className="tx-node-pop flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#fce8c3] via-[#d4af37] to-[#8a6a22] font-display text-xs font-black text-[#001b2c] shadow-md">
          50k
        </span>
        <span className="mt-1 text-[10px] font-bold text-[#7a5d00]">Points</span>
      </div>

      <div className="relative h-6 w-20">
        <svg viewBox="0 0 80 24" className="h-6 w-full" aria-hidden>
          <line
            x1="4"
            y1="12"
            x2="76"
            y2="12"
            stroke="#d4af37"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="tx-rail-flow"
          />
        </svg>
      </div>

      <div className="flex flex-col items-center">
        <span className="tx-node-pop flex h-12 w-12 items-center justify-center rounded-xl bg-[#001b2c] font-display text-xs font-black text-[#3ee089] shadow-md">
          {amountLabel}
        </span>
        <span className="mt-1 text-[10px] font-bold text-[#16794a]">Credit</span>
      </div>
    </div>
  );
}

/* ============================================================================
   CELEBRATORY SUCCESS CHECKMARK + RADIAL SPARKLES
   ============================================================================ */
export function AnimatedSuccessCheck({ size = "md" }: { size?: "md" | "lg" }) {
  const outer = size === "lg" ? "h-18 w-18" : "h-16 w-16";
  const svgSize = size === "lg" ? "h-9 w-9" : "h-8 w-8";
  const sparkles = [0, 45, 90, 135, 180, 225, 270, 315];

  return (
    <div className={`relative mx-auto flex items-center justify-center ${outer}`}>
      {/* Subtle radial celebratory sparkles */}
      {sparkles.map((deg, idx) => (
        <span
          key={deg}
          aria-hidden
          style={{ "--deg": `${deg}deg` } as CSSProperties}
          className={`tx-sparkle pointer-events-none absolute h-2 w-2 rounded-full ${
            idx % 3 === 0 ? "bg-[#2fae66]" : idx % 3 === 1 ? "bg-[#30bced]" : "bg-[#fcb900]"
          }`}
        />
      ))}

      {/* Expanding celebratory emerald ripple */}
      <span
        className="anim-ring-ripple absolute inset-0 rounded-full border-2 border-[#2fae66]"
        aria-hidden
      />
      <span
        className={`anim-success relative flex items-center justify-center rounded-full bg-[#e6f4ea] text-[#16794a] shadow-sm ${outer}`}
      >
        <svg
          viewBox="0 0 24 24"
          className={svgSize}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M5 13l4.5 4.5L19 7.5" className="anim-check-path" />
        </svg>
      </span>
    </div>
  );
}
