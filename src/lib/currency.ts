/** Where the active exchange rate came from. */
export type RateSource = "auto" | "manual";

export type CurrencySettings = {
  /** Currency amounts are *displayed* in. */
  currency: string;
  locale: string;
  /**
   * Currency the stored amounts are actually denominated in. Every amount in
   * the database is a bare decimal in this currency; nothing on the write path
   * ever converts.
   */
  baseCurrency: string;
  /**
   * Display-currency units per 1 base-currency unit. Always 1 when display and
   * base match, so the no-conversion case stays exact.
   */
  rate: number;
  /** ISO date (YYYY-MM-DD) the rate refers to, or null when never set. */
  rateDate: string | null;
  rateSource: RateSource;
};
export type CurrencyFormatter = (amount: string | number) => string;
export type PercentageFormatter = (ratio: number) => string;
/** Formats a difference between two rates as bare percentage points. */
export type PointsFormatter = (ratioChange: number) => string;

export const DEFAULT_CURRENCY_SETTINGS: CurrencySettings = {
  currency: "USD",
  locale: "en-US",
  baseCurrency: "USD",
  rate: 1,
  rateDate: null,
  rateSource: "manual",
};

/** Guards against typos and nonsense rates while still allowing high-unit
 *  currencies (1 USD is tens of thousands of IDR, VND, or IRR). */
export const MIN_EXCHANGE_RATE = 1e-6;
export const MAX_EXCHANGE_RATE = 1e6;

export const COMMON_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "NZD",
  "JPY",
  "CNY",
  "INR",
  "CHF",
  "SEK",
  "NOK",
  "DKK",
  "MXN",
  "BRL",
  "KRW",
  "SGD",
  "HKD",
] as const;

export const COMMON_LOCALES = [
  "en-US",
  "en-GB",
  "en-CA",
  "en-AU",
  "de-DE",
  "fr-FR",
  "es-ES",
  "es-MX",
  "pt-BR",
  "it-IT",
  "nl-NL",
  "sv-SE",
  "ja-JP",
  "zh-CN",
  "ko-KR",
  "hi-IN",
] as const;

function readSupportedCurrencies() {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: "currency") => string[];
  };
  return intl.supportedValuesOf?.("currency") ?? null;
}
const SUPPORTED_CURRENCIES = readSupportedCurrencies();

function normalizeCurrencyCode(value: unknown, label: string) {
  const code = String(value ?? "").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new Error(`${label} must be a three-letter ISO code such as USD or EUR.`);
  }
  if (SUPPORTED_CURRENCIES && !SUPPORTED_CURRENCIES.includes(code)) {
    throw new Error(`${code} is not a supported ISO currency code.`);
  }
  return code;
}

/**
 * Validates a display-per-base exchange rate. Returned as a number so callers
 * never have to re-parse; storage keeps the original decimal string.
 */
export function normalizeExchangeRate(value: unknown): number {
  const raw = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(raw)) {
    throw new Error("Exchange rate must be a number.");
  }
  if (raw < MIN_EXCHANGE_RATE || raw > MAX_EXCHANGE_RATE) {
    throw new Error(
      `Exchange rate must be between ${MIN_EXCHANGE_RATE} and ${MAX_EXCHANGE_RATE}.`,
    );
  }
  return raw;
}

