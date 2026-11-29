/**
 * Links from a reported figure to the transactions behind it.
 *
 * `dashboard=1` puts the transactions list in report mode: it applies the
 * report exclusions, drops rows that contribute nothing in personal mode, and
 * shows reimbursement-adjusted amounts, so the rows listed add up to the figure
 * that was clicked. The parameter keeps its original name because saved views
 * and existing links contain it; both Dashboard and Analysis use it.
 *
 * `exclusions=off` covers Analysis's raw mode, where excluded categories are
 * deliberately part of the totals — report amounts still apply, the exclusion
 * list simply isn't used.
 */
export function reportDrilldownHref({
  range,
  cashFlow = false,
  contextId,
  entryType,
  category,
  bucket,
  includeExcludedCategories = false,
  returnHref,
}: {
  range: { from?: string; to?: string };
  cashFlow?: boolean;
  contextId?: number;
  entryType?: "income" | "spending";
  category?: string;
  bucket?: string;
  includeExcludedCategories?: boolean;
  returnHref: string;
}) {
  const query = new URLSearchParams({ dashboard: "1" });
  if (range.from) query.set("from", range.from);
  if (range.to) query.set("to", range.to);
  if (cashFlow) query.set("mode", "cashflow");
  if (includeExcludedCategories) query.set("exclusions", "off");
  if (contextId) query.set("contextId", String(contextId));
  if (entryType) query.set("entryType", entryType);
  if (category) query.set("category", category);
  if (bucket) query.set("bucket", bucket);
  query.set("return", returnHref);
  return `/transactions?${query}`;
}

/** Where a drill-down's "back" link may point, and what to call it. */
export function drilldownReturnTarget(requested: string | undefined): {
  href: string;
  label: string;
} {
  if (requested?.startsWith("/analysis")) {
    return { href: requested, label: "Analysis" };
  }
  if (requested?.startsWith("/dashboard")) {
    return { href: requested, label: "Dashboard" };
  }
  return { href: "/dashboard", label: "Dashboard" };
}
