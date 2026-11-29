import Link from "next/link";
import type { AmountComparison } from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
} from "@/lib/currency";
import { percentageLabel, signedMoney } from "@/components/reports/format";

function ComparisonMetricCard({
  label,
  comparison,
  previousLabel,
  formatMoney,
  formatPercentage,
  currentHref,
  previousHref,
}: {
  label: string;
  comparison: AmountComparison;
  previousLabel: string;
  formatMoney: CurrencyFormatter;
  formatPercentage: PercentageFormatter;
  currentHref: string;
  previousHref: string;
}) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <Link
        href={currentHref}
        className="mt-1 block text-2xl font-semibold tabular-nums text-zinc-900 hover:underline"
      >
        {formatMoney(comparison.current)}
      </Link>
      <p className="mt-1 text-xs text-zinc-500">
        {previousLabel}:{" "}
        <Link href={previousHref} className="hover:underline">
          {formatMoney(comparison.previous)}
        </Link>
      </p>
      <div className="mt-2 inline-flex flex-wrap gap-x-2 rounded bg-zinc-100 px-2 py-1 text-sm tabular-nums text-zinc-700">
        <span>{signedMoney(comparison.change, formatMoney)}</span>
        <span aria-hidden="true">·</span>
        <span>{percentageLabel(comparison, formatPercentage)}</span>
      </div>
    </div>
  );
}

export function TotalsStrip({
  income,
  spending,
  net,
  previousLabel,
  formatMoney,
  formatPercentage,
  currentHrefs,
  previousHrefs,
}: {
  income: AmountComparison;
  spending: AmountComparison;
  net: AmountComparison;
  previousLabel: string;
  formatMoney: CurrencyFormatter;
  formatPercentage: PercentageFormatter;
  currentHrefs: Record<"income" | "spending" | "net", string>;
  previousHrefs: Record<"income" | "spending" | "net", string>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <ComparisonMetricCard
        label="Income"
        comparison={income}
        previousLabel={previousLabel}
        formatMoney={formatMoney}
        formatPercentage={formatPercentage}
        currentHref={currentHrefs.income}
        previousHref={previousHrefs.income}
      />
      <ComparisonMetricCard
        label="Spending"
        comparison={spending}
        previousLabel={previousLabel}
        formatMoney={formatMoney}
        formatPercentage={formatPercentage}
        currentHref={currentHrefs.spending}
        previousHref={previousHrefs.spending}
      />
      <ComparisonMetricCard
        label="Net"
        comparison={net}
        previousLabel={previousLabel}
        formatMoney={formatMoney}
        formatPercentage={formatPercentage}
        currentHref={currentHrefs.net}
        previousHref={previousHrefs.net}
      />
    </div>
  );
}
