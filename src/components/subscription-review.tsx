"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCurrencyFormatter } from "@/components/currency-provider";
import { ManualSubscriptionWizard } from "@/components/manual-subscription-wizard";
import type { RecurringCadence } from "@/lib/recurring-detection";
import type {
  ReviewedRecurringExpense,
  SubscriptionGroups,
} from "@/lib/subscription-decisions";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

type CadenceOption = { key: RecurringCadence; label: string };

export function SubscriptionReview({
  groups,
  cadences,
}: {
  groups: SubscriptionGroups;
  cadences: CadenceOption[];
}) {
  const router = useRouter();
  const formatMoney = useCurrencyFormatter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  // null = closed, "new" = adding, otherwise the manual entry being edited.
  const [manualTarget, setManualTarget] = useState<
    "new" | ReviewedRecurringExpense | null
  >(null);

  async function removeManual(item: ReviewedRecurringExpense) {
    if (
      !window.confirm(
        `Delete "${item.displayName}"? Your transactions are not affected.`,
      )
    ) {
      return;
    }
    const body = new FormData();
    body.set("intent", "delete");
    body.set("id", String(item.manualId));
    setPending(`delete-${item.identifier}`);
    setError(null);
    try {
      const response = await fetch("/api/subscriptions/manual", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Could not delete the subscription.");
      }
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not delete the subscription.",
      );
    } finally {
      setPending(null);
    }
  }

  async function submit(body: FormData, key: string) {
    setPending(key);
    setError(null);
    try {
      const response = await fetch("/api/subscriptions/decisions", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Could not save the decision.");
      }
      setEditing(null);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save the decision.",
      );
    } finally {
      setPending(null);
    }
  }

  /** Verdict-only actions keep any corrections already stored on the pattern. */
  function decide(
    item: ReviewedRecurringExpense,
    intent: "confirm" | "dismiss" | "reset",
  ) {
    const body = new FormData();
    body.set("identifier", item.identifier);
    body.set("intent", intent);
    if (intent !== "reset") {
      if (item.revised.displayName) body.set("displayName", item.displayName);
      if (item.revised.cadence) body.set("cadence", item.cadence);
      if (item.revised.typicalAmount) {
        body.set("typicalAmount", item.typicalAmount.toFixed(2));
      }
      body.set("notes", item.notes);
    }
    void submit(body, `${intent}-${item.identifier}`);
  }

  const cardProps = {
    formatMoney,
    pending,
    editing,
    cadences,
    onDecide: decide,
    onEdit: (identifier: string | null) => {
      setError(null);
      setEditing(identifier);
    },
    onSubmit: submit,
    onEditManual: (item: ReviewedRecurringExpense) => {
      setError(null);
      setManualTarget(item);
    },
    onDeleteManual: (item: ReviewedRecurringExpense) => void removeManual(item),
  };

  return (
    <div className="space-y-8">
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white px-4 py-3">
        <p className="text-sm text-zinc-600">
          Detection missed one? Add it by hand and pick out its charges from your
          transactions.
        </p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setManualTarget("new");
          }}
          className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Add a subscription
        </button>
      </div>

      <Section
        title="Subscriptions"
        description="Active patterns counted in the totals above. Confirm the ones you keep, so a detection change cannot quietly drop them."
        items={groups.subscriptions}
        emptyMessage="No active subscriptions detected or confirmed yet."
        {...cardProps}
      />

      <Section
        title="Other recurring expenses"
        description="Active repeating costs that are not subscriptions — variable bills, insurance, or anything you have said is not a subscription. Not counted in the totals."
        items={groups.otherRecurring}
        emptyMessage="No other active recurring expenses detected yet."
        {...cardProps}
      />

      {groups.past.length > 0 ? (
        <details className="rounded-md border border-zinc-200 bg-white p-4">
          <summary className="cursor-pointer font-semibold text-zinc-900">
            Past recurring patterns ({groups.past.length})
          </summary>
          <p className="mt-2 text-sm text-zinc-500">
            These have gone longer than expected without another charge and are
            excluded from active totals. Reviewing one still records your verdict
            for if it comes back.
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {groups.past.map((item) => (
              <CandidateCard key={item.identifier} item={item} {...cardProps} />
            ))}
          </div>
        </details>
      ) : null}

      {manualTarget ? (
        <ManualSubscriptionWizard
          key={manualTarget === "new" ? "new" : manualTarget.identifier}
          existing={manualTarget === "new" ? undefined : manualTarget}
          cadences={cadences}
          onClose={() => setManualTarget(null)}
          onSaved={() => {
            setManualTarget(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

type CardProps = {
  formatMoney: (amount: string | number) => string;
  pending: string | null;
  editing: string | null;
  cadences: CadenceOption[];
  onDecide: (
    item: ReviewedRecurringExpense,
    intent: "confirm" | "dismiss" | "reset",
  ) => void;
  onEdit: (identifier: string | null) => void;
  onSubmit: (body: FormData, key: string) => Promise<void>;
  onEditManual: (item: ReviewedRecurringExpense) => void;
  onDeleteManual: (item: ReviewedRecurringExpense) => void;
};

function Section({
  title,
  description,
  items,
  emptyMessage,
  ...cardProps
}: {
  title: string;
  description: string;
  items: ReviewedRecurringExpense[];
  emptyMessage: string;
} & CardProps) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">{title}</h2>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">{description}</p>
      </div>
      {items.length === 0 ? (
        <div className="rounded-md border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500">
          {emptyMessage}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <CandidateCard key={item.identifier} item={item} {...cardProps} />
          ))}
        </div>
      )}
    </section>
  );
}

