import type { ReactNode } from "react";
import { formatCurrency } from "../../data/dashboardData";

/* ---------- small primitives ---------- */

export function Badge({
  tone,
  children,
}: {
  tone: "green" | "amber" | "red" | "blue" | "gray" | "navy";
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    green: "bg-[#e9f7ef] text-[#1e7b45]",
    amber: "bg-[#fff6dc] text-[#9b6d00]",
    red: "bg-[#fdecec] text-[#b3261e]",
    blue: "bg-[#eaf5fb] text-[#007db6]",
    gray: "bg-[#eef2f4] text-[#51606c]",
    navy: "bg-[#001b2c] text-[#7ed3f2]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  delta,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  delta?: string;
  icon: ReactNode;
}) {
  return (
    <div className="anim-fade-up rounded-xl border border-[#e2e7ec] bg-white p-5 shadow-[0_1px_3px_rgba(1,26,41,0.06)]">
      <div className="flex items-start justify-between">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#7a8894]">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eaf5fb] text-[#007db6]">
          {icon}
        </span>
      </div>
      <p className="mt-2 font-display text-[1.7rem] font-bold leading-none tabular-nums text-[#12242f]">
        {value}
      </p>
      <p className="mt-2 text-[11.5px] text-[#7a8894]">
        {delta && <span className="mr-1.5 font-bold text-[#1e7b45]">{delta}</span>}
        {sub}
      </p>
    </div>
  );
}

export function SectionHeader({
  title,
  sub,
  action,
}: {
  title: string;
  sub: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-[1.35rem] font-bold leading-tight text-[#12242f]">{title}</h2>
        <p className="mt-0.5 text-[12.5px] text-[#7a8894]">{sub}</p>
      </div>
      {action}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-[#007db6]" : "bg-[#c6d1d8]"
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

/* ---------- charts (pure SVG) ---------- */

export function AreaChart({
  data,
  format,
}: {
  data: { month: string; deposits: number }[];
  format: (v: number) => string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-[210px] items-center justify-center rounded-lg border border-dashed border-[#e2e7ec] bg-[#fbfcfd] text-[12px] text-[#7a8894]">
        Deposit trend data appears once deposit accounts and ledger history are recorded.
      </div>
    );
  }
  const w = 640;
  const h = 210;
  const pad = { l: 8, r: 8, t: 14, b: 26 };
  const rawMin = Math.min(...data.map((d) => d.deposits));
  const rawMax = Math.max(...data.map((d) => d.deposits));
  const spread = Math.max(1, rawMax - rawMin);
  const min = Math.max(0, rawMin - spread * 0.15);
  const max = rawMax + spread * 0.15;
  const denom = Math.max(1, data.length - 1);
  const x = (i: number) => pad.l + (i / denom) * (w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / Math.max(1, max - min)) * (h - pad.t - pad.b);
  const line = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(d.deposits)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${h - pad.b} L${x(0)},${h - pad.b} Z`;

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Deposit growth trend">
        <defs>
          <linearGradient id="adm-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#30bced" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#30bced" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0.25, 0.55, 0.85].map((f) => (
          <line
            key={f}
            x1={pad.l}
            x2={w - pad.r}
            y1={pad.t + f * (h - pad.t - pad.b)}
            y2={pad.t + f * (h - pad.t - pad.b)}
            stroke="#e8eef3"
            strokeWidth="1"
          />
        ))}
        <path d={area} fill="url(#adm-area)" />
        <path d={line} fill="none" stroke="#007db6" strokeWidth="2.5" strokeLinejoin="round" className="anim-chart-line" />
        {data.map((d, i) => (
          <g key={`${d.month}-${i}`}>
            <circle cx={x(i)} cy={y(d.deposits)} r={i === data.length - 1 ? 4 : 2.5} fill="#007db6" />
            <text x={x(i)} y={h - 8} textAnchor="middle" fontSize="10" fill="#8a97a1">
              {d.month}
            </text>
          </g>
        ))}
      </svg>
      <p className="text-right text-[11px] font-semibold text-[#7a8894]">
        Latest: <span className="text-[#12242f]">{format(data[data.length - 1].deposits)}</span>
      </p>
    </div>
  );
}

export function VolumeBars({ data }: { data: { day: string; count: number; volume: number }[] }) {
  if (data.length === 0) {
    return (
      <div className="mt-3 flex h-[168px] items-center justify-center rounded-lg border border-dashed border-[#e2e7ec] bg-[#fbfcfd] text-[12px] text-[#7a8894]">
        Daily transaction volume appears as ledger transactions post.
      </div>
    );
  }
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex h-[168px] items-end gap-3 pt-2">
      {data.map((d, i) => (
        <div key={`${d.day}-${i}`} className="flex flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-bold tabular-nums text-[#51606c]">
            {d.count >= 1000 ? `${(d.count / 1000).toFixed(1)}k` : String(d.count)}
          </span>
          <div
            className={`anim-grow w-full rounded-t-md ${
              i === data.length - 1 ? "bg-[#007db6]" : "bg-[#bcd9ea]"
            }`}
            style={{ height: `${d.count === 0 ? 4 : Math.max(10, (d.count / max) * 118)}px`, animationDelay: `${i * 60}ms` }}
            title={`${d.count.toLocaleString()} transactions · ${formatCurrency(d.volume)}`}
          />
          <span className="text-[10.5px] font-semibold text-[#7a8894]">{d.day}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- toast ---------- */

export function AdminToast({ toast }: { toast: { id: number; text: string } | null }) {
  if (!toast) return null;
  return (
    <div
      key={toast.id}
      className="anim-toast fixed bottom-6 right-6 z-[70] flex max-w-sm items-center gap-3 rounded-xl border-l-4 border-[#1e7b45] bg-[#001b2c] px-4 py-3 text-white shadow-2xl"
      role="status"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1e7b45] text-[13px] font-bold">
        ✓
      </span>
      <p className="text-[12.5px] font-semibold leading-snug">{toast.text}</p>
    </div>
  );
}

export { formatCurrency };
