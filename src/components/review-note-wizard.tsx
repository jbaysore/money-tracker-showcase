"use client";

import { useState } from "react";
import { useCurrencyFormatter } from "@/components/currency-provider";
import {
  WizardDialog,
  WizardPresetButton,
  WizardReviewRow,
  type WizardStep,
} from "@/components/wizard-dialog";
import { datePresets } from "@/lib/date-presets";
import type { CurrencyFormatter } from "@/lib/currency";
import type {
  ReviewNoteSummary,
  ReviewNoteTransactionOption,
} from "@/lib/review-notes";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

// Ordered so the one required field comes first: a note can be saved from step
// one onward, and everything after it is optional refinement. Confirm is last.
const STEPS: WizardStep[] = [
  { id: "title", title: "What to review" },
  { id: "details", title: "Details" },
  { id: "date", title: "Review date" },
  { id: "transaction", title: "Linked transaction" },
  { id: "review", title: "Confirm" },
];

type Values = {
  title: string;
  details: string;
  reviewDate: string;
  transactionId: string;
};

export type WizardTarget =
  | { mode: "create"; transactionId?: number }
  | { mode: "edit"; note: ReviewNoteSummary };

function initialValues(target: WizardTarget): Values {
  if (target.mode === "edit") {
    return {
      title: target.note.title,
      details: target.note.details,
      reviewDate: target.note.reviewDate ?? "",
      transactionId:
        target.note.transactionId != null ? String(target.note.transactionId) : "",
    };
  }
  return {
    title: "",
    details: "",
    reviewDate: "",
    transactionId: target.transactionId != null ? String(target.transactionId) : "",
  };
}

function validate(values: Values) {
  const errors: Partial<Record<keyof Values, string>> = {};
  const title = values.title.trim();
  if (!title) errors.title = "Enter what needs review.";
  else if (title.length > 160) errors.title = "Title must be 160 characters or fewer.";
  if (values.details.length > 2000) {
    errors.details = "Details must be 2000 characters or fewer.";
  }
  return errors;
}

export function ReviewNoteWizard({
  target,
  transactions,
  onClose,
  onSaved,
}: {
  target: WizardTarget;
  transactions: ReviewNoteTransactionOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const formatCurrency = useCurrencyFormatter();
  const [values, setValues] = useState<Values>(() => initialValues(target));
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const errors = validate(values);
  const presets = datePresets();
  // The picker lists recent transactions only, so an older linked one has to be
  // added back or editing a note would silently drop its link.
  const existing = target.mode === "edit" ? target.note.transaction : null;
  const options =
    existing && !transactions.some((row) => row.id === existing.id)
      ? [existing, ...transactions]
      : transactions;
  const linked = options.find((row) => String(row.id) === values.transactionId);

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setServerError(null);
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save() {
    setSubmitting(true);
    setServerError(null);
    const body = new FormData();
    body.set("title", values.title.trim());
    body.set("details", values.details);
    body.set("reviewDate", values.reviewDate);
    body.set("transactionId", values.transactionId);
    if (target.mode === "edit") body.set("intent", "update");
    const url =
      target.mode === "edit" ? `/api/review-notes/${target.note.id}` : "/api/review-notes";
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Could not save the note.");
      }
      onSaved();
    } catch (cause) {
      setServerError(cause instanceof Error ? cause.message : "Could not save the note.");
      setSubmitting(false);
    }
  }

  return (
    <WizardDialog
      title={target.mode === "edit" ? "Edit review note" : "Log a review note"}
      steps={STEPS}
      initialStep={target.mode === "edit" ? STEPS.length - 1 : 0}
      stepError={(id) =>
        id === "title" ? errors.title : id === "details" ? errors.details : undefined
      }
      serverError={serverError}
      submitting={submitting}
      submitLabel={target.mode === "edit" ? "Save changes" : "Add review note"}
      canSaveEarly={!errors.title}
      onSave={() => void save()}
      onClose={onClose}
    >
      {(stepId, goTo) => (
        <>
          {stepId === "title" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">What needs review?</span>
              <input
                data-autofocus=""
                value={values.title}
                onChange={(event) => update("title", event.target.value)}
                maxLength={160}
                placeholder="e.g. Check toll website for new charges"
                className={inputClass}
              />
            </label>
          ) : null}

          {stepId === "details" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">Details (optional)</span>
              <textarea
                data-autofocus=""
                value={values.details}
                onChange={(event) => update("details", event.target.value)}
                maxLength={2000}
                rows={5}
                placeholder="Anything you need to remember when you come back to this."
                className={inputClass}
              />
            </label>
          ) : null}

          {stepId === "date" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {presets.map((preset, index) => (
                  <WizardPresetButton
                    key={preset.label}
                    label={preset.label}
                    selected={values.reviewDate === preset.value}
                    autofocus={index === 0}
                    onClick={() => update("reviewDate", preset.value)}
                  />
                ))}
                <WizardPresetButton
                  label="No date"
                  selected={values.reviewDate === ""}
                  onClick={() => update("reviewDate", "")}
                />
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">Or pick a date (optional)</span>
                <input
                  type="date"
                  value={values.reviewDate}
                  onChange={(event) => update("reviewDate", event.target.value)}
                  className={inputClass}
                />
              </label>
              <p className="text-xs text-zinc-500">
                A note becomes overdue only after this date has passed. Without one it
                simply stays open.
              </p>
            </div>
          ) : null}

          {stepId === "transaction" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">Linked transaction (optional)</span>
              <select
                data-autofocus=""
                value={values.transactionId}
                onChange={(event) => update("transactionId", event.target.value)}
                className={inputClass}
              >
                <option value="">None</option>
                {options.map((transaction) => (
                  <option key={transaction.id} value={transaction.id}>
                    {transactionLabel(transaction, formatCurrency)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {stepId === "review" ? (
            <dl className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
              <WizardReviewRow label="What to review" onEdit={() => goTo(0)}>
                {values.title.trim() || "—"}
              </WizardReviewRow>
              <WizardReviewRow label="Details" onEdit={() => goTo(1)}>
                {values.details.trim() || "None"}
              </WizardReviewRow>
              <WizardReviewRow label="Review on" onEdit={() => goTo(2)}>
                {values.reviewDate || "No date"}
              </WizardReviewRow>
              <WizardReviewRow label="Transaction" onEdit={() => goTo(3)}>
                {linked ? transactionLabel(linked, formatCurrency) : "None"}
              </WizardReviewRow>
            </dl>
          ) : null}
        </>
      )}
    </WizardDialog>
  );
}

function transactionLabel(
  transaction: ReviewNoteTransactionOption,
  formatCurrency: CurrencyFormatter,
) {
  const sign = transaction.entryType === "spending" ? "−" : "+";
  return `${transaction.date} · ${transaction.description || transaction.category} · ${sign}${formatCurrency(transaction.amount)}`;
}
