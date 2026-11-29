import { createCurrencyFormatter } from "@/lib/currency";
import { getCurrencySettings } from "@/lib/currency-settings";
import { cadenceOptions } from "@/lib/recurring-detection";
import { listReviewedRecurringExpenses } from "@/lib/recurring-expenses";
import { SubscriptionReview } from "@/components/subscription-review";

export const dynamic = "force-dynamic";

function SummaryCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export default function SubscriptionsPage() {
  const formatMoney = createCurrencyFormatter(getCurrencySettings());
  const groups = listReviewedRecurringExpenses();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          Subscriptions
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Detected subscriptions and recurring expenses, normalized to monthly
          and annual cost. Confirm the ones that are real, say when detection got
          one wrong, and correct the details it read badly.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="Subscriptions"
          value={String(groups.subscriptions.length)}
          hint={
            groups.awaitingReview > 0
              ? `${groups.awaitingReview} awaiting your review`
              : "all reviewed"
          }
        />
        <SummaryCard
          label="Estimated monthly"
          value={formatMoney(groups.monthlySubscriptionCost)}
        />
        <SummaryCard
          label="Estimated annualized"
          value={formatMoney(groups.monthlySubscriptionCost * 12)}
        />
        <SummaryCard
          label="Other recurring"
          value={String(groups.otherRecurring.length)}
        />
      </div>

      <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        Detection requires at least three charges and looks for a repeated
        description identifier, timing pattern, and similar amount. Variable
        recurring costs need at least four observations. Your reviews are stored
        separately and never change your transactions; excluded reporting
        categories are ignored.
      </div>

      <SubscriptionReview groups={groups} cadences={cadenceOptions()} />
    </div>
  );
}
