import { getCachedStateValue } from "./dbSync";

/**
 * Public rate sheet, published from Admin Console → Rates & Fees.
 *
 * The admin console already wrote `banc-admin:rates`, but nothing read it — dashboards and the
 * open-account page fell back to hard-coded numbers, so publishing a rate changed nothing the
 * customer could see. This is the one place both sides read it from.
 */
export type RateSheet = {
  savings: number;
  cd: number;
  moneyMarket: number;
  loc: number;
  card: number;
};

export const PUBLISHED_RATES_KEY = "banc-admin:rates";

export const DEFAULT_RATE_SHEET: RateSheet = {
  savings: 3.85,
  cd: 4.1,
  moneyMarket: 4.15,
  loc: 7.25,
  card: 18.49,
};

export function readPublishedRates(): RateSheet {
  const stored = getCachedStateValue<Partial<RateSheet>>(PUBLISHED_RATES_KEY, {});
  if (!stored || typeof stored !== "object") return { ...DEFAULT_RATE_SHEET };
  const merged = { ...DEFAULT_RATE_SHEET };
  (Object.keys(DEFAULT_RATE_SHEET) as (keyof RateSheet)[]).forEach((key) => {
    const value = stored[key];
    if (typeof value === "number" && Number.isFinite(value)) merged[key] = value;
  });
  return merged;
}

/** Rate an account should display: its own stored APY, else the published sheet. */
export function rateForAccount(
  account: { apy?: number; apr?: number; kind?: string; name?: string },
): number | undefined {
  if (typeof account.apy === "number") return account.apy;
  if (typeof account.apr === "number") return account.apr;
  const name = (account.name ?? "").toLowerCase();
  if (/\bcd\b|certificate/.test(name)) return readPublishedRates().cd;
  if (account.kind === "credit" || account.kind === "loan") return readPublishedRates().card;
  if (name.includes("savings")) return readPublishedRates().savings;
  if (name.includes("money market")) return readPublishedRates().moneyMarket;
  return undefined;
}