function CandidateCard({
  item,
  formatMoney,
  pending,
  editing,
  cadences,
  onDecide,
  onEdit,
  onSubmit,
  onEditManual,
  onDeleteManual,
}: { item: ReviewedRecurringExpense } & CardProps) {
  const busy = pending !== null;
  const isManual = item.source === "manual";
  const isEditing = editing === item.identifier;
  const anyRevision =
    !isManual &&
    (item.revised.displayName ||
      item.revised.cadence ||
      item.revised.typicalAmount);

  return (
    <article
      className={`rounded-md border bg-white p-4 ${
        item.status === "confirmed" ? "border-emerald-300" : "border-zinc-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-zinc-900">
            {item.displayName}
          </h3>
          <p className="mt-0.5 text-sm text-zinc-500">
            {item.category} · {item.bucket}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-1 text-xs">
          <VerdictBadge status={item.status} manual={isManual} />
          <span className="rounded bg-zinc-100 px-2 py-1 text-zinc-700">
            {item.cadenceLabel}
          </span>
          <span
            className={`rounded px-2 py-1 ${
              item.amountStability === "fixed"
                ? "bg-blue-50 text-blue-700"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {item.amountStability === "fixed"
              ? item.priceLevels > 1
                ? "Fixed, price revised"
                : "Fixed amount"
              : "Variable amount"}
          </span>
          {/* Detection confidence is meaningless once a person has ruled. */}
          {item.status === "undecided" ? (
            <span className="rounded bg-zinc-100 px-2 py-1 text-zinc-600">
              {item.confidence === "high"
                ? "High confidence"
                : "Medium confidence"}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric label="Monthly cost" value={formatMoney(item.monthlyCost)} />
        <Metric label="Annualized cost" value={formatMoney(item.annualCost)} />
        <Metric
          label={item.priceLevels > 1 ? "Current charge" : "Typical charge"}
          value={formatMoney(item.typicalAmount)}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="mt-3 text-xs text-zinc-500">
        <p>
          {isManual
            ? `${item.occurrences} linked charge${item.occurrences === 1 ? "" : "s"}`
            : `${item.occurrences} observed charges`}
          {item.firstDate ? ` · ${item.firstDate} through ${item.lastDate}` : ""}
          {isManual && item.endDate ? ` · ended ${item.endDate}` : ""}
        </p>
        {item.priceLevels > 1 ? (
          <p className="mt-1">
            Price changed {item.priceLevels - 1}{" "}
            {item.priceLevels === 2 ? "time" : "times"} over this history; the
            costs above use the charge in force now.
          </p>
        ) : null}
        {anyRevision ? (
          <p className="mt-1 text-zinc-600">
            Corrected by you:{" "}
            {[
              item.revised.displayName ? "name" : null,
              item.revised.cadence ? "cadence" : null,
              item.revised.typicalAmount ? "charge" : null,
            ]
              .filter(Boolean)
              .join(", ")}
            . Observed charges and dates still come from your transactions.
          </p>
        ) : null}
        {item.supersededDetection ? (
          <p className="mt-1 text-zinc-600">
            Detection also matched this pattern across{" "}
            {item.supersededDetection.occurrences} charges and has been set aside
            so it is not counted twice.
            {item.supersededDetection.unlinkedCharges > 0
              ? ` ${item.supersededDetection.unlinkedCharges} of them ${
                  item.supersededDetection.unlinkedCharges === 1 ? "is" : "are"
                } not linked here — edit to include ${
                  item.supersededDetection.unlinkedCharges === 1 ? "it" : "them"
                }.`
              : ""}
          </p>
        ) : null}
        {item.notes ? (
          <p className="mt-1 whitespace-pre-wrap text-zinc-600">{item.notes}</p>
        ) : null}
        {isManual ? null : (
          <p className="mt-1 truncate" title={item.sampleDescription}>
            Latest description: {item.sampleDescription}
          </p>
        )}
      </div>

      {/* A manual entry is only as good as the charges behind it, so it shows
          them rather than a search link that may not match. */}
      {isManual && item.linkedCharges && item.linkedCharges.length > 0 ? (
        <details className="mt-3 rounded border border-zinc-200 bg-zinc-50">
          <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-700">
            Linked charges ({item.linkedCharges.length})
          </summary>
          <ul className="divide-y divide-zinc-200 border-t border-zinc-200">
            {[...item.linkedCharges]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((charge) => (
                <li key={charge.id} className="px-3 py-1.5 text-xs">
                  <Link
                    href={`/transactions/${charge.id}/edit`}
                    className="flex items-center justify-between gap-2 text-zinc-600 hover:text-zinc-900"
                  >
                    <span className="min-w-0 truncate">
                      {charge.date} · {charge.description || charge.category}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatMoney(charge.amount)}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </details>
      ) : null}

      {isManual ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onEditManual(item)}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            Edit
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDeleteManual(item)}
            className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-50"
          >
            {pending === `delete-${item.identifier}` ? "Deleting…" : "Delete"}
          </button>
          <span className="ml-auto text-xs text-zinc-400">
            Deleting leaves your transactions untouched.
          </span>
        </div>
      ) : isEditing ? (
        <ReviseForm
          item={item}
          cadences={cadences}
          busy={busy}
          onCancel={() => onEdit(null)}
          onSubmit={onSubmit}
        />
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {item.status !== "confirmed" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide(item, "confirm")}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {pending === `confirm-${item.identifier}`
                ? "Saving…"
                : "It's a subscription"}
            </button>
          ) : null}
          {item.status !== "dismissed" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide(item, "dismiss")}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              {pending === `dismiss-${item.identifier}`
                ? "Saving…"
                : "Not a subscription"}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(item.identifier)}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            Revise
          </button>
          {item.status !== "undecided" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide(item, "reset")}
              className="text-xs text-zinc-500 underline hover:text-zinc-900 disabled:opacity-50"
            >
              {pending === `reset-${item.identifier}`
                ? "Clearing…"
                : "Clear review"}
            </button>
          ) : null}
          <Link
            href={`/transactions?q=${encodeURIComponent(item.searchTerm)}`}
            className="ml-auto text-xs font-medium text-zinc-700 underline"
          >
            View matching transactions
          </Link>
        </div>
      )}
    </article>
  );
}

