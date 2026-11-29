import Link from "next/link";
import {
  getExclusionNote,
  summarizeByBucket,
  summarizeByCategory,
  summarizeByMonth,
  summarizeByContext,
  summarizePeriod,
  summarizeSpendingByMonthAndBucket,
  type AnalysisFilters,
  type SummaryRow,
} from "@/lib/analysis";
import { listDistinctValues } from "@/lib/transactions";
import {
  createCurrencyFormatter,
  createPercentageFormatter,
  createPointsFormatter,
  createRateFormatter,
  type CurrencyFormatter,
} from "@/lib/currency";
import { getCurrencySettings } from "@/lib/currency-settings";
import {
  buildBucketMixTrend,
  buildRollingTrend,
  compareAmounts,
  compareBucketMix,
  compareSavingsRates,
  compareSpendingRows,
  rankSpendingChangeDrivers,
} from "@/lib/comparisons";
import { precedingRange } from "@/lib/date-ranges";
import { OpenSettingsLink } from "@/components/open-settings-link";
import {
  BucketMixTrendCard,
  BucketsSection,
} from "@/components/reports/buckets-section";
import { CategoryChangeDriversSection } from "@/components/reports/category-change-drivers";
import {
  RollingTrendsSection,
  SavingsRateSection,
} from "@/components/reports/rolling-trends";
import { SpendingComparisonTable } from "@/components/reports/spending-comparison-table";
import { TotalsStrip } from "@/components/dashboard/totals-strip";
import { reportDrilldownHref } from "@/lib/drilldown";
import type { EntryType } from "@/lib/db/schema";
import { listContextOptions } from "@/lib/contexts";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function shiftMonth(monthKey: string, delta: number) {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function monthBounds(monthKey: string) {
  const [y, m] = monthKey.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return { from: `${monthKey}-01`, to: `${monthKey}-${pad2(lastDay)}` };
}

type AnalysisViewFilters = AnalysisFilters & {
  raw: boolean;
  trendMonths: number;
};

function parseFilters(
  params: Record<string, string | string[] | undefined>,
): AnalysisViewFilters {
  const one = (key: string) => {
    const v = params[key];
    return typeof v === "string" && v.length > 0 ? v : undefined;
  };
  const entryType = one("entryType");
  const raw = one("raw") === "1";
  const cashFlow = one("mode") === "cashflow";
  const contextId = Number(one("contextId"));
  const trend = Number(one("trend"));
  return {
    trendMonths: [3, 6, 12].includes(trend) ? trend : 12,
    from: one("from"),
    to: one("to"),
    category: one("category"),
    bucket: one("bucket"),
    entryType:
      entryType === "income" || entryType === "spending"
        ? (entryType as EntryType)
        : undefined,
    contextId:
      Number.isInteger(contextId) && contextId > 0 ? contextId : undefined,
    excludeFromTotals: !raw,
    cashFlow,
    raw,
  };
}

// Green when net is positive (or zero), red when negative. These accent
// tokens render as light green / light red in dark mode and as readable
// deep green / red in light mode (same palette as the alert banners).
function netColorClass(net: number) {
  return net < 0 ? "text-red-800" : "text-emerald-900";
}

function SummaryTable({
  title,
  rows,
  keyLabel,
  overlapping = false,
  formatCurrency,
  hrefFor,
}: {
  title: string;
  rows: SummaryRow[];
  keyLabel: string;
  overlapping?: boolean;
  formatCurrency: CurrencyFormatter;
  /** Links a row's figures to the transactions behind them. */
  hrefFor: (key: string, entryType?: EntryType) => string;
}) {
  const incomeTotal = rows.reduce((s, r) => s + r.income, 0);
  const spendingTotal = rows.reduce((s, r) => s + r.spending, 0);

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-zinc-900">{title}</h2>
      {overlapping ? (
        <p className="text-xs text-zinc-500">
          Multi-context transactions appear in every matching row, so these rows should not be added together.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-md border border-zinc-200 bg-white">
        <table className="min-w-full divide-y divide-zinc-200 text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="px-2 py-2 md:px-3 font-medium">{keyLabel}</th>
              <th className="px-2 py-2 md:px-3 font-medium text-right">Income</th>
              <th className="px-2 py-2 md:px-3 font-medium text-right">Spending</th>
              <th className="px-2 py-2 md:px-3 font-medium text-right">Net</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-4 text-center text-zinc-500">
                  No data
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.key}>
                  <td className="px-2 py-2 md:px-3">
                    <Link href={hrefFor(row.key)} className="hover:underline">
                      {row.key}
                    </Link>
                  </td>
                  <td className="px-2 py-2 md:px-3 text-right tabular-nums">
                    <Link
                      href={hrefFor(row.key, "income")}
                      className="hover:underline"
                    >
                      {formatCurrency(row.income)}
                    </Link>
                  </td>
                  <td className="px-2 py-2 md:px-3 text-right tabular-nums">
                    <Link
                      href={hrefFor(row.key, "spending")}
                      className="hover:underline"
                    >
                      {formatCurrency(row.spending)}
                    </Link>
                  </td>
                  <td
                    className={`px-2 py-2 md:px-3 text-right font-medium tabular-nums ${netColorClass(
                      row.income - row.spending,
                    )}`}
                  >
                    <Link href={hrefFor(row.key)} className="hover:underline">
                      {formatCurrency(row.income - row.spending)}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && !overlapping ? (
            <tfoot className="bg-zinc-50 font-medium">
              <tr>
                <td className="px-2 py-2 md:px-3">Total</td>
                <td className="px-2 py-2 md:px-3 text-right tabular-nums">
                  {formatCurrency(incomeTotal)}
                </td>
                <td className="px-2 py-2 md:px-3 text-right tabular-nums">
                  {formatCurrency(spendingTotal)}
                </td>
                <td
                  className={`px-2 py-2 md:px-3 text-right tabular-nums ${netColorClass(
                    incomeTotal - spendingTotal,
                  )}`}
                >
                  {formatCurrency(incomeTotal - spendingTotal)}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}

function buildQuery(
  filters: AnalysisViewFilters,
  overrides: Record<string, string | undefined> = {},
) {
  const query = new URLSearchParams();
  const trend = overrides.trend ?? String(filters.trendMonths);
  const from = overrides.from ?? filters.from;
  const to = overrides.to ?? filters.to;
  const category = overrides.category ?? filters.category;
  const bucket = overrides.bucket ?? filters.bucket;
  const entryType = overrides.entryType ?? filters.entryType;
  const contextId = overrides.contextId ??
    (filters.contextId ? String(filters.contextId) : undefined);
  const raw = overrides.raw ?? (filters.raw ? "1" : undefined);
  const mode = overrides.mode ?? (filters.cashFlow ? "cashflow" : undefined);
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (category) query.set("category", category);
  if (bucket) query.set("bucket", bucket);
  if (entryType) query.set("entryType", entryType);
  if (contextId) query.set("contextId", contextId);
  if (raw === "1") query.set("raw", "1");
  if (mode === "cashflow") query.set("mode", "cashflow");
  // Only worth carrying when it differs from the default window.
  if (trend && trend !== "12") query.set("trend", trend);
  const qs = query.toString();
  return qs ? `?${qs}` : "";
}

export default async function AnalysisPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const currencySettings = getCurrencySettings();
  const formatCurrency = createCurrencyFormatter(currencySettings);
  const formatPercentage = createPercentageFormatter(currencySettings);
  const formatPoints = createPointsFormatter(currencySettings);
  const formatRate = createRateFormatter(currencySettings);
  const filters = parseFilters(params);
  const byMonth = summarizeByMonth(filters);
  const byCategory = summarizeByCategory(filters);
  const byBucket = summarizeByBucket(filters);
  const byContext = summarizeByContext(filters);
  const categories = listDistinctValues("category");
  const buckets = listDistinctValues("bucket");
  const contexts = listContextOptions(true);
  const excluded = getExclusionNote();

  const exportQuery = new URLSearchParams();
  if (filters.from) exportQuery.set("from", filters.from);
  if (filters.to) exportQuery.set("to", filters.to);
  if (filters.category) exportQuery.set("category", filters.category);
  if (filters.bucket) exportQuery.set("bucket", filters.bucket);
  if (filters.entryType) exportQuery.set("entryType", filters.entryType);
  if (filters.contextId) exportQuery.set("contextId", String(filters.contextId));
  const exportPath = `/api/export${exportQuery.toString() ? `?${exportQuery}` : ""}`;

  // Drill-downs return to exactly this view, and carry its filters, total mode
  // and raw setting so the listed rows add up to the figure that was clicked.
  const analysisReturnHref = `/analysis${buildQuery(filters)}`;
  const drilldownHref = (dimension: {
    from?: string;
    to?: string;
    category?: string;
    bucket?: string;
    contextId?: number;
    entryType?: EntryType;
  }) =>
    reportDrilldownHref({
      range: {
        from: dimension.from ?? filters.from,
        to: dimension.to ?? filters.to,
      },
      cashFlow: filters.cashFlow === true,
      contextId: dimension.contextId ?? filters.contextId,
      entryType: dimension.entryType ?? filters.entryType,
      category: dimension.category ?? filters.category,
      bucket: dimension.bucket ?? filters.bucket,
      includeExcludedCategories: filters.raw,
      returnHref: analysisReturnHref,
    });
  // A month row only covers the part of that month the filters allow.
  const monthHref = (monthKey: string, entryType?: EntryType) => {
    const monthStart = `${monthKey}-01`;
    const [year, month] = monthKey.split("-").map(Number);
    const monthEnd = `${monthKey}-${String(
      new Date(Date.UTC(year, month, 0)).getUTCDate(),
    ).padStart(2, "0")}`;
    return drilldownHref({
      from:
        filters.from && filters.from > monthStart ? filters.from : monthStart,
      to: filters.to && filters.to < monthEnd ? filters.to : monthEnd,
      entryType,
    });
  };
  const contextIdByName = new Map(
    contexts.map((context) => [context.name, context.id]),
  );

  // Trends are anchored on the end of the filtered range, or on the latest
  // month with data when the range is open-ended, and always have something to
  // show — unlike the comparison below, which needs both bounds.
  const trendEndMonth =
    (filters.to ? filters.to.slice(0, 7) : undefined) ??
    byMonth.at(-1)?.key ??
    null;
  const trendKeys = trendEndMonth
    ? Array.from({ length: filters.trendMonths }, (_, index) =>
        shiftMonth(trendEndMonth, index - filters.trendMonths + 1),
      )
    : [];
  const trendRange = trendEndMonth
    ? {
        from: monthBounds(trendKeys[0]).from,
        to: monthBounds(trendEndMonth).to,
      }
    : null;
  // The trend deliberately ignores from/to (it has its own window) but keeps
  // every other filter, so it describes the same slice of data as the tables.
  const trendFilters = trendRange
    ? { ...filters, ...trendRange }
    : null;
  const rollingTrend = trendFilters
    ? buildRollingTrend(summarizeByMonth(trendFilters), trendKeys)
    : [];
  const monthlyBucketMix = trendFilters
    ? summarizeSpendingByMonthAndBucket(trendFilters)
    : [];

  // Period-over-period comparison. A whole month compares with the previous
  // month, a whole year with the previous year, anything else with a window of
  // the same length before it.
  const comparisonRange = precedingRange(filters.from, filters.to);
  const currentPeriodLabel =
    filters.from && filters.to ? `${filters.from} → ${filters.to}` : "";
  const previousPeriodLabel = comparisonRange
    ? `${comparisonRange.from} → ${comparisonRange.to}`
    : "";
  const comparison = comparisonRange
    ? (() => {
        const current = summarizePeriod(filters);
        const previous = summarizePeriod({ ...filters, ...comparisonRange });
        const currentBuckets = summarizeByBucket(filters);
        const previousBuckets = summarizeByBucket({
          ...filters,
          ...comparisonRange,
        });
        const categoryRows = compareSpendingRows(
          summarizeByCategory(filters),
          summarizeByCategory({ ...filters, ...comparisonRange }),
        );
        return {
          totals: {
            income: compareAmounts(current.income, previous.income),
            spending: compareAmounts(current.spending, previous.spending),
            net: compareAmounts(current.net, previous.net),
          },
          savingsRate: compareSavingsRates(current, previous),
          bucketMix: compareBucketMix(currentBuckets, previousBuckets),
          bucketMovements: compareSpendingRows(currentBuckets, previousBuckets),
          categories: categoryRows,
          drivers: rankSpendingChangeDrivers(categoryRows),
        };
      })()
    : null;

  // Bucket colours and stacking order stay stable across the mix table and the
  // trend by ranking every bucket that appears in either.
  const bucketMixTotals = new Map<string, number>();
  for (const row of [
    ...(comparison?.bucketMix.rows ?? []).map((item) => ({
      bucket: item.key,
      spending: item.current + item.previous,
    })),
    ...monthlyBucketMix,
  ]) {
    bucketMixTotals.set(
      row.bucket,
      (bucketMixTotals.get(row.bucket) ?? 0) + row.spending,
    );
  }
  const bucketMixKeys = [...bucketMixTotals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key]) => key);
  const bucketMixTrend = buildBucketMixTrend(
    monthlyBucketMix,
    trendKeys,
    bucketMixKeys,
  );
  const trendRangeLinks = [3, 6, 12].map((months) => ({
    months,
    href: `/analysis${buildQuery(filters, { trend: String(months) })}`,
  }));
  const comparisonHref = (
    range: { from: string; to: string },
    dimension: {
      entryType?: EntryType;
      category?: string;
      bucket?: string;
    } = {},
  ) =>
    reportDrilldownHref({
      range,
      cashFlow: filters.cashFlow === true,
      contextId: filters.contextId,
      includeExcludedCategories: filters.raw,
      returnHref: analysisReturnHref,
      ...dimension,
    });

  const rawToggleHref = filters.raw
    ? `/analysis${buildQuery(filters, { raw: undefined })}`
    : `/analysis${buildQuery({ ...filters, raw: true }, { raw: "1" })}`;
  const cashFlowToggleHref = filters.cashFlow
    ? `/analysis${buildQuery({ ...filters, cashFlow: false }, { mode: undefined })}`
    : `/analysis${buildQuery(
        { ...filters, cashFlow: true },
        { mode: "cashflow" },
      )}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-zinc-900">
            Analysis
          </h1>
          {/* Only worth saying when exclusions are in play one way or another. */}
          {filters.raw || excluded.length > 0 ? (
            <p className="mt-1 max-w-2xl text-sm text-zinc-600">
              {filters.raw ? (
                <>
                  Showing <strong>raw</strong> totals (excluded categories
                  included).{" "}
                  <Link href={rawToggleHref} className="underline">
                    Use exclusions
                  </Link>
                </>
              ) : (
                <>
                  Totals omit excluded categories:{" "}
                  <span className="font-medium">{excluded.join(", ")}</span>.{" "}
                  <OpenSettingsLink className="underline">
                    Settings
                  </OpenSettingsLink>
                  {" · "}
                  <Link href={rawToggleHref} className="underline">
                    Show raw totals
                  </Link>
                </>
              )}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Link
            href={cashFlowToggleHref}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
          >
            Show {filters.cashFlow ? "personal" : "cash flow"}
          </Link>
          <a
            href={exportPath}
            className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Export CSV
          </a>
        </div>
      </div>

      <p className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-600">
        <span className="font-medium text-zinc-900">
          {filters.cashFlow ? "Cash-flow view:" : "Personal view:"}
        </span>{" "}
        {filters.cashFlow
          ? "linked reimbursement portions are included."
          : "linked reimbursement portions are removed from income and spending."}
      </p>

      <form className="grid grid-cols-2 gap-3 rounded-md border border-zinc-200 bg-white p-4 lg:grid-cols-7">
        {filters.raw ? <input type="hidden" name="raw" value="1" /> : null}
        {filters.cashFlow ? (
          <input type="hidden" name="mode" value="cashflow" />
        ) : null}
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">From</span>
          <input
            type="date"
            name="from"
            defaultValue={filters.from ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">To</span>
          <input
            type="date"
            name="to"
            defaultValue={filters.to ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Category</span>
          <input
            type="text"
            name="category"
            list="analysis-categories"
            defaultValue={filters.category ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          />
          <datalist id="analysis-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Bucket</span>
          <input
            type="text"
            name="bucket"
            list="analysis-buckets"
            defaultValue={filters.bucket ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          />
          <datalist id="analysis-buckets">
            {buckets.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Type</span>
          <select
            name="entryType"
            defaultValue={filters.entryType ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          >
            <option value="">All</option>
            <option value="spending">Spending</option>
            <option value="income">Income</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Context</span>
          <select
            name="contextId"
            defaultValue={filters.contextId ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          >
            <option value="">All</option>
            {contexts.map((context) => (
              <option key={context.id} value={context.id}>
                {context.name}{context.archived ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
        <div className="col-span-2 flex items-end gap-2 lg:col-span-1">
          <button
            type="submit"
            className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white hover:bg-zinc-800 lg:py-1.5"
          >
            Apply
          </button>
          <Link
            href="/analysis"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50 lg:py-1.5"
          >
            Clear
          </Link>
        </div>
      </form>

      {/* How the numbers moved comes before what they are: the comparison and
          trends answer "how am I doing", the tables below answer "on what". */}
      {comparison ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">
              Compared with the preceding period
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-zinc-500">
              {currentPeriodLabel} measured against {previousPeriodLabel},{" "}
              {comparisonRange!.basis === "month"
                ? "the preceding calendar month."
                : comparisonRange!.basis === "year"
                  ? "the preceding calendar year."
                  : "the period of the same length immediately before it."}
            </p>
          </div>
          <TotalsStrip
            income={comparison.totals.income}
            spending={comparison.totals.spending}
            net={comparison.totals.net}
            previousLabel="the preceding period"
            formatMoney={formatCurrency}
            formatPercentage={formatPercentage}
            currentHrefs={{
              income: comparisonHref(
                { from: filters.from!, to: filters.to! },
                { entryType: "income" },
              ),
              spending: comparisonHref(
                { from: filters.from!, to: filters.to! },
                { entryType: "spending" },
              ),
              net: comparisonHref({ from: filters.from!, to: filters.to! }),
            }}
            previousHrefs={{
              income: comparisonHref(comparisonRange!, {
                entryType: "income",
              }),
              spending: comparisonHref(comparisonRange!, {
                entryType: "spending",
              }),
              net: comparisonHref(comparisonRange!),
            }}
          />
          <SavingsRateSection
            comparison={comparison.savingsRate}
            currentLabel={currentPeriodLabel}
            previousLabel={previousPeriodLabel}
            formatRate={formatRate}
            formatPoints={formatPoints}
          />
        </section>
      ) : (
        <p className="rounded-md border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500">
          Set both a <span className="font-medium">From</span> and{" "}
          <span className="font-medium">To</span> date to compare this period
          with the one before it.
        </p>
      )}

      {trendEndMonth ? (
        <RollingTrendsSection
          trend={rollingTrend}
          trendMonths={filters.trendMonths}
          rangeLinks={trendRangeLinks}
          endingMonth={trendEndMonth}
          formatMoney={formatCurrency}
          formatRate={formatRate}
        />
      ) : null}

      {comparison ? (
        <BucketsSection
          comparison={comparison.bucketMix}
          movements={comparison.bucketMovements}
          trend={bucketMixTrend}
          bucketKeys={bucketMixKeys}
          currentLabel={currentPeriodLabel}
          previousLabel={previousPeriodLabel}
          trendMonths={filters.trendMonths}
          endingMonth={trendEndMonth ?? ""}
          formatMoney={formatCurrency}
          formatRate={formatRate}
          formatPercentage={formatPercentage}
          formatPoints={formatPoints}
          hrefForBucket={(bucket) =>
            comparisonHref(
              { from: filters.from!, to: filters.to! },
              { bucket, entryType: "spending" },
            )
          }
          previousHrefForBucket={(bucket) =>
            comparisonHref(comparisonRange!, { bucket, entryType: "spending" })
          }
        />
      ) : trendEndMonth ? (
        // No comparison period, but the mix over time still stands alone.
        <BucketMixTrendCard
          trend={bucketMixTrend}
          bucketKeys={bucketMixKeys}
          trendMonths={filters.trendMonths}
          endingMonth={trendEndMonth}
          formatMoney={formatCurrency}
          formatRate={formatRate}
          standalone
        />
      ) : null}

      {comparison ? (
        <section className="min-w-0 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">
              What moved spending
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-zinc-500">
              Categories that changed, largest first. Unchanged categories
              appear only in the full table below.
            </p>
          </div>
          <CategoryChangeDriversSection
            drivers={comparison.drivers}
            totalChange={comparison.totals.spending.change}
            currentLabel={currentPeriodLabel}
            previousLabel={previousPeriodLabel}
            formatMoney={formatCurrency}
            currentHrefFor={(category) =>
              comparisonHref(
                { from: filters.from!, to: filters.to! },
                { category, entryType: "spending" },
              )
            }
            previousHrefFor={(category) =>
              comparisonHref(comparisonRange!, {
                category,
                entryType: "spending",
              })
            }
          />
          <details className="min-w-0 rounded-md border border-zinc-200 bg-white">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-900">
              All {comparison.categories.length} categor
              {comparison.categories.length === 1 ? "y" : "ies"} compared
            </summary>
            <div className="border-t border-zinc-200 px-4 pb-4 pt-3">
              <SpendingComparisonTable
                title={`${currentPeriodLabel} compared with ${previousPeriodLabel}`}
                dimensionLabel="Category"
                rows={comparison.categories}
                currentLabel="This period"
                previousLabel="Preceding"
                formatMoney={formatCurrency}
                formatPercentage={formatPercentage}
                currentHrefFor={(category) =>
                  comparisonHref(
                    { from: filters.from!, to: filters.to! },
                    { category, entryType: "spending" },
                  )
                }
                previousHrefFor={(category) =>
                  comparisonHref(comparisonRange!, {
                    category,
                    entryType: "spending",
                  })
                }
              />
            </div>
          </details>
        </section>
      ) : null}

      <SummaryTable
        title="By month"
        keyLabel="Month"
        rows={byMonth}
        formatCurrency={formatCurrency}
        hrefFor={monthHref}
      />
      <SummaryTable
        title="By category"
        keyLabel="Category"
        rows={byCategory}
        formatCurrency={formatCurrency}
        hrefFor={(category, entryType) =>
          drilldownHref({ category, entryType })
        }
      />
      <SummaryTable
        title="By bucket"
        keyLabel="Bucket"
        rows={byBucket}
        formatCurrency={formatCurrency}
        hrefFor={(bucket, entryType) => drilldownHref({ bucket, entryType })}
      />
      {/* Contexts are optional, so this lens is only shown once some exist. */}
      {byContext.length > 0 ? (
        <SummaryTable
          title="By context"
          keyLabel="Context"
          rows={byContext}
          overlapping
          formatCurrency={formatCurrency}
          hrefFor={(name, entryType) =>
            drilldownHref({
              contextId: contextIdByName.get(name),
              entryType,
            })
          }
        />
      ) : null}
    </div>
  );
}
