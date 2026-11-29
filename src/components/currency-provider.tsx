"use client";

import { createContext, useContext, useMemo, useState } from "react";
import {
  baseCurrencySettings,
  createBaseCurrencyFormatter,
  createCurrencyFormatter,
  currencySymbol,
  isConvertedDisplay,
  type CurrencySettings,
} from "@/lib/currency";

type CurrencyContextValue = {
  settings: CurrencySettings;
  setSettings: (settings: CurrencySettings) => void;
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({
  initialSettings,
  children,
}: {
  initialSettings: CurrencySettings;
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const value = useMemo(() => ({ settings, setSettings }), [settings]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrencySettings() {
  const context = useContext(CurrencyContext);
  if (!context) throw new Error("CurrencyProvider is missing.");
  return context;
}

export function useCurrencyFormatter() {
  const { settings } = useCurrencySettings();
  return useMemo(() => createCurrencyFormatter(settings), [settings]);
}

/**
 * Formatter for amounts the user types. Money inputs are always in the stored
 * currency, so these never follow the display conversion.
 */
export function useBaseCurrencyFormatter() {
  const { settings } = useCurrencySettings();
  return useMemo(() => createBaseCurrencyFormatter(settings), [settings]);
}

export function useCurrencySymbol() {
  const { settings } = useCurrencySettings();
  return useMemo(() => currencySymbol(settings), [settings]);
}

/** The stored currency's symbol, for adornments beside money inputs. */
export function useBaseCurrencySymbol() {
  const { settings } = useCurrencySettings();
  return useMemo(() => currencySymbol(baseCurrencySettings(settings)), [settings]);
}

/**
 * Conversion state for entry surfaces: whether a typed base-currency amount
 * will be shown as something else, and how to preview that.
 */
export function useDisplayConversion() {
  const { settings } = useCurrencySettings();
  return useMemo(
    () => ({
      converted: isConvertedDisplay(settings),
      baseCurrency: settings.baseCurrency,
      displayCurrency: settings.currency,
      rate: settings.rate,
      rateDate: settings.rateDate,
      formatDisplay: createCurrencyFormatter(settings),
    }),
    [settings],
  );
}
