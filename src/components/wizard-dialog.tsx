"use client";

import { useEffect, useRef, useState } from "react";
import { useDialogBehavior } from "@/components/use-dialog-behavior";

export type WizardStep = { id: string; title: string };

/**
 * Shared step-by-step entry dialog. Workspaces that would otherwise carry a
 * permanent multi-field form open one of these from a button instead, so the
 * page stays the list it is meant to be.
 *
 * The shell owns everything mechanical — step position, focus, Enter handling,
 * progress, and the button row. Callers supply the steps, a per-step validation
 * function, and the fields themselves through the render prop.
 */
export function WizardDialog({
  title,
  steps,
  initialStep = 0,
  stepError,
  serverError,
  submitting,
  submitLabel,
  canSaveEarly,
  onSave,
  onClose,
  children,
}: {
  title: string;
  steps: WizardStep[];
  /** Editing opens on the last step, which shows every current value. */
  initialStep?: number;
  /** Message blocking progress past a step, or undefined when it is valid. */
  stepError: (id: string) => string | undefined;
  serverError?: string | null;
  submitting: boolean;
  submitLabel: string;
  /** Whether "Save now" is offered before the last step. */
  canSaveEarly: boolean;
  onSave: () => void;
  onClose: () => void;
  children: (stepId: string, goTo: (index: number) => void) => React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(initialStep);
  const [showError, setShowError] = useState(false);

  useDialogBehavior(true, onClose, dialogRef, { autoFocusFirst: false });

  const current = steps[step];
  const isLast = step === steps.length - 1;
  const error = stepError(current.id);

  // Move focus to the current step's primary control whenever the step changes.
  useEffect(() => {
    stepRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [step]);

  function goTo(next: number) {
    setShowError(false);
    setStep(Math.min(Math.max(next, 0), steps.length - 1));
  }

  function handleNext() {
    if (error) {
      setShowError(true);
      return;
    }
    goTo(step + 1);
  }

  function handleSave() {
    const firstBadStep = steps.findIndex((s) => stepError(s.id));
    if (firstBadStep !== -1) {
      setStep(firstBadStep);
      setShowError(true);
      return;
    }
    onSave();
  }

  // Enter advances rather than submitting, so nothing is saved early from a
  // middle step. Textareas keep their newlines.
  function handleKeyDown(event: React.KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter") return;
    const tag = (event.target as HTMLElement).tagName;
    if (tag === "TEXTAREA" || tag === "BUTTON") return;
    event.preventDefault();
    if (isLast) handleSave();
    else handleNext();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-full w-full flex-col overflow-hidden border-zinc-200 bg-white shadow-xl sm:max-w-lg sm:rounded-lg sm:border"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
          onKeyDown={handleKeyDown}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="space-y-1 px-4 pt-3">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>
                Step {step + 1} of {steps.length}
              </span>
              <span className="font-medium text-zinc-700">{current.title}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
              <div
                className="h-full rounded-full bg-zinc-900 transition-all"
                style={{ width: `${((step + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div key={step} ref={stepRef} className="step-content">
              {children(current.id, goTo)}

              {showError && error ? (
                <p className="mt-3 text-sm text-red-800">{error}</p>
              ) : null}
              {serverError ? (
                <p role="alert" className="mt-3 text-sm text-red-800">
                  {serverError}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-zinc-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0 || submitting}
              className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Back
            </button>
            <div className="flex gap-2">
              {isLast ? null : (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={submitting || !canSaveEarly}
                  className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Save now
                </button>
              )}
              {isLast ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {submitting ? "Saving…" : submitLabel}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={submitting}
                  className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  Next
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/** A one-tap choice on a wizard step, such as a date preset. */
export function WizardPresetButton({
  label,
  selected,
  autofocus = false,
  onClick,
}: {
  label: string;
  selected: boolean;
  autofocus?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-autofocus={autofocus ? "" : undefined}
      onClick={onClick}
      className={
        selected
          ? "rounded-md border-2 border-zinc-900 bg-zinc-900 px-3 py-2 text-sm text-white"
          : "rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-700 hover:border-zinc-400"
      }
    >
      {label}
    </button>
  );
}

/** One line of a wizard's final confirm step, with a jump back to its field. */
export function WizardReviewRow({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
      <dt className="shrink-0 text-zinc-500">{label}</dt>
      <dd className="flex min-w-0 items-start gap-3 text-right text-zinc-900">
        <span className="min-w-0 break-words whitespace-pre-wrap">{children}</span>
        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 text-xs text-zinc-500 underline hover:text-zinc-900"
        >
          Edit
        </button>
      </dd>
    </div>
  );
}
