import Link from "next/link";
import type { SpendingComparisonRow } from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
} from "@/lib/currency";
import { percentageLabel, signedMoney } from "@/components/reports/format";

export function SpendingComparisonTable({
  title,
  dimensionLabel,
  rows,
  currentLabel,
  previousLabel,
  formatMoney,
  formatPercentage,
  currentHrefFor,
  previousHrefFor,
}: {
  title: string;
  dimensionLabel: string;
  rows: SpendingComparisonRow[];
  currentLabel: string;
  previousLabel: string;
  formatMoney: CurrencyFormatter;
  formatPercentage: PercentageFormatter;
  currentHrefFor: (key: string) => string;
  previousHrefFor: (key: string) => string;
}) {
  return (
    <section className="min-w-0 space-y-2">
      <h3 className="font-semibold text-zinc-900">{title}</h3>
      <div className="overflow-x-auto rounded-md border border-zinc-200 bg-white">
        <table className="min-w-[42rem] divide-y divide-zinc-200 text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="px-3 py-2 font-medium">{dimensionLabel}</th>
              <th className="px-3 py-2 text-right font-medium">{currentLabel}</th>
              <th className="px-3 py-2 text-right font-medium">{previousLabel}</th>
              <th className="px-3 py-2 text-right font-medium">Amount change</th>
              <th className="px-3 py-2 text-right font-medium">% change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-zinc-500">
                  No spending in either period
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.key}>
                  <td className="px-3 py-2 font-medium text-zinc-800">
                    <Link href={currentHrefFor(row.key)} className="hover:underline">
                      {row.key}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <Link
                      href={currentHrefFor(row.key)}
                      className="hover:underline"
                    >
                      {formatMoney(row.current)}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <Link
                      href={previousHrefFor(row.key)}
                      className="hover:underline"
                    >
                      {formatMoney(row.previous)}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {signedMoney(row.change, formatMoney)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {percentageLabel(row, formatPercentage)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