function ReviseForm({
  item,
  cadences,
  busy,
  onCancel,
  onSubmit,
}: {
  item: ReviewedRecurringExpense;
  cadences: CadenceOption[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (body: FormData, key: string) => Promise<void>;
}) {
  // Saving a correction records a verdict too — reviewing a pattern closely
  // enough to fix it means having an opinion on what it is.
  const [status, setStatus] = useState<"confirm" | "dismiss">(
    item.status === "dismissed"
      ? "dismiss"
      : item.status === "confirmed"
        ? "confirm"
        : item.likelySubscription
          ? "confirm"
          : "dismiss",
  );

  return (
    <form
      className="mt-4 space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const body = new FormData(event.currentTarget);
        body.set("identifier", item.identifier);
        body.set("intent", status);
        void onSubmit(body, `revise-${item.identifier}`);
      }}
    >
      <fieldset>
        <legend className="mb-1 text-xs font-medium text-zinc-700">
          Is this a subscription?
        </legend>
        <div className="flex gap-2">
          {(
            [
              { value: "confirm", label: "Yes" },
              { value: "dismiss", label: "No" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setStatus(option.value)}
              className={
                status === option.value
                  ? "rounded-md border-2 border-zinc-900 bg-zinc-900 px-3 py-1.5 text-xs text-white"
                  : "rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-700"
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block text-xs">
        <span className="mb-1 block text-zinc-600">Name</span>
        <input
          name="displayName"
          defaultValue={item.revised.displayName ? item.displayName : ""}
          placeholder={item.displayName}
          maxLength={120}
          className={inputClass}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-600">Cadence</span>
          <select
            name="cadence"
            defaultValue={item.revised.cadence ? item.cadence : ""}
            className={inputClass}
          >
            <option value="">Detected ({item.cadenceLabel})</option>
            {cadences.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-600">Charge</span>
          <input
            name="typicalAmount"
            inputMode="decimal"
            defaultValue={
              item.revised.typicalAmount ? item.typicalAmount.toFixed(2) : ""
            }
            placeholder={item.typicalAmount.toFixed(2)}
            className={inputClass}
          />
        </label>
      </div>

      <label className="block text-xs">
        <span className="mb-1 block text-zinc-600">Notes</span>
        <textarea
          name="notes"
          rows={2}
          defaultValue={item.notes}
          maxLength={1000}
          className={inputClass}
        />
      </label>

      <p className="text-xs text-zinc-500">
        Leave a field blank to keep what detection worked out. Corrections change
        the displayed name and cost only — they never edit your transactions.
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save review"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 hover:bg-white disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function VerdictBadge({
  status,
  manual,
}: {
  status: ReviewedRecurringExpense["status"];
  manual: boolean;
}) {
  if (manual) {
    return (
      <span className="rounded bg-sky-50 px-2 py-1 font-medium text-sky-900">
        Added by you
      </span>
    );
  }
  if (status === "confirmed") {
    return (
      <span className="rounded bg-emerald-50 px-2 py-1 font-medium text-emerald-900">
        Confirmed
      </span>
    );
  }
  if (status === "dismissed") {
    return (
      <span className="rounded bg-zinc-100 px-2 py-1 font-medium text-zinc-700">
        Not a subscription
      </span>
    );
  }
  return (
    <span className="rounded bg-amber-50 px-2 py-1 font-medium text-amber-900">
      Detected
    </span>
  );
}

function Metric({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`rounded bg-zinc-50 px-3 py-2 ${className}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums text-zinc-900">{value}</p>
    </div>
  );
}
