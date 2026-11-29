/**
 * Demo-mode helpers. Active only when MONEY_TRACKER_DEMO=1 (set by the demo
 * launcher). Production never sets that flag, so every branch here is inert
 * outside the sandbox process.
 *
 * Keep ports / path / frame-ancestors aligned with demo/config.mjs.
 */

export function isDemoMode(): boolean {
  return process.env.MONEY_TRACKER_DEMO === "1";
}

export const DEMO_PATH_PREFIX =
  process.env.DEMO_PATH_PREFIX?.trim() || "/money-demo";

const FUNNEL_HOST =
  process.env.DEMO_FUNNEL_HOST?.trim() || "demo.example";

/** Origins allowed to iframe the demo (CSP frame-ancestors). */
export function demoFrameAncestors(): string[] {
  return [
    "'self'",
    `https://${FUNNEL_HOST}`,
    "http://127.0.0.1:3850",
    "http://localhost:3850",
  ];
}

export function demoCspFrameAncestorsHeader(): string {
  return `frame-ancestors ${demoFrameAncestors().join(" ")}`;
}

/** Fixed FX table so the demo never needs outbound network for display currency. */
const DEMO_RATES: Record<string, number> = {
  "USD:EUR": 0.92,
  "USD:GBP": 0.79,
  "USD:CAD": 1.36,
  "USD:JPY": 149.5,
  "EUR:USD": 1.09,
  "GBP:USD": 1.27,
  "CAD:USD": 0.74,
  "JPY:USD": 0.0067,
};

export function demoExchangeRate(
  baseCurrency: string,
  displayCurrency: string,
): { rate: number; date: string } {
  if (baseCurrency === displayCurrency) {
    return { rate: 1, date: new Date().toISOString().slice(0, 10) };
  }
  const key = `${baseCurrency}:${displayCurrency}`;
  const rate = DEMO_RATES[key];
  if (rate == null) {
    throw new Error(
      `Demo mode has no stubbed rate for ${baseCurrency} → ${displayCurrency}. Enter a rate manually.`,
    );
  }
  return { rate, date: new Date().toISOString().slice(0, 10) };
}
