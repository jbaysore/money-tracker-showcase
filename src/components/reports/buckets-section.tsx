import Link from "next/link";
import type {
  BucketMixComparison,
  BucketMixTrendPoint,
  SpendingComparisonRow,
} from "@/lib/comparisons";
import type {
  CurrencyFormatter,
  PercentageFormatter,
  PointsFormatter,
} from "@/lib/currency";
import { percentageLabel, signedMoney } from "@/components/reports/format";

const BUCKET_MIX_COLORS = [
  "#2563eb",
  "#f59e0b",
  "#7c3aed",
  "#059669",
  "#e11d48",
  "#0891b2",
  "#71717a",
  "#d97706",
];

export function BucketsSection({
  comparison,
  movements,
  trend,
  bucketKeys,
  currentLabel,
  previousLabel,
  trendMonths,
  endingMonth,
  formatMoney,
  formatRate,
  formatPercentage,
  formatPoints,
  hrefForBucket,
  previousHrefForBucket,
}: {
  comparison: BucketMixComparison;
  /** Period-over-period movement for the same buckets. */
  movements: SpendingComparisonRow[];
  trend: BucketMixTrendPoint[];
  bucketKeys: string[];
  currentLabel: string;
  previousLabel: string;
  trendMonths: number;
  endingMonth: string;
  formatMoney: CurrencyFormatter;
  formatRate: PercentageFormatter;
  formatPercentage: PercentageFormatter;
  formatPoints: PointsFormatter;
  hrefForBucket: (bucket: string) => string;
  previousHrefForBucket: (bucket: string) => string;
}) {
  const colorByBucket = new Map(
    bucketKeys.map((key, index) => [
      key,
      BUCKET_MIX_COLORS[index % BUCKET_MIX_COLORS.length],
    ]),
  );
  const roleLabels = {
    essential: "Essential",
    discretionary: "Discretionary",
    other: "Other / unclassified",
  } as const;
  // One row per bucket carrying both what it spent and how its share moved,
  // rather than repeating the same buckets across separate tables.
  const movementByKey = new Map(movements.map((row) => [row.key, row]));
  const rows = comparison.rows.map((row) => ({
    ...row,
    movement: movementByKey.get(row.key),
  }));

  return (
    <section className="min-w-0 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">
          Spending by bucket
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">
          Essential and discretionary shares are derived from bucket names.
          Mix changes compare each bucket&apos;s share of total spending, in
          percentage points.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {comparison.roles.map((item) => (
          <article
            key={item.role}
            className="rounded-md border border-zinc-200 bg-white px-4 py-3"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              {roleLabels[item.role]}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-2xl font-semibold tabular-nums text-zinc-900">
                {formatRate(item.currentShare)}
              </p>
              <p className="text-sm tabular-nums text-zinc-500">
                {formatMoney(item.current)}
              </p>
            </div>
            <p className="mt-2 text-xs tabular-nums text-zinc-500">
              {previousLabel}: {formatRate(item.previousShare)} ·{" "}
              <span className="text-zinc-700">
                {formatPoints(item.shareChange)} pts
              </span>
            </p>
          </article>
        ))}
      </div>

      <div className="rounded-md border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold text-zinc-900">
            {currentLabel} bucket shares
          </h3>
          <p className="text-sm tabular-nums text-zinc-500">
            {formatMoney(comparison.currentTotal)} total spending
          </p>
        </div>
        {comparison.currentTotal > 0 ? (
          <>
            <div
              className="mt-3 flex h-8 overflow-hidden rounded bg-zinc-100"
              aria-hidden="true"
            >
              {comparison.rows.map((row) =>
                row.currentShare > 0 ? (
                  <div
                    key={row.key}
                    title={`${row.key}: ${formatRate(row.currentShare)}`}
                    style={{
                      width: `${row.currentShare * 100}%`,
                      backgroundColor: colorByBucket.get(row.key),
                    }}
                  />
                ) : null,
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-600">
              {comparison.rows.map((row) => (
                <Link
                  key={row.key}
                  href={hrefForBucket(row.key)}
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <span
                    className="size-2.5 rounded-sm"
                    style={{ backgroundColor: colorByBucket.get(row.key) }}
                    aria-hidden="true"
                  />
                  {row.key} {formatRate(row.currentShare)}
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-zinc-500">
            No spending in this period.
          </p>
        )}
      </div>

      <div className="max-w-full overflow-x-auto rounded-md border border-zinc-200 bg-white">
        <table className="min-w-[52rem] divide-y divide-zinc-200 text-sm">
          <caption className="px-3 pt-3 text-left text-xs text-zinc-500">
            Spending per bucket and how each one moved. New means the prior
            period was zero; the same filters and total mode apply to both.
          </caption>
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="px-3 py-2 font-medium">Bucket</th>
              <th className="px-3 py-2 text-right font-medium">
                {currentLabel}
              </th>
              <th className="px-3 py-2 text-right font-medium">
                {previousLabel}
              </th>
              <th className="px-3 py-2 text-right font-medium">Change</th>
              <th className="px-3 py-2 text-right font-medium">% change</th>
              <th className="px-3 py-2 text-right font-medium">Share</th>
              <th className="px-3 py-2 text-right font-medium">Mix change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center text-zinc-500">
                  No spending in either period
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.key}>
                  <td className="px-3 py-2 font-medium text-zinc-800">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="size-2.5 rounded-sm"
                        style={{ backgroundColor: colorByBucket.get(row.key) }}
                        aria-hidden="true"
                      />
                      <Link
                        href={hrefForBucket(row.key)}
                        className="hover:underline"
                      >
                        {row.key}
                      </Link>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <Link
                      href={hrefForBucket(row.key)}
                      className="hover:underline"
                    >
                      {formatMoney(row.current)}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <Link
                      href={previousHrefForBucket(row.key)}
                      className="hover:underline"
                    >
                      {formatMoney(row.previous)}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {signedMoney(row.current - row.previous, formatMoney)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.movement
                      ? percentageLabel(row.movement, formatPercentage)
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatRate(row.currentShare)}
                    <span className="ml-1 text-xs text-zinc-500">
                      from {formatRate(row.previousShare)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPoints(row.shareChange)} pts
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <BucketMixTrendCard
        trend={trend}
        bucketKeys={bucketKeys}
        trendMonths={trendMonths}
        endingMonth={endingMonth}
        formatMoney={formatMoney}
        formatRate={formatRate}
      />
    </section>
  );
}

/**
 * The stacked monthly mix on its own. Unlike the rest of BucketsSection it
 * needs no prior period, so Analysis can show it whenever a trend window
 * exists — even with no date filter set.
 */
export function BucketMixTrendCard({
  trend,
  bucketKeys,
  trendMonths,
  endingMonth,
  formatMoney,
  formatRate,
  standalone = false,
}: {
  trend: BucketMixTrendPoint[];
  bucketKeys: string[];
  trendMonths: number;
  endingMonth: string;
  formatMoney: CurrencyFormatter;
  formatRate: PercentageFormatter;
  /** Renders its own section heading when shown outside BucketsSection. */
  standalone?: boolean;
}) {
  const colorByBucket = new Map(
    bucketKeys.map((key, index) => [
      key,
      BUCKET_MIX_COLORS[index % BUCKET_MIX_COLORS.length],
    ]),
  );
  return (
    <section className="min-w-0 space-y-4">
      {standalone ? (
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">
            Spending mix over time
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-500">
            Each month&apos;s spending split by bucket. Set a date range to also
            compare bucket shares with the preceding period.
          </p>
        </div>
      ) : null}
      <div className="rounded-md border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold text-zinc-900">
            {trendMonths}-month mix trend
          </h3>
          <p className="text-sm text-zinc-500">Ending {endingMonth}</p>
        </div>
        <div className="mt-4 space-y-3">
          {trend.map((point) => (
            <div
              key={point.key}
              className="grid gap-1.5 sm:grid-cols-[5.5rem_1fr_6.5rem] sm:items-center sm:gap-3"
            >
              <p className="text-xs font-medium tabular-nums text-zinc-600">
                {point.key}
              </p>
              {point.total > 0 ? (
                <div
                  className="flex h-5 overflow-hidden rounded bg-zinc-100"
                  aria-label={`${point.key} spending mix`}
                >
                  {point.buckets.map((bucket) =>
                    bucket.share > 0 ? (
                      <div
                        key={bucket.key}
                        title={`${bucket.key}: ${formatRate(bucket.share)} (${formatMoney(bucket.spending)})`}
                        style={{
                          width: `${bucket.share * 100}%`,
                          backgroundColor: colorByBucket.get(bucket.key),
                        }}
                      />
                    ) : null,
                  )}
                </div>
              ) : (
                <div className="flex h-5 items-center rounded bg-zinc-100 px-2 text-[10px] text-zinc-500">
                  No spending
                </div>
              )}
              <p className="text-right text-xs tabular-nums text-zinc-500">
                {formatMoney(point.total)}
              </p>
            </div>
          ))}
        </div>
        <ul className="sr-only">
          {trend.flatMap((point) =>
            point.buckets
              .filter((bucket) => bucket.spending > 0)
              .map((bucket) => (
                <li key={`${point.key}-${bucket.key}`}>
                  {point.key}, {bucket.key}: {formatRate(bucket.share)}, {formatMoney(bucket.spending)}
                </li>
              )),
          )}
        </ul>
      </div>
    </section>
  );
}
