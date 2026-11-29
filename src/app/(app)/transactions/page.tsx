import Link from "next/link";
import { TransactionTable } from "@/components/transaction-table";
import { BulkActionBar } from "@/components/bulk-action-bar";
import { TransactionSelectionProvider } from "@/components/transaction-selection";
import { SavedViews } from "@/components/saved-views";
import { dateShortcuts } from "@/lib/date-ranges";
import { drilldownReturnTarget } from "@/lib/drilldown";
import { listSavedViews } from "@/lib/saved-views";
import { countDueTemplates } from "@/lib/templates";
import {
  countTransactions,
  getSplitGroupSummaries,
  listDistinctValues,
  listTransactions,
  summarizeTransactions,
  TRANSACTIONS_PAGE_SIZE,
  type SortDirection,
  type TransactionFilters,
  type TransactionSort,
} from "@/lib/transactions";
import type { EntryType } from "@/lib/db/schema";
import { listTransactionReimbursements } from "@/lib/reimbursements";
import { listContextOptions, listTransactionContexts } from "@/lib/contexts";
import { listTransactionDebtPayments } from "@/lib/personal-debts";
import { createCurrencyFormatter } from "@/lib/currency";
import { getCurrencySettings } from "@/lib/currency-settings";

const SORT_COLUMNS: TransactionSort[] = [
  "date",
  "amount",
  "category",
  "description",
];

