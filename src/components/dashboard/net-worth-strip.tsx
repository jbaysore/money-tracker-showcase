import Link from "next/link";
import type { AmountComparison } from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
} from "@/lib/currency";
import { percentageLabel, signedMoney } from "@/components/reports/format";

export function NetWorthStrip({
  latestDate,
  assets,
  liabilities,
  netWorth,
  comparison,
  formatMoney,
  formatPercentage,
}: {
  latestDate: string | null;
  assets: number;
  liabilities: number;
  netWorth: number;
  comparison: AmountComparison | null;
  formatMoney: CurrencyFormatter;
  formatPercentage: PercentageFormatter;
}) {
  return (
    <section className="rounded-md border border-zinc-200 bg-white px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Net worth
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">
            {latestDate ? formatMoney(netWorth) : "—"}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            {latestDate
              ? `as of ${latestDate}`
              : "No snapshots yet"}
          </p>
        </div>
        {latestDate ? (
          <div className="flex flex-wrap gap-4 text-sm">
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Assets
              </p>
              <p className="mt-0.5 tabular-nums text-zinc-900">
                {formatMoney(assets)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Liabilities
              </p>
              <p className="mt-0.5 tabular-nums text-zinc-900">
                {formatMoney(liabilities)}
              </p>
            </div>
            {comparison ? (
              <div>
                <p className="text-xs uppercase tracking-wide text-zinc-500">
                  vs last snapshot
                </p>
                <p className="mt-0.5 tabular-nums text-zinc-700">
                  {signedMoney(comparison.change, formatMoney)}
                  <span className="text-zinc-400"> · </span>
                  {percentageLabel(comparison, formatPercentage)}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <Link href="/net-worth" className="mt-2 inline-flex text-sm underline">
        {latestDate ? "View net worth" : "Log a snapshot"}
      </Link>
    </section>
  );
}
