import { useId } from "react";

type IconProps = { className?: string; strokeWidth?: number };

const base = (props: IconProps) => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: props.strokeWidth ?? 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: props.className,
  "aria-hidden": true,
});

export const ArrowRight = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 12h16M13 5l7 7-7 7" />
  </svg>
);

export const ChevronDown = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const SearchIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);

export const MapPin = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);

export const PhoneIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M5 4h4l1.5 4.5L8 10a12 12 0 0 0 6 6l1.5-2.5L20 15v4a1.5 1.5 0 0 1-1.7 1.5A16.5 16.5 0 0 1 3.5 5.7 1.5 1.5 0 0 1 5 4Z" />
  </svg>
);

export const MenuIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 7h16M4 12h16M4 17h10" />
  </svg>
);

export const CloseIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const ShieldIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3 5 5.5v5.6c0 4.6 3 7.9 7 9.9 4-2 7-5.3 7-9.9V5.5L12 3Z" />
    <path d="m9 11.5 2.2 2.2L15.5 9" />
  </svg>
);

export const ChatIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 5h16v11H9l-5 4V5Z" />
    <path d="M8 9.5h8M8 12.5h5" />
  </svg>
);

export const BulbIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-4 10.5c.8.7 1 1.5 1 2.5h6c0-1 .2-1.8 1-2.5A6 6 0 0 0 12 3Z" />
  </svg>
);

export const StarIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m12 3 2.2 4.6 5 .7-3.6 3.5.9 5L12 14.4 7.5 16.8l.9-5-3.6-3.5 5-.7L12 3Z" />
  </svg>
);

/* ---- brand mark: two overlapping gold rings + stacked wordmark ---- */

export function Logo({ light = false, className }: { light?: boolean; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gid = `boc-gold-${uid}`;
  const textFill = light ? "#ffffff" : "#003c57";
  return (
    <svg
      viewBox="0 0 170.5 45.5"
      className={className ?? "h-11 w-auto"}
      role="img"
      aria-label="Banc of California"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2dd9b" />
          <stop offset="0.45" stopColor="#d4af37" />
          <stop offset="1" stopColor="#9a7b1e" />
        </linearGradient>
      </defs>
      {/* interlocking gold rings */}
      <circle cx="17.25" cy="22.75" r="14" fill="none" stroke={`url(#${gid})`} strokeWidth="6.5" />
      <circle cx="28.25" cy="22.75" r="14" fill="none" stroke={`url(#${gid})`} strokeWidth="6.5" />
      {/* stacked wordmark */}
      <text
        x="57"
        y="19.5"
        fontFamily="Montserrat, 'Helvetica Neue', Arial, sans-serif"
        fontWeight="800"
        fontSize="15.5"
        letterSpacing="0.3"
        fill={textFill}
      >
        BANC OF
      </text>
      <text
        x="57"
        y="39.5"
        fontFamily="Montserrat, 'Helvetica Neue', Arial, sans-serif"
        fontWeight="800"
        fontSize="15.5"
        letterSpacing="0.3"
        fill={textFill}
      >
        CALIFORNIA
      </text>
    </svg>
  );
}

/* ---- regulatory + social ---- */

export function EqualHousingMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 34 34" className={className} aria-label="Equal Housing Lender">
      <rect x="1" y="1" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 16 17 7l10 9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 20h12M11 25h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export const SOCIAL_GLYPHS: Record<string, string> = {
  Facebook:
    "M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5Z",
  X: "M13.9 10.5 21.2 2h-1.7l-6.4 7.4L8 2H2.2l7.7 11.2L2.2 22h1.7l6.8-7.8 5.4 7.8h5.8l-8-11.5Zm-2.4 2.8-.8-1.1L4.6 3.3h2.6l5 7.2.8 1.1 6.6 9.4h-2.6l-5.5-7.7Z",
  LinkedIn:
    "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm6.5 0H13v1.7h.1c.5-.9 1.7-1.9 3.5-1.9 3.7 0 4.4 2.4 4.4 5.6V21h-4v-5.9c0-1.4 0-3.2-2-3.2s-2.3 1.5-2.3 3.1V21h-4.2V9Z",
  Instagram:
    "M12 2.2c3.2 0 3.6 0 4.9.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.9.1-3.2 0-3.6 0-4.8-.1-3.3-.1-4.8-1.7-4.9-4.9-.1-1.3-.1-1.6-.1-4.8s0-3.6.1-4.8C2.4 4 4 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2Zm0 3.7a6.1 6.1 0 1 0 0 12.2 6.1 6.1 0 0 0 0-12.2Zm0 10a4 4 0 1 1 0-7.9 4 4 0 0 1 0 7.9Zm6.4-10.3a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9Z",
};

/* ---- auth / forms ---- */

export const EyeIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

export const EyeOffIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 4l16 16M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a16.5 16.5 0 0 1-3 3.6M6.3 7.8A16.7 16.7 0 0 0 2 12s3.6 6 10 6a9.4 9.4 0 0 0 3.2-.5" />
    <path d="M9.6 9.7a3 3 0 0 0 4.2 4.2" />
  </svg>
);

export const UserIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.5 20.5c.8-3.6 3.7-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />
  </svg>
);

export const LockKeyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="4.5" y="10.5" width="15" height="9.5" rx="1.8" />
    <path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" />
    <circle cx="12" cy="15.2" r="1.3" />
  </svg>
);

export const MailIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="5.5" width="18" height="13" rx="1.8" />
    <path d="m3.8 6.5 8.2 6 8.2-6" />
  </svg>
);

export const InfoIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 10.8V17M12 7.3v.2" />
  </svg>
);

export const CheckCircleIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.2 2.7 2.7L16.2 9" />
  </svg>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M20 12H4M11 5l-7 7 7 7" />
  </svg>
);

export const BuildingIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 21V6l8-3v18M12 21h8V10l-8-4" />
    <path d="M7 9h2M7 13h2M7 17h2M15 12h2M15 16h2M3 21h18" />
  </svg>
);

export const CardIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
    <path d="M2.5 10h19M6 14.5h4" />
  </svg>
);

export const PiggyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3.5 12.5A6.5 6.5 0 0 1 10 6h3.5a6.5 6.5 0 0 1 6.5 6.5v.8a2 2 0 0 1-.6 1.4l-2.4 2.4v1.4h-2v-1h-4v1h-2v-1.3l-1.4-.6a6.5 6.5 0 0 1-4.1-6Z" />
    <path d="M8 6.2 7.3 3.5M15 10.2h.1M6 12.5h.1" />
  </svg>
);

export const CalendarIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3.5" y="5.5" width="17" height="15" rx="2" />
    <path d="M8 3.5v4M16 3.5v4M3.5 10h17" />
  </svg>
);

export const ClipboardIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="5" y="4.5" width="14" height="16" rx="2" />
    <path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3" />
  </svg>
);

export const CopyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="2" />
    <path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5" />
  </svg>
);