function normalizeRateDate(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

export function normalizeCurrencySettings(raw: {
  currency?: string;
  locale?: string;
  baseCurrency?: string;
  rate?: string | number;
  rateDate?: string | null;
  rateSource?: string | null;
}): CurrencySettings {
  const currency = normalizeCurrencyCode(raw.currency, "Currency");
  const baseCurrency = normalizeCurrencyCode(
    raw.baseCurrency ?? DEFAULT_CURRENCY_SETTINGS.baseCurrency,
    "Stored-amount currency",
  );

  const requestedLocale = String(raw.locale ?? "").trim();
  if (requestedLocale.length > 64) {
    throw new Error("Locale must be 64 characters or fewer.");
  }
  let locale: string;
  try {
    locale = Intl.getCanonicalLocales(requestedLocale)[0] ?? "";
  } catch {
    throw new Error("Locale must be a valid BCP 47 tag such as en-US or de-DE.");
  }
  if (!locale || Intl.NumberFormat.supportedLocalesOf([locale]).length === 0) {
    throw new Error(`${requestedLocale || "That locale"} is not supported by this server.`);
  }

  // Constructing the exact formatter catches combinations unsupported by the
  // current JavaScript runtime even when each individual value looks valid.
  try {
    new Intl.NumberFormat(locale, { style: "currency", currency }).format(0);
  } catch {
    throw new Error("That currency and locale combination is not supported.");
  }

  // Display == base is the common case and must stay exact: no stored rate can
  // make the tracker show something other than the stored number.
  const sameCurrency = currency === baseCurrency;
  const rate = sameCurrency ? 1 : normalizeExchangeRate(raw.rate ?? 1);
  const rateSource: RateSource = raw.rateSource === "auto" ? "auto" : "manual";
  return {
    currency,
    locale,
    baseCurrency,
    rate,
    rateDate: sameCurrency ? null : normalizeRateDate(raw.rateDate),
    rateSource,
  };
}

/** True when displayed amounts are converted away from the stored currency. */
export function isConvertedDisplay(settings: CurrencySettings) {
  return settings.currency !== settings.baseCurrency;
}

/** Converts a stored base-currency amount into the display currency. */
export function convertToDisplay(
  amount: string | number,
  settings: CurrencySettings = DEFAULT_CURRENCY_SETTINGS,
) {
  const parsed = typeof amount === "number" ? amount : Number(amount);
  const value = Number.isFinite(parsed) ? parsed : 0;
  if (!isConvertedDisplay(settings)) return value;
  return value * settings.rate;
}

/**
 * The same settings expressed in the stored currency, for the entry forms:
 * every money input takes a bare base-currency number, so it must format and
 * label itself in the base currency no matter what the display currency is.
 */
export function baseCurrencySettings(
  settings: CurrencySettings = DEFAULT_CURRENCY_SETTINGS,
): CurrencySettings {
  if (!isConvertedDisplay(settings)) return settings;
  return {
    ...settings,
    currency: settings.baseCurrency,
    rate: 1,
    rateDate: null,
  };
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function currencyFractionDigits(settings: CurrencySettings) {
  const key = `${settings.locale}|${settings.currency}|default`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(settings.locale, {
      style: "currency",
      currency: settings.currency,
    });
    formatterCache.set(key, formatter);
  }
  return formatter.resolvedOptions().maximumFractionDigits;
}

const symbolCache = new Map<string, string>();

/**
 * The active currency's own symbol ("$", "€", "CHF"), for amount inputs where
 * the user types a bare number and the symbol is only an adornment. Formatted
 * output always goes through formatCurrency instead.
 */
export function currencySymbol(
  settings: CurrencySettings = DEFAULT_CURRENCY_SETTINGS,
) {
  const key = `${settings.locale}|${settings.currency}`;
  let symbol = symbolCache.get(key);
  if (symbol === undefined) {
    symbol =
      new Intl.NumberFormat(settings.locale, {
        style: "currency",
        currency: settings.currency,
      })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value ?? settings.currency;
    symbolCache.set(key, symbol);
  }
  return symbol;
}

/**
 * Currency-aware display formatter. It preserves the tracker's compact style:
 * values below 100 show the currency's normal minor units, while larger values
 * round visually to whole units. When the display currency differs from the
 * stored currency the amount is converted at the configured rate first — a
 * presentation step only. Stored decimal amounts are never changed.
 */
export function formatCurrency(
  amount: string | number,
  settings: CurrencySettings = DEFAULT_CURRENCY_SETTINGS,
) {
  const value = convertToDisplay(amount, settings);
  // The compact threshold applies to the converted figure, so a large amount
  // reads as whole units in whichever currency is on screen.
  const digits = Math.abs(value) < 100 ? currencyFractionDigits(settings) : 0;
  const key = `${settings.locale}|${settings.currency}|${digits}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(settings.locale, {
      style: "currency",
      currency: settings.currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatterCache.set(key, formatter);
  }
  return formatter.format(Object.is(value, -0) ? 0 : value);
}

export function createCurrencyFormatter(settings: CurrencySettings) {
  return (amount: string | number) => formatCurrency(amount, settings);
}

/**
 * Formatter for amounts the user types or that must round-trip to storage.
 * Always the stored currency, unconverted.
 */
export function createBaseCurrencyFormatter(settings: CurrencySettings) {
  return createCurrencyFormatter(baseCurrencySettings(settings));
}

/** Human-readable rate line, e.g. "1 USD = 0.9182 EUR". */
export function formatExchangeRate(settings: CurrencySettings) {
  const formatter = new Intl.NumberFormat(settings.locale, {
    maximumFractionDigits: 6,
  });
  return `1 ${settings.baseCurrency} = ${formatter.format(settings.rate)} ${settings.currency}`;
}

export function createPercentageFormatter(settings: CurrencySettings) {
  const formatter = new Intl.NumberFormat(settings.locale, {
    style: "percent",
    signDisplay: "exceptZero",
    maximumFractionDigits: 1,
  });
  return (ratio: number) => formatter.format(Object.is(ratio, -0) ? 0 : ratio);
}

/**
 * Differences between two rates, in percentage points. The input is a ratio
 * difference (0.081 → "+8.1") and the unit is left to the caller, so tables can
 * say "pts" where prose says "percentage points". A percent sign would be wrong
 * here: the value is a gap between percentages, not a percentage of something.
 */
export function createPointsFormatter(settings: CurrencySettings) {
  const formatter = new Intl.NumberFormat(settings.locale, {
    signDisplay: "exceptZero",
    maximumFractionDigits: 1,
  });
  return (ratioChange: number) => {
    const points = ratioChange * 100;
    return formatter.format(Object.is(points, -0) ? 0 : points);
  };
}

export function createRateFormatter(settings: CurrencySettings) {
  const formatter = new Intl.NumberFormat(settings.locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  return (ratio: number) => formatter.format(Object.is(ratio, -0) ? 0 : ratio);
}
