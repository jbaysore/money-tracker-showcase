"use client";

import { useEffect, useRef, useState } from "react";
import { useCurrencyFormatter } from "@/components/currency-provider";
import { useDialogBehavior } from "@/components/use-dialog-behavior";
import {
  WizardDialog,
  WizardPresetButton,
  WizardReviewRow,
  type WizardStep,
} from "@/components/wizard-dialog";
import { monthlyCostFor, type RecurringCadence } from "@/lib/recurring-detection";
import {
  CADENCE_TO_FREQUENCY,
  type LinkedCharge,
  type ReviewedRecurringExpense,
} from "@/lib/subscription-decisions";
import {
  FREQUENCY_LABELS,
  occurrenceFromAnchor,
} from "@/lib/template-schedule";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

type Values = {
  name: string;
  active: "current" | "past";
  startDate: string;
  endDate: string;
  cadence: string;
  charges: LinkedCharge[];
  typicalAmount: string;
  notes: string;
};

type StepId = keyof Values | "review";

const STEPS: (WizardStep & { id: StepId })[] = [
  { id: "name", title: "What subscription" },
  { id: "active", title: "Current or past" },
  { id: "startDate", title: "Dates" },
  { id: "cadence", title: "How often" },
  { id: "charges", title: "Its charges" },
  { id: "review", title: "Confirm" },
];

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function initialValues(existing?: ReviewedRecurringExpense): Values {
  if (!existing) {
    return {
      name: "",
      active: "current",
      startDate: "",
      endDate: "",
      cadence: "monthly",
      charges: [],
      typicalAmount: "",
      notes: "",
    };
  }
  return {
    name: existing.displayName,
    active: existing.active ? "current" : "past",
    startDate: existing.startDate ?? "",
    endDate: existing.endDate ?? "",
    cadence: existing.cadence,
    charges: existing.linkedCharges ?? [],
    typicalAmount: existing.revised.typicalAmount
      ? existing.typicalAmount.toFixed(2)
      : "",
    notes: existing.notes,
  };
}

function validate(values: Values) {
  const errors: Partial<Record<StepId, string>> = {};
  if (!values.name.trim()) errors.name = "Name this subscription.";
  else if (values.name.trim().length > 120) {
    errors.name = "Name must be 120 characters or fewer.";
  }
  if (values.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(values.startDate)) {
    errors.startDate = "Start date must be a valid date.";
  }
  if (
    values.active === "past" &&
    values.endDate &&
    values.startDate &&
    values.endDate < values.startDate
  ) {
    errors.startDate = "End date cannot be before the start date.";
  }
  if (values.charges.length === 0) {
    errors.charges = "Select at least one charge from your transactions.";
  }
  if (
    values.typicalAmount.trim() &&
    (!/^\d+(\.\d{1,2})?$/.test(values.typicalAmount.trim()) ||
      Number(values.typicalAmount) <= 0)
  ) {
    errors.charges = "Charge must be a positive amount.";
  }
  if (values.notes.length > 1000) {
    errors.notes = "Notes must be 1000 characters or fewer.";
  }
  return errors;
}

