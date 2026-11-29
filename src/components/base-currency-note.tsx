"use client";

import { useDisplayConversion } from "@/components/currency-provider";

/**
 * Shown on every surface with a money input while the display currency differs
 * from the stored one. Entry is always in the stored currency — this says so,
 * so a converted total elsewhere never reads as the number to type here.
 */
export function BaseCurrencyNote({ className = "" }: { className?: string }) {
  const { converted, baseCurrency, displayCurrency, rate, rateDate } =
    useDisplayConversion();
  if (!converted) return null;
  return (
    <p
      className={`rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 ${className}`}
    >
      Enter amounts in <span className="font-medium">{baseCurrency}</span> — that is
      how they are stored. Reports display {displayCurrency} at 1 {baseCurrency} ={" "}
      {rate} {displayCurrency}
      {rateDate ? ` (${rateDate})` : ""}.
    </p>
  );
}

/**
 * Inline companion for a single money field: the typed base-currency value
 * rendered in the display currency.
 */
export function ConvertedAmountHint({ amount }: { amount: string | number }) {
  const { converted, formatDisplay, displayCurrency } = useDisplayConversion();
  const parsed = typeof amount === "number" ? amount : Number(String(amount).trim());
  if (!converted || !Number.isFinite(parsed) || parsed === 0) return null;
  return (
    <span className="mt-1 block text-xs text-zinc-500 tabular-nums">
      ≈ {formatDisplay(parsed)} {displayCurrency}
    </span>
  );
}
