"use client";

import { useState } from "react";
import {
  BaseCurrencyNote,
  ConvertedAmountHint,
} from "@/components/base-currency-note";
import { useBaseCurrencyFormatter, useBaseCurrencySymbol } from "@/components/currency-provider";
import {
  WizardDialog,
  WizardPresetButton,
  WizardReviewRow,
  type WizardStep,
} from "@/components/wizard-dialog";
import { dueDatePresets } from "@/lib/date-presets";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

type Values = {
  creditor: string;
  originalAmount: string;
  description: string;
  dueDate: string;
  notes: string;
};

// Step ids are field names so a step maps to its own validation error. Typing
// them this way makes a step that names no real field a compile error rather
// than a step that silently never blocks.
type StepId = keyof Values | "review";

// Who and how much come first — they are the two required facts and enough to
// save. Everything after them is optional context. Confirm is last.
const STEPS: (WizardStep & { id: StepId })[] = [
  { id: "creditor", title: "Who you owe" },
  { id: "originalAmount", title: "Amount owed" },
  { id: "description", title: "What it was for" },
  { id: "dueDate", title: "Due date" },
  { id: "notes", title: "Notes" },
  { id: "review", title: "Confirm" },
];

const EMPTY: Values = {
  creditor: "",
  originalAmount: "",
  description: "",
  dueDate: "",
  notes: "",
};

// Mirrors the server's positiveAmount check so the wizard rejects the same
// values it would, rather than round-tripping to find out.
function validate(values: Values) {
  const errors: Partial<Record<keyof Values, string>> = {};
  const creditor = values.creditor.trim();
  if (!creditor) errors.creditor = "Enter who you owe.";
  else if (creditor.length > 120) {
    errors.creditor = "Person or creditor must be 120 characters or fewer.";
  }
  const amount = values.originalAmount.trim();
  if (!amount) errors.originalAmount = "Enter the amount owed.";
  else if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    errors.originalAmount = "Amount owed must be a positive amount.";
  }
  if (values.description.length > 240) {
    errors.description = "Description must be 240 characters or fewer.";
  }
  if (values.notes.length > 1000) errors.notes = "Notes must be 1000 characters or fewer.";
  return errors;
}

export function PersonalDebtWizard({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (caseId: number) => void;
}) {
  const formatCurrency = useBaseCurrencyFormatter();
  const symbol = useBaseCurrencySymbol();
  const [values, setValues] = useState<Values>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const errors = validate(values);
  const presets = dueDatePresets();

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setServerError(null);
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save() {
    setSubmitting(true);
    setServerError(null);
    const body = new FormData();
    body.set("creditor", values.creditor.trim());
    body.set("originalAmount", values.originalAmount.trim());
    body.set("description", values.description);
    body.set("dueDate", values.dueDate);
    body.set("notes", values.notes);
    try {
      const response = await fetch("/api/personal-debts/cases", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        caseId?: number;
      };
      if (!response.ok || !data.ok || !data.caseId) {
        throw new Error(data.error ?? "Could not create debt.");
      }
      onCreated(data.caseId);
    } catch (cause) {
      setServerError(cause instanceof Error ? cause.message : "Could not create debt.");
      setSubmitting(false);
    }
  }

  return (
    <WizardDialog
      title="Add a personal debt"
      steps={STEPS}
      stepError={(id) => (id === "review" ? undefined : errors[id as keyof Values])}
      serverError={serverError}
      submitting={submitting}
      submitLabel="Create personal debt"
      canSaveEarly={!errors.creditor && !errors.originalAmount}
      onSave={() => void save()}
      onClose={onClose}
    >
      {(stepId, goTo) => (
        <>
          {stepId === "creditor" ? (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">Person or creditor</span>
                <input
                  data-autofocus=""
                  value={values.creditor}
                  onChange={(event) => update("creditor", event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Alex"
                  className={inputClass}
                />
              </label>
              <p className="text-xs text-zinc-500">
                For a person or an informal personal loan — not credit cards, recurring
                bills, or scheduled payments.
              </p>
            </div>
          ) : null}

          {stepId === "originalAmount" ? (
            <div className="space-y-3">
              <BaseCurrencyNote />
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">Amount owed</span>
                <div className="flex items-center rounded-md border border-zinc-300 bg-white focus-within:border-zinc-500">
                  <span className="shrink-0 py-2 pl-3 pr-1.5 text-zinc-400">{symbol}</span>
                  <input
                    data-autofocus=""
                    inputMode="decimal"
                    value={values.originalAmount}
                    onChange={(event) => update("originalAmount", event.target.value)}
                    placeholder="0.00"
                    className="w-full min-w-0 flex-1 rounded-r-md bg-transparent py-2 pr-3 tabular-nums text-zinc-900 outline-none"
                  />
                </div>
                <ConvertedAmountHint amount={values.originalAmount} />
              </label>
              <p className="text-xs text-zinc-500">
                The balance starts here and falls as spending transactions are linked as
                repayments.
              </p>
            </div>
          ) : null}

          {stepId === "description" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">What it was for (optional)</span>
              <input
                data-autofocus=""
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                maxLength={240}
                placeholder="e.g. Covered my share of the cabin"
                className={inputClass}
              />
            </label>
          ) : null}

          {stepId === "dueDate" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {presets.map((preset, index) => (
                  <WizardPresetButton
                    key={preset.label}
                    label={preset.label}
                    selected={values.dueDate === preset.value}
                    autofocus={index === 0}
                    onClick={() => update("dueDate", preset.value)}
                  />
                ))}
                <WizardPresetButton
                  label="No due date"
                  selected={values.dueDate === ""}
                  onClick={() => update("dueDate", "")}
                />
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">Or pick a date (optional)</span>
                <input
                  type="date"
                  value={values.dueDate}
                  onChange={(event) => update("dueDate", event.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          ) : null}

          {stepId === "notes" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">Notes (optional)</span>
              <textarea
                data-autofocus=""
                value={values.notes}
                onChange={(event) => update("notes", event.target.value)}
                maxLength={1000}
                rows={4}
                className={inputClass}
              />
            </label>
          ) : null}

          {stepId === "review" ? (
            <dl className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
              <WizardReviewRow label="Person" onEdit={() => goTo(0)}>
                {values.creditor.trim() || "—"}
              </WizardReviewRow>
              <WizardReviewRow label="Amount owed" onEdit={() => goTo(1)}>
                {errors.originalAmount
                  ? values.originalAmount.trim() || "—"
                  : formatCurrency(values.originalAmount)}
              </WizardReviewRow>
              <WizardReviewRow label="What it was for" onEdit={() => goTo(2)}>
                {values.description.trim() || "None"}
              </WizardReviewRow>
              <WizardReviewRow label="Due" onEdit={() => goTo(3)}>
                {values.dueDate || "No due date"}
              </WizardReviewRow>
              <WizardReviewRow label="Notes" onEdit={() => goTo(4)}>
                {values.notes.trim() || "None"}
              </WizardReviewRow>
            </dl>
          ) : null}
        </>
      )}
    </WizardDialog>
  );
}
