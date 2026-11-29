import Link from "next/link";
import {
  getExclusionNote,
  listDataYearRange,
  summarizeByCategory,
  summarizePeriod,
} from "@/lib/analysis";
import {
  createCurrencyFormatter,
  createPercentageFormatter,
  createPointsFormatter,
  createRateFormatter,
} from "@/lib/currency";
import { getCurrencySettings } from "@/lib/currency-settings";
import {
  compareAmounts,
  compareSavingsRates,
  compareSpendingRows,
  rankSpendingChangeDrivers,
} from "@/lib/comparisons";
import { OpenSettingsLink } from "@/components/open-settings-link";
import { CategoryChangeDriversSection } from "@/components/reports/category-change-drivers";
import { FinancialHealthSummary } from "@/components/dashboard/financial-health-summary";
import { SavingsRateSection } from "@/components/reports/rolling-trends";
import { TotalsStrip } from "@/components/dashboard/totals-strip";
import { NetWorthStrip } from "@/components/dashboard/net-worth-strip";
import { reportDrilldownHref } from "@/lib/drilldown";
import { listNetWorthSnapshots } from "@/lib/net-worth";
import { listReimbursementCases } from "@/lib/reimbursements";
import { listContextOptions } from "@/lib/contexts";
import { listPersonalDebtCases } from "@/lib/personal-debts";
import { reviewNoteCounts } from "@/lib/review-notes";
import { toISODate } from "@/lib/date-ranges";
import { detectMonthlySpendingAnomalies } from "@/lib/financial-health";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function shiftMonth(monthKey: string, delta: number) {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function monthBounds(monthKey: string) {
  const [y, m] = monthKey.split("-").map(Number);
  const from = `${monthKey}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const to = `${monthKey}-${pad2(lastDay)}`;
  return { from, to };
}

function yearBounds(year: number) {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const currencySettings = getCurrencySettings();
  const formatMoney = createCurrencyFormatter(currencySettings);
  const formatPercentage = createPercentageFormatter(currencySettings);
  const formatPoints = createPointsFormatter(currencySettings);
  const formatRate = createRateFormatter(currencySettings);
  const one = (key: string) => {
    const v = params[key];
    return typeof v === "string" && v.length > 0 ? v : undefined;
  };

  const view = one("view") === "year" ? "year" : "month";
  const cashFlow = one("mode") === "cashflow";
  const parsedContextId = Number(one("contextId"));
  const contextId =
    Number.isInteger(parsedContextId) && parsedContextId > 0
      ? parsedContextId
      : undefined;
  const { minYear, maxYear } = listDataYearRange();
  const nowYear = new Date().getFullYear();

  const monthKey =
    one("month") && /^\d{4}-\d{2}$/.test(one("month")!)
      ? one("month")!
      : currentMonthKey();

  const yearParam = Number(one("year"));
  const year = Number.isFinite(yearParam)
    ? Math.min(maxYear, Math.max(minYear, yearParam))
    : Math.min(maxYear, Math.max(minYear, nowYear));

  const excluded = getExclusionNote();
  const baseFilters = { excludeFromTotals: true as const, cashFlow, contextId };
  const contexts = listContextOptions(true);
  const reimbursementCases = listReimbursementCases();
  const personalDebts = listPersonalDebtCases();
  const reviewNotes = reviewNoteCounts(toISODate(new Date()));
  const netWorthSnapshots = listNetWorthSnapshots();
  const latestNetWorth = netWorthSnapshots[0] ?? null;
  const previousNetWorth = netWorthSnapshots[1] ?? null;
  const netWorthComparison = latestNetWorth
    ? compareAmounts(
        latestNetWorth.totals.netWorth,
        previousNetWorth?.totals.netWorth ?? 0,
      )
    : null;
  const owedByMe = personalDebts
    .filter((item) => item.status !== "forgiven")
    .reduce((total, item) => total + Math.max(item.balance, 0), 0);
  const openPersonalDebts = personalDebts.filter(
    (item) => item.status === "outstanding" || item.status === "partial",
  );
  const owedToMe = reimbursementCases
    .filter((item) => item.status !== "written_off")
    .reduce((total, item) => total + Math.max(item.balance, 0), 0);
  const openReimbursements = reimbursementCases.filter(
    (item) => item.balance > 0 && item.status !== "written_off",
  );
  const oldestOpen = [...openReimbursements].sort((a, b) =>
    (a.oldestTransactionDate ?? a.createdAt).localeCompare(
      b.oldestTransactionDate ?? b.createdAt,
    ),
  )[0];
  const contextQuery = contextId ? `&contextId=${contextId}` : "";
  const modeQuery = `${cashFlow ? "&mode=cashflow" : ""}${contextQuery}`;

  const monthRange = monthBounds(monthKey);
  const yearRange = yearBounds(year);
  const prevMonth = shiftMonth(monthKey, -1);
  const nextMonth = shiftMonth(monthKey, 1);
  const currentRange = view === "month" ? monthRange : yearRange;
  const previousRange =
    view === "month" ? monthBounds(prevMonth) : yearBounds(year - 1);
  const currentPeriodLabel = view === "month" ? monthKey : String(year);
  const previousPeriodLabel = view === "month" ? prevMonth : String(year - 1);
  const dashboardPeriodQuery =
    view === "month" ? `view=month&month=${monthKey}` : `view=year&year=${year}`;
  const dashboardReturnHref = `/dashboard?${dashboardPeriodQuery}${
    cashFlow ? "&mode=cashflow" : ""
  }${contextQuery}`;
  const drilldownHref = (
    range: { from: string; to: string },
    dimension: {
      entryType?: "income" | "spending";
      category?: string;
      bucket?: string;
    } = {},
  ) =>
    reportDrilldownHref({
      range,
      cashFlow,
      contextId,
      returnHref: dashboardReturnHref,
      ...dimension,
    });
  const currentTotalHrefs = {
    income: drilldownHref(currentRange, { entryType: "income" }),
    spending: drilldownHref(currentRange, { entryType: "spending" }),
    net: drilldownHref(currentRange),
  };
  const previousTotalHrefs = {
    income: drilldownHref(previousRange, { entryType: "income" }),
    spending: drilldownHref(previousRange, { entryType: "spending" }),
    net: drilldownHref(previousRange),
  };

  const period = summarizePeriod({ ...baseFilters, ...currentRange });
  const previousPeriod = summarizePeriod({ ...baseFilters, ...previousRange });

  const categories = summarizeByCategory({ ...baseFilters, ...currentRange });
  const previousCategories = summarizeByCategory({
    ...baseFilters,
    ...previousRange,
  });

  const periodComparisons = {
    income: compareAmounts(period.income, previousPeriod.income),
    spending: compareAmounts(period.spending, previousPeriod.spending),
    net: compareAmounts(period.net, previousPeriod.net),
  };
  const categoryComparisons = compareSpendingRows(
    categories,
    previousCategories,
  );
  const categoryChangeDrivers = rankSpendingChangeDrivers(
    categoryComparisons,
  );
  const savingsRateComparison = compareSavingsRates(period, previousPeriod);
  const monthlyAnomalies =
    view === "month"
      ? detectMonthlySpendingAnomalies({
          monthKey,
          currentMonthSpending: period.spending,
          cashFlow,
          contextId,
        })
      : [];
  // Trends, the bucket mix and the full category comparison live on Analysis
  // now; the Dashboard links there with this period already applied.
  const analysisQuery = new URLSearchParams({
    from: currentRange.from,
    to: currentRange.to,
  });
  if (cashFlow) analysisQuery.set("mode", "cashflow");
  if (contextId) analysisQuery.set("contextId", String(contextId));
  const analysisHref = `/analysis?${analysisQuery}`;

  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y++) years.push(y);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-zinc-900">
            Dashboard
          </h1>
          {/* Only worth saying when something is actually being left out. */}
          {excluded.length > 0 ? (
            <p className="mt-1 max-w-2xl text-sm text-zinc-600">
              Totals omit:{" "}
              <span className="font-medium">{excluded.join(", ")}</span>.{" "}
              <OpenSettingsLink className="underline">
                Settings
              </OpenSettingsLink>
            </p>
          ) : null}
        </div>
        <div className="flex gap-1 rounded-md border border-zinc-200 bg-white p-1 text-sm">
          <Link
            href={`/dashboard?view=month&month=${monthKey}${modeQuery}`}
            className={
              view === "month"
                ? "rounded bg-zinc-900 px-3 py-1.5 text-white"
                : "rounded px-3 py-1.5 text-zinc-600 hover:bg-zinc-50"
            }
          >
            Month
          </Link>
          <Link
            href={`/dashboard?view=year&year=${year}${modeQuery}`}
            className={
              view === "year"
                ? "rounded bg-zinc-900 px-3 py-1.5 text-white"
                : "rounded px-3 py-1.5 text-zinc-600 hover:bg-zinc-50"
            }
          >
            Year
          </Link>
        </div>
      </div>

      <form className="flex flex-wrap items-end gap-2 rounded-md border border-zinc-200 bg-white p-3">
        <input type="hidden" name="view" value={view} />
        {view === "month" ? (
          <input type="hidden" name="month" value={monthKey} />
        ) : (
          <input type="hidden" name="year" value={year} />
        )}
        {cashFlow ? <input type="hidden" name="mode" value="cashflow" /> : null}
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Context</span>
          <select
            name="contextId"
            defaultValue={contextId ?? ""}
            className="min-w-48 rounded-md border border-zinc-300 px-2 py-1.5"
          >
            <option value="">All contexts</option>
            {contexts.map((context) => (
              <option key={context.id} value={context.id}>
                {context.name}{context.archived ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm text-white"
        >
          Apply
        </button>
        {contextId ? (
          <Link
            href={`/dashboard?view=${view}${
              view === "month" ? `&month=${monthKey}` : `&year=${year}`
            }${cashFlow ? "&mode=cashflow" : ""}`}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm"
          >
            Clear context
          </Link>
        ) : null}
      </form>

      {/* Both views step through periods the same way: previous, the period
          itself, next — with a picker for jumping further in Year view. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href={
              view === "month"
                ? `/dashboard?view=month&month=${prevMonth}${modeQuery}`
                : `/dashboard?view=year&year=${year - 1}${modeQuery}`
            }
            aria-disabled={view === "year" && year <= minYear ? true : undefined}
            className={`rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-white ${
              view === "year" && year <= minYear
                ? "pointer-events-none opacity-40"
                : ""
            }`}
          >
            Previous
          </Link>
          {view === "month" ? (
            <h2 className="min-w-[8rem] text-center text-lg font-semibold tabular-nums text-zinc-900">
              {monthKey}
            </h2>
          ) : (
            <form method="get" className="flex items-center gap-2">
              <input type="hidden" name="view" value="year" />
              {cashFlow ? (
                <input type="hidden" name="mode" value="cashflow" />
              ) : null}
              {contextId ? (
                <input type="hidden" name="contextId" value={contextId} />
              ) : null}
              <label>
                <span className="sr-only">Year</span>
                <select
                  name="year"
                  defaultValue={String(year)}
                  className="min-w-[8rem] rounded-md border border-zinc-300 px-2 py-1.5 text-center text-lg font-semibold tabular-nums text-zinc-900"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-white"
              >
                Apply
              </button>
            </form>
          )}
          <Link
            href={
              view === "month"
                ? `/dashboard?view=month&month=${nextMonth}${modeQuery}`
                : `/dashboard?view=year&year=${year + 1}${modeQuery}`
            }
            aria-disabled={view === "year" && year >= maxYear ? true : undefined}
            className={`rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-white ${
              view === "year" && year >= maxYear
                ? "pointer-events-none opacity-40"
                : ""
            }`}
          >
            Next
          </Link>
        </div>
        <Link
          href={drilldownHref(view === "month" ? monthRange : yearRange)}
          className="text-sm text-zinc-700 underline"
        >
          View transactions
        </Link>
      </div>

      {/* The mode sits with the totals it changes, so which basis is in force is
          readable without scrolling. */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm">
          <p className="text-zinc-500">
            <span className="font-medium text-zinc-900">
              {cashFlow ? "Cash-flow totals" : "Personal totals"}
            </span>{" "}
            ·{" "}
            {cashFlow
              ? "includes money paid for others and repayments received."
              : "linked reimbursement portions are removed."}
          </p>
          <Link
            href={`/dashboard?view=${view}${
              view === "month" ? `&month=${monthKey}` : `&year=${year}`
            }${cashFlow ? "" : "&mode=cashflow"}${contextQuery}`}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-zinc-700 hover:bg-white"
          >
            Show {cashFlow ? "personal" : "cash flow"}
          </Link>
        </div>
        <TotalsStrip
          income={periodComparisons.income}
          spending={periodComparisons.spending}
          net={periodComparisons.net}
          previousLabel={previousPeriodLabel}
          formatMoney={formatMoney}
          formatPercentage={formatPercentage}
          currentHrefs={currentTotalHrefs}
          previousHrefs={previousTotalHrefs}
        />
      </section>

      <NetWorthStrip
        latestDate={latestNetWorth?.date ?? null}
        assets={latestNetWorth?.totals.assets ?? 0}
        liabilities={latestNetWorth?.totals.liabilities ?? 0}
        netWorth={latestNetWorth?.totals.netWorth ?? 0}
        comparison={previousNetWorth ? netWorthComparison : null}
        formatMoney={formatMoney}
        formatPercentage={formatPercentage}
      />

      {/* Obligations and the review queue: the actionable items, kept together
          near the top rather than below the long analytical tables. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <section className="rounded-md border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Owed to me
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">
            {formatMoney(owedToMe)}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            {openReimbursements.length} open case
            {openReimbursements.length === 1 ? "" : "s"}
            {oldestOpen ? ` · oldest: ${oldestOpen.person}` : ""}
          </p>
          <Link
            href="/reimbursements"
            className="mt-2 inline-flex text-sm underline"
          >
            Manage reimbursements
          </Link>
        </section>

        <section className="rounded-md border border-rose-200 bg-white px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            I owe others
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">
            {formatMoney(owedByMe)}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            {openPersonalDebts.length} open personal debt
            {openPersonalDebts.length === 1 ? "" : "s"}
          </p>
          <Link
            href="/personal-debts"
            className="mt-2 inline-flex text-sm underline"
          >
            Manage debts I owe
          </Link>
        </section>

        <section
          className={`rounded-md border bg-white px-4 py-3 ${
            reviewNotes.overdue > 0 ? "border-red-200" : "border-zinc-200"
          }`}
        >
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Review notes
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">
            {reviewNotes.open}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            open note{reviewNotes.open === 1 ? "" : "s"}
            {reviewNotes.overdue > 0
              ? ` · ${reviewNotes.overdue} overdue`
              : " · nothing overdue"}
          </p>
          <Link
            href="/review-notes"
            className="mt-2 inline-flex text-sm underline"
          >
            Review notes
          </Link>
        </section>
      </div>

      {view === "month" ? (
        <FinancialHealthSummary
          monthLabel={currentPeriodLabel}
          previousLabel={previousPeriodLabel}
          spending={periodComparisons.spending}
          savingsRate={savingsRateComparison}
          drivers={categoryChangeDrivers}
          anomalies={monthlyAnomalies}
          reviewNotes={reviewNotes}
          currentCategoryHrefFor={(category) =>
            drilldownHref(currentRange, {
              category,
              entryType: "spending",
            })
          }
          previousCategoryHrefFor={(category) =>
            drilldownHref(previousRange, {
              category,
              entryType: "spending",
            })
          }
          formatMoney={formatMoney}
          formatRate={formatRate}
          formatPoints={formatPoints}
        />
      ) : null}

      <SavingsRateSection
        comparison={savingsRateComparison}
        currentLabel={currentPeriodLabel}
        previousLabel={previousPeriodLabel}
        formatRate={formatRate}
        formatPoints={formatPoints}
      />

      {/* A short teaser only: the full ranking, the trends, the bucket mix and
          the by-month table are Analysis's job. */}
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">
              Biggest movers
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-zinc-500">
              The categories behind the change in spending since{" "}
              {previousPeriodLabel}.
            </p>
          </div>
          <Link href={analysisHref} className="text-sm text-zinc-700 underline">
            Full analysis for this period
          </Link>
        </div>

        <CategoryChangeDriversSection
          drivers={categoryChangeDrivers}
          totalChange={periodComparisons.spending.change}
          currentLabel={currentPeriodLabel}
          previousLabel={previousPeriodLabel}
          limit={3}
          formatMoney={formatMoney}
          currentHrefFor={(category) =>
            drilldownHref(currentRange, { category, entryType: "spending" })
          }
          previousHrefFor={(category) =>
            drilldownHref(previousRange, { category, entryType: "spending" })
          }
        />
      </section>

      <section className="rounded-md border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-semibold text-zinc-900">
          Trends and breakdowns
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">
          Rolling income, spending, net and savings-rate charts, the bucket mix
          and its monthly trend, the full category comparison, and month-by-month
          totals all live on Analysis, with this period and these filters already
          applied.
        </p>
        <Link
          href={analysisHref}
          className="mt-3 inline-flex rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Open Analysis
        </Link>
      </section>
    </div>
  );
}
