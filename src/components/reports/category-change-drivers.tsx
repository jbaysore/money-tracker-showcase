import Link from "next/link";
import type {
  SpendingChangeDrivers,
  SpendingComparisonRow,
} from "@/lib/comparisons";
import type { CurrencyFormatter } from "@/lib/currency";
import { signedMoney } from "@/components/reports/format";

/** Analysis shows the full ranking; the Dashboard shows a shorter teaser. */
const CHANGE_DRIVER_LIMIT = 5;

function ChangeDriverList({
  title,
  rows,
  total,
  currentLabel,
  previousLabel,
  kind,
  limit,
  formatMoney,
  currentHrefFor,
  previousHrefFor,
}: {
  title: string;
  rows: SpendingComparisonRow[];
  total: number;
  currentLabel: string;
  previousLabel: string;
  kind: "increase" | "decrease";
  limit: number;
  formatMoney: CurrencyFormatter;
  currentHrefFor: (category: string) => string;
  previousHrefFor: (category: string) => string;
}) {
  const visibleRows = rows.slice(0, limit);
  const isIncrease = kind === "increase";

  return (
    <section
      className={`rounded-md border p-3 ${
        isIncrease
          ? "border-rose-200 bg-rose-50/40"
          : "border-emerald-200 bg-emerald-50/40"
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-zinc-900">{title}</h3>
        <p className="text-sm tabular-nums text-zinc-600">
          {formatMoney(total)} {isIncrease ? "added" : "removed"}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">
          No categories {isIncrease ? "increased" : "decreased"}.
        </p>
      ) : (
        <>
          <ol className="mt-3 divide-y divide-zinc-200/80">
            {visibleRows.map((row, index) => (
              <li
                key={row.key}
                className="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded bg-white text-xs font-medium text-zinc-500">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-zinc-900">
                    <Link
                      href={currentHrefFor(row.key)}
                      className="hover:underline"
                    >
                      {row.key}
                    </Link>
                  </p>
                  <p className="text-xs tabular-nums text-zinc-500">
                    {previousLabel}{" "}
                    <Link
                      href={previousHrefFor(row.key)}
                      className="hover:underline"
                    >
                      {formatMoney(row.previous)}
                    </Link>{" "}
                    → {currentLabel}{" "}
                    <Link
                      href={currentHrefFor(row.key)}
                      className="hover:underline"
                    >
                      {formatMoney(row.current)}
                    </Link>
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded px-2 py-1 text-sm font-medium tabular-nums ${
                    isIncrease
                      ? "bg-rose-100 text-rose-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {signedMoney(row.change, formatMoney)}
                </span>
              </li>
            ))}
          </ol>
          {rows.length > visibleRows.length ? (
            <p className="mt-3 text-xs text-zinc-500">
              Showing {visibleRows.length} of {rows.length} changed categories.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

export function CategoryChangeDriversSection({
  drivers,
  totalChange,
  currentLabel,
  previousLabel,
  limit = CHANGE_DRIVER_LIMIT,
  formatMoney,
  currentHrefFor,
  previousHrefFor,
}: {
  drivers: SpendingChangeDrivers;
  totalChange: number;
  currentLabel: string;
  previousLabel: string;
  /** How many movers to list per direction. */
  limit?: number;
  formatMoney: CurrencyFormatter;
  currentHrefFor: (category: string) => string;
  previousHrefFor: (category: string) => string;
}) {
  let direction = "was unchanged";
  if (totalChange > 0) direction = "increased";
  if (totalChange < 0) direction = "decreased";
  const hasIncreases = drivers.increaseTotal > 0;
  const hasDecreases = drivers.decreaseTotal > 0;

  let explanation = "No category-level spending changed.";
  if (hasIncreases && hasDecreases) {
    explanation = `Increases added ${formatMoney(
      drivers.increaseTotal,
    )}; decreases removed ${formatMoney(drivers.decreaseTotal)}.${
      totalChange === 0 ? " The movements canceled out overall." : ""
    }`;
  } else if (hasIncreases) {
    explanation = `Category increases added ${formatMoney(
      drivers.increaseTotal,
    )}.`;
  } else if (hasDecreases) {
    explanation = `Category decreases removed ${formatMoney(
      drivers.decreaseTotal,
    )}.`;
  }

  // The enclosing section supplies the heading; this reads as its lead line.
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Spending {direction}
        {totalChange === 0
          ? ""
          : ` by ${formatMoney(Math.abs(totalChange))}`} from{" "}
        {previousLabel} to {currentLabel}. {explanation}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChangeDriverList
          title="Largest increases"
          rows={drivers.increases}
          total={drivers.increaseTotal}
          currentLabel={currentLabel}
          previousLabel={previousLabel}
          kind="increase"
          limit={limit}
          formatMoney={formatMoney}
          currentHrefFor={currentHrefFor}
          previousHrefFor={previousHrefFor}
        />
        <ChangeDriverList
          title="Largest decreases"
          rows={drivers.decreases}
          total={drivers.decreaseTotal}
          currentLabel={currentLabel}
          previousLabel={previousLabel}
          kind="decrease"
          limit={limit}
          formatMoney={formatMoney}
          currentHrefFor={currentHrefFor}
          previousHrefFor={previousHrefFor}
        />
      </div>
    </div>
  );
}
