import Link from "next/link";
import type {
  AmountComparison,
  SavingsRateComparison,
  SpendingChangeDrivers,
} from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
  PointsFormatter,
} from "@/lib/currency";
import type { MonthlySpendingAnomaly } from "@/lib/financial-health";

export function FinancialHealthSummary({
  monthLabel,
  previousLabel,
  spending,
  savingsRate,
  drivers,
  anomalies,
  reviewNotes,
  currentCategoryHrefFor,
  previousCategoryHrefFor,
  formatMoney,
  formatRate,
  formatPoints,
}: {
  monthLabel: string;
  previousLabel: string;
  spending: AmountComparison;
  savingsRate: SavingsRateComparison;
  drivers: SpendingChangeDrivers;
  anomalies: MonthlySpendingAnomaly[];
  reviewNotes: { open: number; overdue: number };
  currentCategoryHrefFor: (category: string) => string;
  previousCategoryHrefFor: (category: string) => string;
  formatMoney: CurrencyFormatter;
  formatRate: PercentageFormatter;
  formatPoints: PointsFormatter;
}) {
  const improvement = drivers.decreases[0];
  const negativeChange = drivers.increases[0];
  const anomaly = anomalies[0];
  const spendingDirection =
    spending.change < 0
      ? `down ${formatMoney(Math.abs(spending.change))}`
      : spending.change > 0
        ? `up ${formatMoney(spending.change)}`
        : "unchanged";

  return (
    <section className="rounded-md border border-violet-200 bg-violet-50/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">
            Financial health summary
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            {monthLabel} spending was {formatMoney(spending.current)}, {spendingDirection}{" "}
            from {previousLabel}.
          </p>
        </div>
        <span className="rounded bg-white px-2 py-1 text-xs font-medium text-violet-800">
          Monthly narrative
        </span>
      </div>

      <div className="mt-4 space-y-2.5 text-sm leading-6 text-zinc-700">
        <p>
          <strong className="text-zinc-900">Strongest improvement.</strong>{" "}
          {improvement ? (
            <>
              <Link
                href={
                  improvement.current > 0
                    ? currentCategoryHrefFor(improvement.key)
                    : previousCategoryHrefFor(improvement.key)
                }
                className="font-medium hover:underline"
              >
                {improvement.key}
              </Link>{" "}
              spending fell by {formatMoney(Math.abs(improvement.change))}.
            </>
          ) : (
            "No category spending decreased from the prior month."
          )}
        </p>
        <p>
          <strong className="text-zinc-900">Largest negative change.</strong>{" "}
          {negativeChange ? (
            <>
              <Link
                href={currentCategoryHrefFor(negativeChange.key)}
                className="font-medium hover:underline"
              >
                {negativeChange.key}
              </Link>{" "}
              spending rose by {formatMoney(negativeChange.change)}.
            </>
          ) : (
            "No category spending increased from the prior month."
          )}
        </p>
        <p>
          <strong className="text-zinc-900">Savings rate.</strong>{" "}
          {savingsRate.current === null ? (
            "Unavailable because the month has no positive income."
          ) : (
            <>
              {formatRate(savingsRate.current)}
              {savingsRate.change === null
                ? "; no comparable prior-month rate is available."
                : `, ${formatPoints(savingsRate.change)} percentage points versus ${previousLabel}.`}
            </>
          )}
        </p>
        <p>
          <strong className="text-zinc-900">Anomalies.</strong>{" "}
          {anomaly ? (
            <>
              <Link
                href={`/transactions/${anomaly.id}/edit`}
                className="font-medium hover:underline"
              >
                {anomaly.description || anomaly.category}
              </Link>{" "}
              was {formatMoney(anomaly.amount)}, versus a six-month typical
              charge of {formatMoney(anomaly.typicalAmount)} in {anomaly.category}
              {anomalies.length > 1
                ? `; ${anomalies.length - 1} more unusual purchase${anomalies.length === 2 ? "" : "s"} also flagged.`
                : "."}
            </>
          ) : (
            "No unusually large purchases had enough same-category history to flag."
          )}
        </p>
        <p>
          <strong className="text-zinc-900">Review items.</strong> Today,{" "}
          <Link href="/review-notes" className="font-medium hover:underline">
            {reviewNotes.open} open note{reviewNotes.open === 1 ? "" : "s"}
          </Link>
          {reviewNotes.overdue > 0
            ? `, including ${reviewNotes.overdue} overdue.`
            : "; none are overdue."}
        </p>
      </div>
    </section>
  );
}