export function ManualSubscriptionWizard({
  existing,
  cadences,
  onClose,
  onSaved,
}: {
  existing?: ReviewedRecurringExpense;
  cadences: { key: RecurringCadence; label: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const formatMoney = useCurrencyFormatter();
  const [values, setValues] = useState<Values>(() => initialValues(existing));
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // Shown after a new active subscription is saved: nothing posts its future
  // charges yet, and a template is the app's answer to that.
  const [offerTemplate, setOfferTemplate] = useState(false);

  const errors = validate(values);
  const derivedAmount = values.typicalAmount.trim()
    ? Number(values.typicalAmount)
    : median(values.charges.map((charge) => charge.amount));
  const monthlyCost = monthlyCostFor(
    derivedAmount,
    values.cadence as RecurringCadence,
  );

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setServerError(null);
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save() {
    setSubmitting(true);
    setServerError(null);
    const body = new FormData();
    if (existing?.manualId != null) {
      body.set("intent", "update");
      body.set("id", String(existing.manualId));
    }
    body.set("name", values.name.trim());
    body.set("cadence", values.cadence);
    body.set("startDate", values.startDate);
    body.set("endDate", values.active === "past" ? values.endDate : "");
    body.set("active", values.active === "past" ? "past" : "current");
    body.set("typicalAmount", values.typicalAmount.trim());
    body.set("notes", values.notes);
    for (const charge of values.charges) {
      body.append("transactionId", String(charge.id));
    }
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
        throw new Error(data.error ?? "Could not save the subscription.");
      }
      // Only worth offering for a new, still-running subscription: an ended one
      // has no future charges, and re-offering on every edit would be noise.
      if (!existing && values.active === "current") {
        setSubmitting(false);
        setOfferTemplate(true);
        return;
      }
      onSaved();
    } catch (cause) {
      setServerError(
        cause instanceof Error ? cause.message : "Could not save the subscription.",
      );
      setSubmitting(false);
    }
  }

  if (offerTemplate) {
    return (
      <TemplateOffer
        values={values}
        amount={derivedAmount}
        formatMoney={formatMoney}
        onDone={onSaved}
      />
    );
  }

  return (
    <WizardDialog
      title={existing ? "Edit subscription" : "Add a subscription"}
      steps={STEPS}
      initialStep={existing ? STEPS.length - 1 : 0}
      stepError={(id) => errors[id as StepId]}
      serverError={serverError}
      submitting={submitting}
      submitLabel={existing ? "Save changes" : "Add subscription"}
      canSaveEarly={!errors.name && !errors.charges}
      onSave={() => void save()}
      onClose={onClose}
    >
      {(stepId, goTo) => (
        <>
          {stepId === "name" ? (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">Name</span>
                <input
                  data-autofocus=""
                  value={values.name}
                  onChange={(event) => update("name", event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Gym membership"
                  className={inputClass}
                />
              </label>
              <p className="text-xs text-zinc-500">
                For a subscription detection missed — too few charges, an
                inconsistent description, or a pattern it did not recognise.
              </p>
            </div>
          ) : null}

          {stepId === "active" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <WizardPresetButton
                  label="Still active"
                  selected={values.active === "current"}
                  autofocus
                  onClick={() => update("active", "current")}
                />
                <WizardPresetButton
                  label="Ended"
                  selected={values.active === "past"}
                  onClick={() => update("active", "past")}
                />
              </div>
              <p className="text-xs text-zinc-500">
                An active subscription counts toward the monthly and annual
                totals. An ended one is kept as history and excluded from them.
              </p>
            </div>
          ) : null}

          {stepId === "startDate" ? (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">
                  Started on (optional)
                </span>
                <input
                  data-autofocus=""
                  type="date"
                  value={values.startDate}
                  onChange={(event) => update("startDate", event.target.value)}
                  className={inputClass}
                />
              </label>
              {values.active === "past" ? (
                <label className="block text-sm">
                  <span className="mb-1 block text-zinc-600">
                    Ended on (optional)
                  </span>
                  <input
                    type="date"
                    value={values.endDate}
                    onChange={(event) => update("endDate", event.target.value)}
                    className={inputClass}
                  />
                </label>
              ) : null}
              <p className="text-xs text-zinc-500">
                The start date narrows the charge list on the next step to
                transactions from then onward. Only charges already in your
                history can be linked — future ones do not exist yet.
              </p>
            </div>
          ) : null}

          {stepId === "cadence" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">Billed</span>
              <select
                data-autofocus=""
                value={values.cadence}
                onChange={(event) => update("cadence", event.target.value)}
                className={inputClass}
              >
                {cadences.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {stepId === "charges" ? (
            <ChargePicker
              from={values.startDate}
              selected={values.charges}
              onChange={(charges) => update("charges", charges)}
              typicalAmount={values.typicalAmount}
              onTypicalAmountChange={(amount) => update("typicalAmount", amount)}
              derivedAmount={derivedAmount}
              formatMoney={formatMoney}
            />
          ) : null}

          {stepId === "review" ? (
            <dl className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
              <WizardReviewRow label="Name" onEdit={() => goTo(0)}>
                {values.name.trim() || "—"}
              </WizardReviewRow>
              <WizardReviewRow label="Status" onEdit={() => goTo(1)}>
                {values.active === "current" ? "Still active" : "Ended"}
              </WizardReviewRow>
              <WizardReviewRow label="Dates" onEdit={() => goTo(2)}>
                {values.startDate || "No start date"}
                {values.active === "past" && values.endDate
                  ? ` → ${values.endDate}`
                  : ""}
              </WizardReviewRow>
              <WizardReviewRow label="Billed" onEdit={() => goTo(3)}>
                {cadences.find((option) => option.key === values.cadence)?.label ??
                  values.cadence}
              </WizardReviewRow>
              <WizardReviewRow label="Linked charges" onEdit={() => goTo(4)}>
                {values.charges.length === 0
                  ? "None"
                  : `${values.charges.length} charge${
                      values.charges.length === 1 ? "" : "s"
                    } · typical ${formatMoney(derivedAmount)}`}
              </WizardReviewRow>
              <WizardReviewRow label="Monthly cost" onEdit={() => goTo(3)}>
                {formatMoney(monthlyCost)} · {formatMoney(monthlyCost * 12)} a year
              </WizardReviewRow>
            </dl>
          ) : null}
        </>
      )}
    </WizardDialog>
  );
}

function mode(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return (
    [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0] ?? ""
  );
}

/**
 * Offers to turn a just-added subscription into a scheduled template, which is
 * the only thing in the app that posts future transactions. The subscription
 * record itself never writes rows, so without this the user has to re-enter the
 * same facts on the Templates page.
 */
function TemplateOffer({
  values,
  amount,
  formatMoney,
  onDone,
}: {
  values: Values;
  amount: number;
  formatMoney: (value: string | number) => string;
  onDone: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialogBehavior(true, onDone, dialogRef);

  const frequency = CADENCE_TO_FREQUENCY[values.cadence as RecurringCadence];
  const latest = [...values.charges].sort((a, b) =>
    b.date.localeCompare(a.date),
  )[0];
  // Anchor on the occurrence *after* the last linked charge, so a charge that
  // is already recorded is never posted a second time.
  const anchorDate = latest
    ? occurrenceFromAnchor(latest.date, frequency, 1)
    : values.startDate || "";
  const description = latest?.description || values.name.trim();
  const category = mode(values.charges.map((charge) => charge.category));
  const bucket = mode(values.charges.map((charge) => charge.bucket));

  async function createTemplate() {
    setSubmitting(true);
    setError(null);
    const body = new FormData();
    body.set("intent", "save");
    body.set("name", values.name.trim());
    body.set("description", description);
    body.set("category", category);
    body.set("bucket", bucket);
    body.set("entryType", "spending");
    body.set("amount", amount.toFixed(2));
    body.set("frequency", frequency);
    body.set("anchorDate", anchorDate);
    try {
      const response = await fetch("/api/templates", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Could not create the template.");
      }
      onDone();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not create the template.",
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Post future charges automatically"
        className="flex max-h-full w-full flex-col overflow-hidden border-zinc-200 bg-white shadow-xl sm:max-w-lg sm:rounded-lg sm:border"
      >
        <div className="border-b border-zinc-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-900">
            Subscription added
          </h2>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <p className="text-sm text-zinc-600">
            <span className="font-medium text-zinc-900">{values.name.trim()}</span>{" "}
            now counts toward your subscription totals. It describes charges you
            already have though — it will not add future ones.
          </p>
          <p className="text-sm text-zinc-600">
            Create a matching template to post each new charge? Templates never
            post on their own; due charges wait on the Transactions page for you
            to confirm.
          </p>
          <dl className="divide-y divide-zinc-200 rounded-md border border-zinc-200 text-sm">
            <OfferRow label="Posts">{description || "—"}</OfferRow>
            <OfferRow label="Amount">{formatMoney(amount)}</OfferRow>
            <OfferRow label="Schedule">{FREQUENCY_LABELS[frequency]}</OfferRow>
            <OfferRow label="Category">
              {category || "—"}
              {bucket ? ` · ${bucket}` : ""}
            </OfferRow>
            <OfferRow label="First posts">{anchorDate || "—"}</OfferRow>
          </dl>
          <p className="text-xs text-zinc-500">
            The first date is one {FREQUENCY_LABELS[frequency].toLowerCase()}{" "}
            interval after your latest linked charge, so nothing already recorded
            is posted twice. You can change any of this on the Templates page.
          </p>
          {error ? (
            <p role="alert" className="text-sm text-red-800">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onDone}
            disabled={submitting}
            className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            No thanks
          </button>
          <button
            type="button"
            onClick={() => void createTemplate()}
            disabled={submitting || !anchorDate}
            className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {submitting ? "Creating…" : "Create template"}
          </button>
        </div>
      </div>
    </div>
  );
}

function OfferRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2">
      <dt className="shrink-0 text-zinc-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-zinc-900">{children}</dd>
    </div>
  );
}

function ChargePicker({
  from,
  selected,
  onChange,
  typicalAmount,
  onTypicalAmountChange,
  derivedAmount,
  formatMoney,
}: {
  from: string;
  selected: LinkedCharge[];
  onChange: (charges: LinkedCharge[]) => void;
  typicalAmount: string;
  onTypicalAmountChange: (amount: string) => void;
  derivedAmount: number;
  formatMoney: (amount: string | number) => string;
}) {
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<LinkedCharge[]>([]);
  const [loading, setLoading] = useState(false);
  const selectedIds = new Set(selected.map((charge) => charge.id));

  // Options are fetched rather than shipped with the page: a long spending
  // history is far too much to send on every visit to Subscriptions.
  useEffect(() => {
    let cancelled = false;
    // Loading starts when the request does, not while the keystroke debounce is
    // still running, so the list does not flicker on every character.
    const timer = setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      const query = new URLSearchParams();
      if (from) query.set("from", from);
      if (search.trim()) query.set("q", search.trim());
      fetch(`/api/subscriptions/charges?${query}`, {
        headers: { Accept: "application/json" },
      })
        .then((response) => response.json())
        .then((data: { charges?: LinkedCharge[] }) => {
          if (!cancelled) setOptions(data.charges ?? []);
        })
        .catch(() => {
          if (!cancelled) setOptions([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [from, search]);

  function toggle(charge: LinkedCharge) {
    onChange(
      selectedIds.has(charge.id)
        ? selected.filter((item) => item.id !== charge.id)
        : [...selected, charge],
    );
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block text-zinc-600">
          Find the charges for this subscription
        </span>
        <input
          data-autofocus=""
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search description, category, or amount"
          className={inputClass}
        />
      </label>

      {selected.length > 0 ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50/60 p-2">
          <p className="text-xs font-medium text-emerald-900">
            {selected.length} selected · typical charge {formatMoney(derivedAmount)}
          </p>
          <ul className="mt-1 space-y-1">
            {[...selected]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((charge) => (
                <li
                  key={charge.id}
                  className="flex items-center justify-between gap-2 text-xs text-zinc-700"
                >
                  <span className="min-w-0 truncate">
                    {charge.date} · {charge.description || charge.category}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    {formatMoney(charge.amount)}
                    <button
                      type="button"
                      onClick={() => toggle(charge)}
                      className="text-zinc-500 underline hover:text-zinc-900"
                    >
                      Remove
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      <div className="max-h-56 overflow-y-auto rounded-md border border-zinc-200">
        {loading && options.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-zinc-500">Loading…</p>
        ) : options.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-zinc-500">
            No spending transactions match
            {from ? ` on or after ${from}` : ""}.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {options.map((charge) => (
              <li key={charge.id}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs hover:bg-zinc-50">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(charge.id)}
                    onChange={() => toggle(charge)}
                    className="accent-zinc-700"
                  />
                  <span className="min-w-0 flex-1 truncate text-zinc-700">
                    {charge.date} · {charge.description || charge.category}
                  </span>
                  <span className="shrink-0 tabular-nums text-zinc-600">
                    {formatMoney(charge.amount)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="block text-sm">
        <span className="mb-1 block text-zinc-600">
          Charge to use (optional)
        </span>
        <input
          inputMode="decimal"
          value={typicalAmount}
          onChange={(event) => onTypicalAmountChange(event.target.value)}
          placeholder={derivedAmount ? derivedAmount.toFixed(2) : "0.00"}
          className={inputClass}
        />
        <span className="mt-1 block text-xs text-zinc-500">
          Leave blank to use the typical charge from the selection above.
        </span>
      </label>
    </div>
  );
}