function one(params: Record<string, string | string[] | undefined>, key: string) {
  const v = params[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function parseFilters(
  params: Record<string, string | string[] | undefined>,
): TransactionFilters {
  const entryType = one(params, "entryType");
  const contextId = Number(one(params, "contextId"));
  const dashboardDrilldown = one(params, "dashboard") === "1";
  return {
    from: one(params, "from"),
    to: one(params, "to"),
    category: one(params, "category"),
    bucket: one(params, "bucket"),
    entryType:
      entryType === "income" || entryType === "spending"
        ? (entryType as EntryType)
        : undefined,
    contextId:
      Number.isInteger(contextId) && contextId > 0 ? contextId : undefined,
    excludeFromTotals: dashboardDrilldown,
    cashFlow: dashboardDrilldown && one(params, "mode") === "cashflow",
    // Analysis raw mode counts excluded categories on purpose, so its
    // drill-downs keep report amounts but skip the exclusion list.
    includeExcludedCategories:
      dashboardDrilldown && one(params, "exclusions") === "off",
    search: one(params, "q"),
  };
}

function parseSort(value: string | undefined): TransactionSort {
  return SORT_COLUMNS.includes(value as TransactionSort)
    ? (value as TransactionSort)
    : "date";
}

function parseDir(value: string | undefined): SortDirection {
  return value === "asc" ? "asc" : "desc";
}

// Text columns read most naturally A→Z on first click; date/amount read
// most-recent / highest first.
function defaultDirFor(column: TransactionSort): SortDirection {
  return column === "category" || column === "description" ? "asc" : "desc";
}

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const formatCurrency = createCurrencyFormatter(getCurrencySettings());
  const filters = parseFilters(params);
  const sort = parseSort(one(params, "sort"));
  const dir = parseDir(one(params, "dir"));
  const dashboardDrilldown = filters.excludeFromTotals === true;
  const requestedDashboardReturn = one(params, "return");
  const returnTarget = drilldownReturnTarget(requestedDashboardReturn);
  const dashboardReturnHref = returnTarget.href;

  const total = countTransactions(filters);
  const totalPages = Math.max(1, Math.ceil(total / TRANSACTIONS_PAGE_SIZE));
  const requestedPage = Number(one(params, "page")) || 1;
  const page = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);

  const rows = listTransactions({ ...filters, sort, dir, page });
  const categories = listDistinctValues("category");
  const buckets = listDistinctValues("bucket");
  const contexts = listContextOptions(true);
  const transactionContexts = listTransactionContexts(rows.map((row) => row.id));
  const debtPayments = listTransactionDebtPayments(rows.map((row) => row.id));
  const reimbursements = listTransactionReimbursements(rows.map((row) => row.id));
  const splitGroups = getSplitGroupSummaries(
    rows
      .map((row) => row.splitGroupId)
      .filter((id): id is string => Boolean(id)),
  );
  const reportTotals = dashboardDrilldown
    ? summarizeTransactions(filters)
    : null;

  // Carry the active filters + sort into every generated link so sorting and
  // paging never silently drop the current view. Defaults are omitted to keep
  // URLs clean.
  const activeFilterParams: Record<string, string> = {};
  if (filters.search) activeFilterParams.q = filters.search;
  if (filters.from) activeFilterParams.from = filters.from;
  if (filters.to) activeFilterParams.to = filters.to;
  if (filters.category) activeFilterParams.category = filters.category;
  if (filters.bucket) activeFilterParams.bucket = filters.bucket;
  if (filters.entryType) activeFilterParams.entryType = filters.entryType;
  if (filters.contextId) activeFilterParams.contextId = String(filters.contextId);
  if (dashboardDrilldown) activeFilterParams.dashboard = "1";
  if (dashboardDrilldown && requestedDashboardReturn) {
    activeFilterParams.return = dashboardReturnHref;
  }
  if (dashboardDrilldown && filters.cashFlow) {
    activeFilterParams.mode = "cashflow";
  }
  if (dashboardDrilldown && filters.includeExcludedCategories) {
    activeFilterParams.exclusions = "off";
  }

  // Drives the collapsed filter summary on mobile. Counts what the user chose,
  // not the drill-down plumbing.
  const activeFilterCount = [
    filters.search,
    filters.from,
    filters.to,
    filters.category,
    filters.bucket,
    filters.entryType,
    filters.contextId,
  ].filter(Boolean).length;

  // Export covers the whole filtered set, not just the visible page.
  const exportQuery = new URLSearchParams();
  if (filters.search) exportQuery.set("q", filters.search);
  if (filters.from) exportQuery.set("from", filters.from);
  if (filters.to) exportQuery.set("to", filters.to);
  if (filters.category) exportQuery.set("category", filters.category);
  if (filters.bucket) exportQuery.set("bucket", filters.bucket);
  if (filters.entryType) exportQuery.set("entryType", filters.entryType);
  if (filters.contextId) {
    exportQuery.set("contextId", String(filters.contextId));
  }
  const exportHref = `/api/export${
    exportQuery.toString() ? `?${exportQuery}` : ""
  }`;

  function buildHref(overrides: Record<string, string | number | undefined>) {
    const sp = new URLSearchParams(activeFilterParams);
    sp.set("sort", sort);
    sp.set("dir", dir);
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined || value === "") sp.delete(key);
      else sp.set(key, String(value));
    }
    if (sp.get("sort") === "date") sp.delete("sort");
    if (sp.get("dir") === "desc") sp.delete("dir");
    if (sp.get("page") === "1") sp.delete("page");
    const query = sp.toString();
    return query ? `/transactions?${query}` : "/transactions";
  }

  // Clicking a column toggles its direction when active, else uses the column's
  // natural default. Changing the sort returns to page 1.
  function hrefForSort(column: TransactionSort) {
    const nextDir: SortDirection =
      sort === column
        ? dir === "asc"
          ? "desc"
          : "asc"
        : defaultDirFor(column);
    return buildHref({ sort: column, dir: nextDir, page: undefined });
  }

  const rangeStart = total === 0 ? 0 : (page - 1) * TRANSACTIONS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * TRANSACTIONS_PAGE_SIZE, total);

  // The canonical query for the current view (no page), used to save/compare
  // views and to detect the active date shortcut.
  const currentHref = buildHref({});
  const currentQuery = currentHref.includes("?")
    ? currentHref.slice(currentHref.indexOf("?") + 1)
    : "";
  const shortcuts = dateShortcuts();
  const savedViews = listSavedViews();
  const dueTemplateCount = countDueTemplates();

  // Rendered twice: inside a disclosure on mobile and inline on desktop.
  const filterForm = (
    <form className="space-y-3 p-4">
      {/* Preserve the active sort when the filter form is submitted. */}
      <input type="hidden" name="sort" value={sort} />
        <input type="hidden" name="dir" value={dir} />
        {dashboardDrilldown ? (
          <input type="hidden" name="dashboard" value="1" />
        ) : null}
        {dashboardDrilldown && filters.cashFlow ? (
          <input type="hidden" name="mode" value="cashflow" />
        ) : null}
        {dashboardDrilldown && filters.includeExcludedCategories ? (
          <input type="hidden" name="exclusions" value="off" />
        ) : null}
        {dashboardDrilldown && requestedDashboardReturn ? (
          <input type="hidden" name="return" value={dashboardReturnHref} />
        ) : null}
        <label className="block text-sm">
          <span className="mb-1 block text-zinc-600">Search</span>
          <input
            type="search"
            name="q"
            defaultValue={filters.search ?? ""}
            placeholder="Search descriptions, categories, buckets, contexts, amounts, or dates…"
            className="w-full rounded-md border border-zinc-300 px-3 py-2"
          />
        </label>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-7">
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
            list="filter-categories"
            defaultValue={filters.category ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          />
          <datalist id="filter-categories">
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
            list="filter-buckets"
            defaultValue={filters.bucket ?? ""}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          />
          <datalist id="filter-buckets">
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
            href="/transactions"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50 lg:py-1.5"
          >
            Clear
          </Link>
        </div>
        </div>
    </form>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-zinc-900">
            Transactions
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {total === 0
              ? "0 rows"
              : `Showing ${rangeStart}–${rangeEnd} of ${total} row${
                  total === 1 ? "" : "s"
                }`}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/templates"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
          >
            Templates
          </Link>
          <Link
            href="/recycle-bin"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
          >
            Recycle bin
          </Link>
          <Link
            href="/analysis"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
          >
            Analysis
          </Link>
          <a
            href={exportHref}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
          >
            Export CSV
          </a>
          <Link
            href="/transactions/new"
            className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Add transaction
          </Link>
        </div>
      </div>

      {reportTotals ? (
        <section className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium text-blue-950">
                {returnTarget.label} drill-down
              </p>
              <p className="mt-1 text-sm text-blue-900">
                {filters.cashFlow
                  ? "Cash-flow amounts are shown"
                  : "Personal report amounts are shown after subtracting reimbursements, and zero-contribution rows are omitted"}
                {filters.includeExcludedCategories
                  ? "; excluded categories are included, matching raw totals."
                  : "; categories excluded from reporting are omitted."}
              </p>
            </div>
            <Link
              href={dashboardReturnHref}
              className="rounded-md border border-blue-300 bg-white/70 px-3 py-1.5 text-sm text-blue-900 hover:bg-white"
            >
              Back to {returnTarget.label}
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums text-blue-950">
            <span>Income: {formatCurrency(reportTotals.income)}</span>
            <span>Spending: {formatCurrency(reportTotals.spending)}</span>
            <span>Net: {formatCurrency(reportTotals.net)}</span>
          </div>
        </section>
      ) : null}

      {dueTemplateCount > 0 ? (
        <Link
          href="/templates"
          className="flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span>
            {dueTemplateCount} recurring template
            {dueTemplateCount === 1 ? "" : "s"} ready to post.
          </span>
          <span className="font-medium underline">Review &amp; confirm</span>
        </Link>
      ) : null}

      <div className="space-y-3 rounded-md border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Dates
          </span>
          {shortcuts.map((shortcut) => {
            const active =
              filters.from === shortcut.range.from &&
              filters.to === shortcut.range.to;
            return (
              <Link
                key={shortcut.key}
                href={buildHref({
                  from: shortcut.range.from,
                  to: shortcut.range.to,
                  page: undefined,
                })}
                className={
                  active
                    ? "rounded-full bg-zinc-900 px-3 py-1 text-sm text-white"
                    : "rounded-full border border-zinc-300 px-3 py-1 text-sm text-zinc-700 hover:bg-zinc-50"
                }
              >
                {shortcut.label}
              </Link>
            );
          })}
        </div>
        <SavedViews views={savedViews} currentQuery={currentQuery} />
      </div>

      {/* Below md the filters fold away: with six fields plus search they
          otherwise push the first transaction most of a screen down. Open by
          default when something is filtering, so an active filter is never
          hidden. */}
      <details
        open={activeFilterCount > 0}
        className="rounded-md border border-zinc-200 bg-white md:hidden"
      >
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-900">
          Filters
          {activeFilterCount > 0 ? (
            <span className="ml-1 text-zinc-500">
              ({activeFilterCount} active)
            </span>
          ) : null}
        </summary>
        <div className="border-t border-zinc-200">{filterForm}</div>
      </details>
      <div className="hidden md:block">{filterForm}</div>


      {/* Column headers handle sorting on desktop; this compact control gives
          the mobile card list the same options. It re-submits the active
          filters via hidden fields so sorting never clears them. */}
      <form className="flex items-end gap-2 md:hidden">
        {Object.entries(activeFilterParams).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label className="flex-1 text-sm">
          <span className="mb-1 block text-zinc-600">Sort by</span>
          <select
            name="sort"
            defaultValue={sort}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          >
            <option value="date">Date</option>
            <option value="amount">Amount</option>
            <option value="category">Category</option>
            <option value="description">Description</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Order</span>
          <select
            name="dir"
            defaultValue={dir}
            className="w-full rounded-md border border-zinc-300 px-2 py-1.5"
          >
            <option value="desc">Desc</option>
            <option value="asc">Asc</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white hover:bg-zinc-800"
        >
          Sort
        </button>
      </form>

      {/* Keyed on the current view so navigating (filter/sort/page) starts
          with a clean selection. */}
      <TransactionSelectionProvider
        key={`${sort}|${dir}|${page}|${JSON.stringify(activeFilterParams)}`}
        pageIds={rows.map((row) => row.id)}
      >
        <div className="space-y-4">
          <BulkActionBar
            categoryOptions={categories}
            bucketOptions={buckets}
            contexts={contexts}
          />
          <TransactionTable
            rows={rows}
            reimbursements={reimbursements}
            sort={sort}
            dir={dir}
            hrefForSort={hrefForSort}
            categoryOptions={categories}
            bucketOptions={buckets}
            splitGroups={splitGroups}
            contexts={transactionContexts}
            debtPayments={debtPayments}
            formatCurrency={formatCurrency}
            reportAmounts={dashboardDrilldown}
            cashFlow={filters.cashFlow === true}
          />
        </div>
      </TransactionSelectionProvider>

      {totalPages > 1 ? (
        <nav
          aria-label="Pagination"
          className="flex items-center justify-between gap-3"
        >
          {page > 1 ? (
            <Link
              href={buildHref({ page: page - 1 })}
              rel="prev"
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
            >
              ← Previous
            </Link>
          ) : (
            <span className="rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-300">
              ← Previous
            </span>
          )}
          <span className="text-sm text-zinc-600">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              href={buildHref({ page: page + 1 })}
              rel="next"
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-white"
            >
              Next →
            </Link>
          ) : (
            <span className="rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-300">
              Next →
            </span>
          )}
        </nav>
      ) : null}
    </div>
  );
}
