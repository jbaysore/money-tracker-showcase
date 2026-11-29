import { normalizeExchangeRate } from "@/lib/currency";
import { demoExchangeRate, isDemoMode } from "@/lib/demo";

/**
 * Live reference rates for display conversion.
 *
 * The default source is Frankfurter, which republishes the European Central
 * Bank's daily reference rates: no API key, no account, no per-request quota.
 * It is only ever called from an authenticated Settings action, it receives a
 * currency pair and nothing else, and its answer is cached in `app_settings`
 * so normal page loads never touch the network. `EXCHANGE_RATE_API_URL` can
 * point at a different provider with the same query shape.
 *
 * In demo mode this never leaves the process — a fixed stub table answers.
 */
const DEFAULT_ENDPOINT = "https://api.frankfurter.app/latest";
const REQUEST_TIMEOUT_MS = 8000;

export type FetchedRate = {
  /** Display-currency units per 1 base-currency unit. */
  rate: number;
  /** ISO date the published rate refers to. */
  date: string | null;
};

type RateResponse = {
  date?: string;
  rates?: Record<string, unknown>;
};

function endpoint() {
  return process.env.EXCHANGE_RATE_API_URL?.trim() || DEFAULT_ENDPOINT;
}

/**
 * Fetches the current rate for one pair. Throws an Error with a message meant
 * for the Settings screen — the caller keeps whatever rate is already stored,
 * so a failure here never breaks the app's display.
 */
export async function fetchExchangeRate(
  baseCurrency: string,
  displayCurrency: string,
): Promise<FetchedRate> {
  if (baseCurrency === displayCurrency) return { rate: 1, date: null };

  if (isDemoMode()) {
    return demoExchangeRate(baseCurrency, displayCurrency);
  }

  const url = new URL(endpoint());
  url.searchParams.set("from", baseCurrency);
  url.searchParams.set("to", displayCurrency);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    const timedOut = cause instanceof Error && cause.name === "TimeoutError";
    throw new Error(
      timedOut
        ? "The exchange-rate service did not respond in time. Enter a rate manually instead."
        : "Could not reach the exchange-rate service. Check the server's internet access, or enter a rate manually.",
    );
  }

  if (!response.ok) {
    throw new Error(
      `The exchange-rate service returned ${response.status}. Try again later or enter a rate manually.`,
    );
  }

  let payload: RateResponse;
  try {
    payload = (await response.json()) as RateResponse;
  } catch {
    throw new Error("The exchange-rate service returned an unreadable response.");
  }

  const quoted = payload.rates?.[displayCurrency];
  if (quoted === undefined) {
    throw new Error(
      `The exchange-rate service does not publish ${baseCurrency} → ${displayCurrency}. Enter a rate manually.`,
    );
  }

  let rate: number;
  try {
    rate = normalizeExchangeRate(quoted);
  } catch {
    throw new Error("The exchange-rate service returned an unusable rate.");
  }

  const date = typeof payload.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
    ? payload.date
    : null;
  return { rate, date };
}
