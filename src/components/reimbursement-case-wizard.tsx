"use client";

import { useState } from "react";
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
  person: string;
  description: string;
  dueDate: string;
  notes: string;
};

// Step ids are field names so a step maps to its own validation error; typing
// them keeps a step from naming a field that does not exist.
type StepId = keyof Values | "review";

// A case carries no amount of its own — the balance is derived from the
// transactions later linked to it — so who owes it is the only required fact.
const STEPS: (WizardStep & { id: StepId })[] = [
  { id: "person", title: "Who owes you" },
  { id: "description", title: "What it covers" },
  { id: "dueDate", title: "Expected by" },
  { id: "notes", title: "Notes" },
  { id: "review", title: "Confirm" },
];

const EMPTY: Values = { person: "", description: "", dueDate: "", notes: "" };

function validate(values: Values) {
  const errors: Partial<Record<keyof Values, string>> = {};
  const person = values.person.trim();
  if (!person) errors.person = "Enter a person or label.";
  else if (person.length > 120) {
    errors.person = "Person or label must be 120 characters or fewer.";
  }
  if (values.description.length > 240) {
    errors.description = "Description must be 240 characters or fewer.";
  }
  if (values.notes.length > 1000) errors.notes = "Notes must be 1000 characters or fewer.";
  return errors;
}

export function ReimbursementCaseWizard({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (caseId: number) => void;
}) {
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
    body.set("person", values.person.trim());
    body.set("description", values.description);
    body.set("dueDate", values.dueDate);
    body.set("notes", values.notes);
    try {
      const response = await fetch("/api/reimbursements/cases", {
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
        throw new Error(data.error ?? "Could not create the case.");
      }
      onCreated(data.caseId);
    } catch (cause) {
      setServerError(
        cause instanceof Error ? cause.message : "Could not create the case.",
      );
      setSubmitting(false);
    }
  }

  return (
    <WizardDialog
      title="Create a reimbursement case"
      steps={STEPS}
      stepError={(id) => (id === "review" ? undefined : errors[id as keyof Values])}
      serverError={serverError}
      submitting={submitting}
      submitLabel="Create case"
      canSaveEarly={!errors.person}
      onSave={() => void save()}
      onClose={onClose}
    >
      {(stepId, goTo) => (
        <>
          {stepId === "person" ? (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600">Person or label</span>
                <input
                  data-autofocus=""
                  value={values.person}
                  onChange={(event) => update("person", event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Work travel, or Sam"
                  className={inputClass}
                />
              </label>
              <p className="text-xs text-zinc-500">
                The balance comes from the spending and repayment transactions you link to
                this case, so there is no amount to enter here. You can also create a case
                while marking a spending transaction as reimbursable.
              </p>
            </div>
          ) : null}

          {stepId === "description" ? (
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">What it covers (optional)</span>
              <input
                data-autofocus=""
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                maxLength={240}
                placeholder="e.g. Conference flights and hotel"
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
                  label="No date"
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
              <WizardReviewRow label="Person or label" onEdit={() => goTo(0)}>
                {values.person.trim() || "—"}
              </WizardReviewRow>
              <WizardReviewRow label="What it covers" onEdit={() => goTo(1)}>
                {values.description.trim() || "None"}
              </WizardReviewRow>
              <WizardReviewRow label="Expected by" onEdit={() => goTo(2)}>
                {values.dueDate || "No date"}
              </WizardReviewRow>
              <WizardReviewRow label="Notes" onEdit={() => goTo(3)}>
                {values.notes.trim() || "None"}
              </WizardReviewRow>
            </dl>
          ) : null}
        </>
      )}
    </WizardDialog>
  );
}
