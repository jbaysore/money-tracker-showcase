import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { appSettings } from "@/lib/db/schema";
import {
  DEFAULT_CURRENCY_SETTINGS,
  normalizeCurrencySettings,
  type CurrencySettings,
} from "@/lib/currency";
import { fetchExchangeRate } from "@/lib/exchange-rates";

const CURRENCY_KEY = "display_currency";
const LOCALE_KEY = "display_locale";
const BASE_CURRENCY_KEY = "display_base_currency";
const RATE_KEY = "display_rate";
const RATE_DATE_KEY = "display_rate_date";
const RATE_SOURCE_KEY = "display_rate_source";

function readSetting(key: string) {
  return getDb()
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .get()?.value;
}

function writeSettings(entries: Array<[string, string]>) {
  getDb().transaction((tx) => {
    for (const [key, value] of entries) {
      tx.insert(appSettings)
        .values({ key, value })
        .onConflictDoUpdate({ target: appSettings.key, set: { value } })
        .run();
    }
  });
}

function settingsRows(settings: CurrencySettings): Array<[string, string]> {
  return [
    [CURRENCY_KEY, settings.currency],
    [LOCALE_KEY, settings.locale],
    [BASE_CURRENCY_KEY, settings.baseCurrency],
    [RATE_KEY, String(settings.rate)],
    [RATE_DATE_KEY, settings.rateDate ?? ""],
    [RATE_SOURCE_KEY, settings.rateSource],
  ];
}

export function getCurrencySettings(): CurrencySettings {
  try {
    return normalizeCurrencySettings({
      currency: readSetting(CURRENCY_KEY) ?? DEFAULT_CURRENCY_SETTINGS.currency,
      locale: readSetting(LOCALE_KEY) ?? DEFAULT_CURRENCY_SETTINGS.locale,
      baseCurrency:
        readSetting(BASE_CURRENCY_KEY) ?? DEFAULT_CURRENCY_SETTINGS.baseCurrency,
      rate: readSetting(RATE_KEY) ?? DEFAULT_CURRENCY_SETTINGS.rate,
      rateDate: readSetting(RATE_DATE_KEY) ?? null,
      rateSource: readSetting(RATE_SOURCE_KEY) ?? DEFAULT_CURRENCY_SETTINGS.rateSource,
    });
  } catch {
    return DEFAULT_CURRENCY_SETTINGS;
  }
}

export function setCurrencySettings(raw: {
  currency?: string;
  locale?: string;
  baseCurrency?: string;
  rate?: string | number;
  rateDate?: string | null;
  rateSource?: string | null;
}) {
  const settings = normalizeCurrencySettings(raw);
  writeSettings(settingsRows(settings));
  return settings;
}

/**
 * Pulls the live rate for the configured pair and stores it. The rest of the
 * currency settings are left exactly as they are, so a refresh can never change
 * which currency is on screen — only how much of it a stored amount buys.
 */
export async function refreshExchangeRate(): Promise<CurrencySettings> {
  const current = getCurrencySettings();
  if (current.currency === current.baseCurrency) {
    throw new Error(
      "The display currency matches the stored currency, so there is no rate to fetch.",
    );
  }
  const { rate, date } = await fetchExchangeRate(current.baseCurrency, current.currency);
  const settings = normalizeCurrencySettings({
    ...current,
    rate,
    rateDate: date,
    rateSource: "auto",
  });
  writeSettings(settingsRows(settings));
  return settings;
}
