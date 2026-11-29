import type {
  AmountComparison,
} from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
} from "@/lib/currency";

export function signedMoney(amount: number, formatMoney: CurrencyFormatter) {
  return amount > 0 ? `+${formatMoney(amount)}` : formatMoney(amount);
}

export function percentageLabel(
  comparison: AmountComparison,
  formatPercentage: PercentageFormatter,
) {
  if (comparison.percentChange !== null) {
    return formatPercentage(comparison.percentChange);
  }
  return comparison.current !== 0 ? "New" : "—";
}
