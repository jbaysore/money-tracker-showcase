"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useBaseCurrencyFormatter,
  useBaseCurrencySymbol,
} from "@/components/currency-provider";
import {
  BaseCurrencyNote,
  ConvertedAmountHint,
} from "@/components/base-currency-note";
import type { ContextOption } from "@/lib/contexts";
import {
  ENTRY_LAYOUT_COOKIE,
  type EntryLayout,
} from "@/lib/entry-layout";

type EntryOptions = {
  categories: { name: string; bucket: string }[];
  buckets: string[];
};

type SuggestionProps = {
  // Category and bucket suggestions are keyed by entry type so income entries
  // see income options and spending entries see spending options.
  optionsByType: Record<"income" | "spending", EntryOptions>;
  descriptions: string[];
  reimbursementCases: {
    id: number;
    person: string;
    description: string;
    balance: number;
    status: string;
  }[];
  debtCases: {
    id: number;
    creditor: string;
    description: string;
    balance: number;
    status: string;
  }[];
};

type Values = {
  date: string;
  description: string;
  category: string;
  bucket: string;
  entryType: "income" | "spending";
  amount: string;
  contextIds: string[];
  reimbursementMode: "none" | "outlay" | "repayment";
  reimbursementAmount: string;
  reimbursementCaseId: string;
  reimbursementPerson: string;
  reimbursementCaseDescription: string;
  reimbursementDueDate: string;
  reimbursementNotes: string;
  debtPaymentMode: "none" | "payment";
  debtPaymentAmount: string;
  debtCaseId: string;
};

type Props = SuggestionProps & {
  mode: "create" | "edit";
  transactionId?: number;
  error?: string;
  defaults?: Partial<Values>;
  contexts: ContextOption[];
  /** Layout the form last used, read from the cookie on the server. */
  initialLayout?: EntryLayout;
};

type SubmitIntent = "finish" | "another";

// Remembered for a year so the layout you last used is the one you get back.
function rememberEntryLayout(layout: EntryLayout) {
  document.cookie = `${ENTRY_LAYOUT_COOKIE}=${layout}; path=/; max-age=31536000; samesite=lax`;
}

function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

type StepId =
  | "date"
  | "amount"
  | "type"
  | "reimbursement"
  | "category"
  | "contexts"
  | "description"
  | "review";

// Ordered by dependency: fields that depend on nothing come first (Date), and
// a field that others depend on comes before them (Type gates Category/Bucket,
// since those can differ for income vs spending). Review/confirm is always last.
const STEPS: { id: StepId; title: string }[] = [
  { id: "date", title: "Date" },
  { id: "amount", title: "Amount" },
  { id: "type", title: "Type" },
  { id: "reimbursement", title: "Reimbursement & debt" },
  { id: "category", title: "Category & bucket" },
  { id: "contexts", title: "Contexts" },
  { id: "description", title: "Description" },
  { id: "review", title: "Review" },
];

// Which step owns each field, so a server-side error can jump straight to it.
const FIELD_STEP: Record<string, number> = {
  date: 0,
  amount: 1,
  entryType: 2,
  reimbursementMode: 3,
  reimbursementAmount: 3,
  reimbursementCaseId: 3,
  reimbursementPerson: 3,
  debtPaymentMode: 3,
  debtPaymentAmount: 3,
  debtCaseId: 3,
  category: 4,
  bucket: 4,
  contextId: 5,
  description: 6,
};

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none focus:border-zinc-500";

// Both layouts serve creating and editing; only the wording differs.
const LAYOUT_LABELS = {
  create: { guided: "Guided entry", quick: "Quick add" },
  edit: { guided: "Guided steps", quick: "All fields" },
} as const;

// Client-side mirror of transactionInputSchema (src/lib/validation.ts). The
// server re-validates on submit, so this is purely for a friendlier walkthrough.
function validate(values: Values): Partial<Record<keyof Values, string>> {
  const errors: Partial<Record<keyof Values, string>> = {};
  if (!/^\d+(\.\d{1,2})?$/.test(values.amount.trim()) || Number(values.amount) <= 0) {
    errors.amount = "Enter a positive amount (up to 2 decimal places).";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) {
    errors.date = "Pick a valid date.";
  }
  if (values.category.trim().length === 0) {
    errors.category = "Category is required.";
  }
  if (values.bucket.trim().length === 0) {
    errors.bucket = "Bucket is required.";
  }
  if (values.description.trim().length > 500) {
    errors.description = "Description must be 500 characters or fewer.";
  }
  if (values.reimbursementMode !== "none") {
    const expected = values.entryType === "spending" ? "outlay" : "repayment";
    if (values.reimbursementMode !== expected) {
      errors.reimbursementMode = "Choose the reimbursement option again.";
    }
    if (
      !/^\d+(\.\d{1,2})?$/.test(values.reimbursementAmount.trim()) ||
      Number(values.reimbursementAmount) <= 0
    ) {
      errors.reimbursementAmount = "Enter a positive reimbursement amount.";
    } else if (Number(values.reimbursementAmount) > Number(values.amount)) {
      errors.reimbursementAmount =
        "Reimbursement amount cannot exceed the transaction amount.";
    }
    if (!values.reimbursementCaseId) {
      errors.reimbursementCaseId = "Choose a reimbursement case.";
    }
    if (
      values.reimbursementCaseId === "new" &&
      !values.reimbursementPerson.trim()
    ) {
      errors.reimbursementPerson = "Enter the person or a short label.";
    }
  }
  if (values.debtPaymentMode === "payment") {
    if (values.entryType !== "spending") {
      errors.debtPaymentMode = "Only spending can be a personal debt repayment.";
    }
    if (
      !/^\d+(\.\d{1,2})?$/.test(values.debtPaymentAmount.trim()) ||
      Number(values.debtPaymentAmount) <= 0
    ) {
      errors.debtPaymentAmount = "Enter a positive repayment amount.";
    } else if (Number(values.debtPaymentAmount) > Number(values.amount)) {
      errors.debtPaymentAmount = "Repayment amount cannot exceed the transaction amount.";
    }
    if (!values.debtCaseId) errors.debtCaseId = "Choose a personal debt.";
  }
  return errors;
}

function errorForStep(
  step: StepId,
  errors: Partial<Record<keyof Values, string>>,
): string | undefined {
  switch (step) {
    case "amount":
      return errors.amount;
    case "date":
      return errors.date;
    case "reimbursement":
      return (
        errors.reimbursementMode ??
        errors.reimbursementAmount ??
        errors.reimbursementCaseId ??
        errors.reimbursementPerson ??
        errors.debtPaymentMode ??
        errors.debtPaymentAmount ??
        errors.debtCaseId
      );
    case "category":
      return errors.category ?? errors.bucket;
    case "description":
      return errors.description;
    default:
      return undefined;
  }
}

export function TransactionForm({
  mode,
  transactionId,
  defaults,
  optionsByType,
  descriptions,
  reimbursementCases,
  debtCases,
  contexts,
  error,
  initialLayout,
}: Props) {
  const router = useRouter();
  // Everything in the entry form — typed amounts and the case balances they are
  // measured against — stays in the stored currency.
  const formatCurrency = useBaseCurrencyFormatter();
  const action =
    mode === "edit" && transactionId != null
      ? `/api/transactions/${transactionId}`
      : "/api/transactions";

  const [values, setValues] = useState<Values>({
    date: defaults?.date ?? todayISO(),
    description: defaults?.description ?? "",
    category: defaults?.category ?? "",
    bucket: defaults?.bucket ?? "",
    entryType: defaults?.entryType ?? "spending",
    amount: defaults?.amount ?? "",
    contextIds: defaults?.contextIds ?? [],
    reimbursementMode: defaults?.reimbursementMode ?? "none",
    reimbursementAmount: defaults?.reimbursementAmount ?? "",
    reimbursementCaseId: defaults?.reimbursementCaseId ?? "",
    reimbursementPerson: defaults?.reimbursementPerson ?? "",
    reimbursementCaseDescription:
      defaults?.reimbursementCaseDescription ?? "",
    reimbursementDueDate: defaults?.reimbursementDueDate ?? "",
    reimbursementNotes: defaults?.reimbursementNotes ?? "",
    debtPaymentMode: defaults?.debtPaymentMode ?? "none",
    debtPaymentAmount: defaults?.debtPaymentAmount ?? "",
    debtCaseId: defaults?.debtCaseId ?? "",
  });
  const [entryLayout, setEntryLayout] = useState<EntryLayout>(
    initialLayout ?? "guided",
  );
  // Creating walks the steps in order; editing opens on Review, which shows
  // every current value and jumps straight to the field being changed.
  const [step, setStep] = useState(mode === "edit" ? STEPS.length - 1 : 0);
  const [showError, setShowError] = useState(false);
  const [submittingIntent, setSubmittingIntent] =
    useState<SubmitIntent | null>(null);
  const [serverError, setServerError] = useState<string | undefined>(undefined);
  const [successMessage, setSuccessMessage] = useState<string | undefined>(
    undefined,
  );
  // Exact-duplicate warning returned by the server (409); bypassable.
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  const stepRef = useRef<HTMLDivElement>(null);
  const finishButtonRef = useRef<HTMLButtonElement>(null);
  // The submission awaiting duplicate confirmation, so "Save anyway" can replay it.
  const pendingSubmitRef = useRef<{
    form: HTMLFormElement;
    intent: SubmitIntent;
  } | null>(null);

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const submitting = submittingIntent !== null;
  const errors = validate(values);
  const stepError = errorForStep(current.id, errors);
  const selectedReimbursementCase = reimbursementCases.find(
    (reimbursementCase) =>
      String(reimbursementCase.id) === values.reimbursementCaseId,
  );
  const selectedDebtCase = debtCases.find(
    (debtCase) => String(debtCase.id) === values.debtCaseId,
  );
  // Category/bucket suggestions follow the selected entry type; switching Type
  // re-derives these so income entries never see spending-only options.
  const { categories, buckets } = optionsByType[values.entryType];

  // Move focus to the current step's primary control whenever the step changes.
  useEffect(() => {
    stepRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [step]);

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    setValues((v) => ({ ...v, [key]: value }));
  }

  function toggleContext(contextId: string) {
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    setValues((currentValues) => ({
      ...currentValues,
      contextIds: currentValues.contextIds.includes(contextId)
        ? currentValues.contextIds.filter((id) => id !== contextId)
        : [...currentValues.contextIds, contextId],
    }));
  }

  function updateCategory(category: string) {
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    const canonical = categories.find((option) => option.name === category);
    setValues((currentValues) => ({
      ...currentValues,
      category,
      bucket: canonical?.bucket ?? currentValues.bucket,
    }));
  }

  function updateEntryType(entryType: Values["entryType"]) {
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    setValues((currentValues) => ({
      ...currentValues,
      entryType,
      reimbursementMode: "none",
      reimbursementAmount: "",
      reimbursementCaseId: "",
      reimbursementPerson: "",
      reimbursementCaseDescription: "",
      reimbursementDueDate: "",
      reimbursementNotes: "",
      debtPaymentMode: "none",
      debtPaymentAmount: "",
      debtCaseId: "",
    }));
  }

  function updateTransactionAmount(amount: string) {
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    setValues((currentValues) => ({
      ...currentValues,
      amount,
      reimbursementAmount:
        currentValues.reimbursementMode !== "none" &&
        (currentValues.reimbursementAmount === "" ||
          currentValues.reimbursementAmount === currentValues.amount)
          ? amount
          : currentValues.reimbursementAmount,
      debtPaymentAmount:
        currentValues.debtPaymentMode === "payment" &&
        (currentValues.debtPaymentAmount === "" ||
          currentValues.debtPaymentAmount === currentValues.amount)
          ? amount
          : currentValues.debtPaymentAmount,
    }));
  }

  function enableReimbursement() {
    setValues((currentValues) => ({
      ...currentValues,
      debtPaymentMode: "none",
      debtPaymentAmount: "",
      debtCaseId: "",
      reimbursementMode:
        currentValues.entryType === "spending" ? "outlay" : "repayment",
      reimbursementAmount:
        /^\d+(\.\d{1,2})?$/.test(currentValues.amount) &&
        Number(currentValues.amount) > 0
          ? currentValues.amount
          : "",
      reimbursementCaseId: currentValues.reimbursementCaseId,
    }));
  }

  function disableReimbursement() {
    setValues((currentValues) => ({
      ...currentValues,
      reimbursementMode: "none",
      reimbursementAmount: "",
      reimbursementCaseId: "",
      reimbursementPerson: "",
      reimbursementCaseDescription: "",
      reimbursementDueDate: "",
      reimbursementNotes: "",
    }));
  }

  function enableDebtPayment() {
    setValues((currentValues) => ({
      ...currentValues,
      reimbursementMode: "none",
      reimbursementAmount: "",
      reimbursementCaseId: "",
      reimbursementPerson: "",
      reimbursementCaseDescription: "",
      reimbursementDueDate: "",
      reimbursementNotes: "",
      debtPaymentMode: "payment",
      debtPaymentAmount:
        /^\d+(\.\d{1,2})?$/.test(currentValues.amount) &&
        Number(currentValues.amount) > 0
          ? currentValues.amount
          : "",
    }));
  }

  function disableDebtPayment() {
    setValues((currentValues) => ({
      ...currentValues,
      debtPaymentMode: "none",
      debtPaymentAmount: "",
      debtCaseId: "",
    }));
  }

  function changeEntryLayout(layout: EntryLayout) {
    setEntryLayout(layout);
    rememberEntryLayout(layout);
    setShowError(false);
    setServerError(undefined);
  }

  function goTo(next: number) {
    setShowError(false);
    setServerError(undefined);
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    setStep(Math.min(Math.max(next, 0), STEPS.length - 1));
  }

  function handleNext() {
    if (stepError) {
      setShowError(true);
      return;
    }
    goTo(step + 1);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const intent: SubmitIntent =
      mode === "create" &&
      submitter instanceof HTMLButtonElement &&
      submitter.value === "another"
        ? "another"
        : "finish";

    const firstBadStep = STEPS.findIndex((s) => errorForStep(s.id, errors));
    if (firstBadStep !== -1) {
      setStep(firstBadStep);
      setShowError(true);
      return;
    }

    await performSubmit(form, intent, false);
  }

  function confirmDuplicateSave() {
    const pending = pendingSubmitRef.current;
    if (pending) void performSubmit(pending.form, pending.intent, true);
  }

  async function performSubmit(
    form: HTMLFormElement,
    intent: SubmitIntent,
    confirmDuplicate: boolean,
  ) {
    setSubmittingIntent(intent);
    setServerError(undefined);
    setSuccessMessage(undefined);
    setDuplicateWarning(null);
    try {
      const body = new FormData(form);
      if (confirmDuplicate) body.set("confirmDuplicate", "1");
      const res = await fetch(action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        field?: string;
        duplicate?: boolean;
      };

      // Exact duplicate: pause and let the user confirm instead of erroring.
      if (res.status === 409 && data.duplicate) {
        pendingSubmitRef.current = { form, intent };
        setDuplicateWarning(
          data.error ?? "An identical transaction already exists.",
        );
        setSubmittingIntent(null);
        return;
      }

      if (res.ok && data.ok) {
        if (mode === "create" && intent === "another") {
          // Date and type are useful batch-entry defaults. Everything specific
          // to the saved transaction is cleared before returning to Amount.
          setValues((currentValues) => ({
            ...currentValues,
            amount: "",
            category: "",
            bucket: "",
            description: "",
            reimbursementMode: "none",
            reimbursementAmount: "",
            reimbursementCaseId: "",
            reimbursementPerson: "",
            reimbursementCaseDescription: "",
            reimbursementDueDate: "",
            reimbursementNotes: "",
            debtPaymentMode: "none",
            debtPaymentAmount: "",
            debtCaseId: "",
          }));
          setStep(FIELD_STEP.amount);
          setShowError(false);
          setSubmittingIntent(null);
          setSuccessMessage(
            `Transaction added. Date remains ${values.date}; enter the next amount.`,
          );
          router.refresh();
          return;
        }

        router.push("/transactions");
        router.refresh();
        return;
      }

      // Keep every entry; jump to the field the server rejected, if known.
      if (data.field && data.field in FIELD_STEP) {
        setStep(FIELD_STEP[data.field]);
        setShowError(true);
      }
      setServerError(data.error ?? "Could not save. Please check your entries.");
      setSubmittingIntent(null);
    } catch {
      setServerError("Something went wrong. Please try again.");
      setSubmittingIntent(null);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter") return;

    const tag = (e.target as HTMLElement).tagName;
    if (tag === "TEXTAREA" || tag === "BUTTON") return;

    e.preventDefault();
    if (entryLayout === "quick") {
      e.currentTarget.requestSubmit(finishButtonRef.current ?? undefined);
      return;
    }
    if (isLast) {
      // Enter retains the original finish-and-return behavior even though the
      // review step now has two submit buttons.
      e.currentTarget.requestSubmit(finishButtonRef.current ?? undefined);
      return;
    }

    // Enter advances the walkthrough instead of submitting early.
    handleNext();
  }

  const errorBanner = serverError ?? error;

  function renderQuickEntry() {
    const visibleErrors = showError ? errors : {};

    return (
      <>
        <section className="space-y-5 rounded-md border border-zinc-200 bg-white p-4 sm:p-6">
          <div>
            <h2 className="font-medium text-zinc-900">
              {LAYOUT_LABELS[mode].quick}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              {mode === "edit"
                ? "Change anything on one screen, then save directly."
                : "Enter everything on one screen, then save directly."}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Amount
              </span>
              <AmountInput
                value={values.amount}
                onChange={updateTransactionAmount}
                placeholder="0.00"
              />
              <FieldError message={visibleErrors.amount} />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Date</span>
              <input
                type="date"
                value={values.date}
                onChange={(event) => update("date", event.target.value)}
                className={inputClass}
              />
              <FieldError message={visibleErrors.date} />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Type</span>
              <select
                value={values.entryType}
                onChange={(event) =>
                  updateEntryType(event.target.value as Values["entryType"])
                }
                className={inputClass}
              >
                <option value="spending">Spending</option>
                <option value="income">Income</option>
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Description <span className="font-normal">(optional)</span>
              </span>
              <input
                type="text"
                list="quick-description-suggestions"
                value={values.description}
                onChange={(event) =>
                  update("description", event.target.value)
                }
                className={inputClass}
              />
              <datalist id="quick-description-suggestions">
                {descriptions.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
              <FieldError message={visibleErrors.description} />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Category
              </span>
              <input
                type="text"
                list="quick-category-suggestions"
                value={values.category}
                onChange={(event) => updateCategory(event.target.value)}
                className={inputClass}
              />
              <datalist id="quick-category-suggestions">
                {categories.map((option) => (
                  <option key={option.name} value={option.name}>
                    {option.bucket}
                  </option>
                ))}
              </datalist>
              <FieldError message={visibleErrors.category} />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Bucket
              </span>
              <input
                type="text"
                list="quick-bucket-suggestions"
                value={values.bucket}
                onChange={(event) => update("bucket", event.target.value)}
                className={inputClass}
              />
              <datalist id="quick-bucket-suggestions">
                {buckets.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
              <FieldError message={visibleErrors.bucket} />
            </label>
          </div>

          <ContextPicker
            contexts={contexts}
            selectedIds={values.contextIds}
            onToggle={toggleContext}
          />

          <div className="space-y-4 border-t border-zinc-200 pt-4">
            <label className="flex items-start gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm">
              <input
                type="checkbox"
                checked={values.reimbursementMode !== "none"}
                onChange={(event) =>
                  event.target.checked
                    ? enableReimbursement()
                    : disableReimbursement()
                }
                className="mt-0.5 h-4 w-4 accent-zinc-900"
              />
              <span>
                <span className="block font-medium text-zinc-800">
                  {values.entryType === "spending"
                    ? "This purchase is reimbursable"
                    : "This income is a reimbursement"}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-500">
                  Linked amounts stay in cash flow but are removed from personal
                  totals.
                </span>
              </span>
            </label>
            <FieldError message={visibleErrors.reimbursementMode} />

            {values.reimbursementMode !== "none" ? (
              <div className="space-y-4 rounded-md border border-sky-200 bg-sky-50/60 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-zinc-700">
                      {values.entryType === "spending"
                        ? "Reimbursable amount"
                        : "Repayment amount"}
                    </span>
                    <AmountInput
                      value={values.reimbursementAmount}
                      onChange={(next) => update("reimbursementAmount", next)}
                    />
                    <FieldError
                      message={visibleErrors.reimbursementAmount}
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-zinc-700">
                      Reimbursement case
                    </span>
                    <select
                      value={values.reimbursementCaseId}
                      onChange={(event) =>
                        update("reimbursementCaseId", event.target.value)
                      }
                      className={inputClass}
                    >
                      <option value="">Choose a case</option>
                      {reimbursementCases.map((reimbursementCase) => (
                        <option
                          key={reimbursementCase.id}
                          value={reimbursementCase.id}
                        >
                          {reimbursementCase.person}
                          {reimbursementCase.description
                            ? ` — ${reimbursementCase.description}`
                            : ""}
                          {` (${formatCurrency(reimbursementCase.balance)} owed)`}
                        </option>
                      ))}
                      {values.entryType === "spending" ? (
                        <option value="new">Create a new case…</option>
                      ) : null}
                    </select>
                    <FieldError
                      message={visibleErrors.reimbursementCaseId}
                    />
                  </label>
                </div>

                {values.entryType === "income" &&
                reimbursementCases.length === 0 ? (
                  <p className="text-xs text-amber-900">
                    Create a reimbursement case first, then return to this
                    transaction.
                  </p>
                ) : null}

                {values.reimbursementCaseId === "new" ? (
                  <div className="grid gap-4 border-t border-sky-200 pt-4 sm:grid-cols-2">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-zinc-700">
                        Person or label
                      </span>
                      <input
                        type="text"
                        maxLength={120}
                        value={values.reimbursementPerson}
                        onChange={(event) =>
                          update("reimbursementPerson", event.target.value)
                        }
                        className={inputClass}
                      />
                      <FieldError
                        message={visibleErrors.reimbursementPerson}
                      />
                    </label>

                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-zinc-700">
                        Case description
                      </span>
                      <input
                        type="text"
                        maxLength={240}
                        value={values.reimbursementCaseDescription}
                        onChange={(event) =>
                          update(
                            "reimbursementCaseDescription",
                            event.target.value,
                          )
                        }
                        className={inputClass}
                      />
                    </label>

                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-zinc-700">
                        Due date <span className="font-normal">(optional)</span>
                      </span>
                      <input
                        type="date"
                        value={values.reimbursementDueDate}
                        onChange={(event) =>
                          update("reimbursementDueDate", event.target.value)
                        }
                        className={inputClass}
                      />
                    </label>

                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-zinc-700">
                        Notes <span className="font-normal">(optional)</span>
                      </span>
                      <input
                        type="text"
                        maxLength={1000}
                        value={values.reimbursementNotes}
                        onChange={(event) =>
                          update("reimbursementNotes", event.target.value)
                        }
                        className={inputClass}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {values.entryType === "spending" ? (
            <div className="border-t border-zinc-200 pt-4">
              <DebtPaymentPanel
                values={values}
                debtCases={debtCases}
                onEnable={enableDebtPayment}
                onDisable={disableDebtPayment}
                onAmount={(value) => update("debtPaymentAmount", value)}
                onCase={(value) => update("debtCaseId", value)}
                errors={visibleErrors}
              />
            </div>
          ) : null}
        </section>

        <div className="flex flex-wrap justify-end gap-2">
          {mode === "create" ? (
            <button
              type="submit"
              name="intent"
              value="another"
              disabled={submitting}
              className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {submittingIntent === "another"
                ? "Adding…"
                : "Add & enter another"}
            </button>
          ) : null}
          <button
            ref={finishButtonRef}
            type="submit"
            name="intent"
            value="finish"
            disabled={submitting}
            className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {mode === "edit"
              ? submittingIntent === "finish"
                ? "Saving…"
                : "Save changes"
              : submittingIntent === "finish"
                ? "Adding…"
                : "Add transaction"}
          </button>
          {mode === "create" ? (
            <p className="w-full text-right text-xs text-zinc-500">
              Add another keeps the date {values.date} and transaction type.
            </p>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <form
      method="POST"
      action={action}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className={`mx-auto space-y-6 ${
        entryLayout === "quick" ? "max-w-3xl" : "max-w-xl"
      }`}
    >
      {/* Values are submitted through hidden fields so the payload matches the
          original form regardless of which step is visible. */}
      <input type="hidden" name="date" value={values.date} />
      <input type="hidden" name="description" value={values.description} />
      <input type="hidden" name="category" value={values.category} />
      <input type="hidden" name="bucket" value={values.bucket} />
      <input type="hidden" name="entryType" value={values.entryType} />
      <input type="hidden" name="amount" value={values.amount} />
      {values.contextIds.map((contextId) => (
        <input key={contextId} type="hidden" name="contextId" value={contextId} />
      ))}
      <input
        type="hidden"
        name="reimbursementMode"
        value={values.reimbursementMode}
      />
      <input
        type="hidden"
        name="reimbursementAmount"
        value={values.reimbursementAmount}
      />
      <input
        type="hidden"
        name="reimbursementCaseId"
        value={values.reimbursementCaseId}
      />
      <input
        type="hidden"
        name="reimbursementPerson"
        value={values.reimbursementPerson}
      />
      <input
        type="hidden"
        name="reimbursementCaseDescription"
        value={values.reimbursementCaseDescription}
      />
      <input
        type="hidden"
        name="reimbursementDueDate"
        value={values.reimbursementDueDate}
      />
      <input
        type="hidden"
        name="reimbursementNotes"
        value={values.reimbursementNotes}
      />
      <input type="hidden" name="debtPaymentMode" value={values.debtPaymentMode} />
      <input type="hidden" name="debtPaymentAmount" value={values.debtPaymentAmount} />
      <input type="hidden" name="debtCaseId" value={values.debtCaseId} />

      <BaseCurrencyNote />
      {errorBanner ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {errorBanner}
        </p>
      ) : null}
      {successMessage ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {successMessage}
        </p>
      ) : null}
      {duplicateWarning ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Possible duplicate</p>
          <p className="mt-0.5">{duplicateWarning}</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={confirmDuplicateSave}
              disabled={submitting}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {submitting ? "Saving…" : "Save anyway"}
            </button>
            <button
              type="button"
              onClick={() => setDuplicateWarning(null)}
              disabled={submitting}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50"
            >
              Keep editing
            </button>
          </div>
        </div>
      ) : null}

      <div
        className="grid grid-cols-2 gap-1 rounded-md border border-zinc-200 bg-zinc-100 p-1"
        aria-label="Entry form layout"
      >
        <button
          type="button"
          aria-pressed={entryLayout === "guided"}
          onClick={() => changeEntryLayout("guided")}
          className={
            entryLayout === "guided"
              ? "rounded bg-white px-3 py-2 text-sm font-medium text-zinc-900 shadow-sm"
              : "rounded px-3 py-2 text-sm text-zinc-600 hover:bg-white/60"
          }
        >
          {LAYOUT_LABELS[mode].guided}
        </button>
        <button
          type="button"
          aria-pressed={entryLayout === "quick"}
          onClick={() => changeEntryLayout("quick")}
          className={
            entryLayout === "quick"
              ? "rounded bg-white px-3 py-2 text-sm font-medium text-zinc-900 shadow-sm"
              : "rounded px-3 py-2 text-sm text-zinc-600 hover:bg-white/60"
          }
        >
          {LAYOUT_LABELS[mode].quick}
        </button>
      </div>

      {entryLayout === "quick" ? (
        renderQuickEntry()
      ) : (
        <>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span>
            Step {step + 1} of {STEPS.length}
          </span>
          <span className="font-medium text-zinc-700">{current.title}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
          <div
            className="h-full rounded-full bg-zinc-900 transition-all"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="min-h-40 rounded-md border border-zinc-200 bg-white p-6">
        <div key={step} ref={stepRef} className="step-content">
          {current.id === "type" ? (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium text-zinc-700">
                What are you logging?
              </legend>
              <div className="grid grid-cols-2 gap-3">
                {(["spending", "income"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    data-autofocus={values.entryType === type ? "" : undefined}
                    onClick={() => updateEntryType(type)}
                    className={
                      values.entryType === type
                        ? "rounded-md border-2 border-zinc-900 bg-zinc-900 px-4 py-6 text-center text-white"
                        : "rounded-md border border-zinc-300 px-4 py-6 text-center text-zinc-700 hover:border-zinc-400"
                    }
                  >
                    <span className="block text-base font-medium capitalize">
                      {type}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {current.id === "reimbursement" ? (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium text-zinc-700">
                  {values.entryType === "spending"
                    ? "Is any of this purchase reimbursable?"
                    : "Is this income a reimbursement?"}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Reimbursements stay in cash flow but are removed from personal
                  spending and income totals.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  data-autofocus={
                    values.reimbursementMode === "none" ? "" : undefined
                  }
                  onClick={disableReimbursement}
                  className={
                    values.reimbursementMode === "none"
                      ? "rounded-md border-2 border-zinc-900 bg-zinc-900 px-3 py-3 text-sm font-medium text-white"
                      : "rounded-md border border-zinc-300 px-3 py-3 text-sm text-zinc-700"
                  }
                >
                  No
                </button>
                <button
                  type="button"
                  data-autofocus={
                    values.reimbursementMode !== "none" ? "" : undefined
                  }
                  onClick={enableReimbursement}
                  className={
                    values.reimbursementMode !== "none"
                      ? "rounded-md border-2 border-zinc-900 bg-zinc-900 px-3 py-3 text-sm font-medium text-white"
                      : "rounded-md border border-zinc-300 px-3 py-3 text-sm text-zinc-700"
                  }
                >
                  Yes
                </button>
              </div>

              {values.reimbursementMode !== "none" ? (
                <div className="space-y-4 rounded-md border border-zinc-200 bg-zinc-50 p-4">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-zinc-700">
                      {values.entryType === "spending"
                        ? "Reimbursable amount"
                        : "Repayment amount"}
                    </span>
                    <AmountInput
                      value={values.reimbursementAmount}
                      onChange={(next) => update("reimbursementAmount", next)}
                    />
                    <span className="mt-1 block text-xs text-zinc-500">
                      May be less than the {formatCurrency(values.amount || 0)}
                      transaction total.
                    </span>
                  </label>

                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-zinc-700">
                      Reimbursement case
                    </span>
                    <select
                      value={values.reimbursementCaseId}
                      onChange={(event) =>
                        update("reimbursementCaseId", event.target.value)
                      }
                      className={inputClass}
                    >
                      <option value="">Choose a case</option>
                      {reimbursementCases.map((reimbursementCase) => (
                        <option
                          key={reimbursementCase.id}
                          value={reimbursementCase.id}
                        >
                          {reimbursementCase.person}
                          {reimbursementCase.description
                            ? ` — ${reimbursementCase.description}`
                            : ""}
                          {` (${formatCurrency(reimbursementCase.balance)} owed)`}
                        </option>
                      ))}
                      {values.entryType === "spending" ? (
                        <option value="new">Create a new case…</option>
                      ) : null}
                    </select>
                  </label>

                  {values.entryType === "income" &&
                  reimbursementCases.length === 0 ? (
                    <p className="text-xs text-amber-900">
                      Create a reimbursement case first, then return to this
                      transaction.
                    </p>
                  ) : null}

                  {values.reimbursementCaseId === "new" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-zinc-700">
                          Person or label
                        </span>
                        <input
                          type="text"
                          maxLength={120}
                          value={values.reimbursementPerson}
                          onChange={(event) =>
                            update("reimbursementPerson", event.target.value)
                          }
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-zinc-700">
                          Case description
                        </span>
                        <input
                          type="text"
                          maxLength={240}
                          value={values.reimbursementCaseDescription}
                          onChange={(event) =>
                            update(
                              "reimbursementCaseDescription",
                              event.target.value,
                            )
                          }
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-zinc-700">
                          Due date <span className="font-normal">(optional)</span>
                        </span>
                        <input
                          type="date"
                          value={values.reimbursementDueDate}
                          onChange={(event) =>
                            update("reimbursementDueDate", event.target.value)
                          }
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-zinc-700">
                          Notes <span className="font-normal">(optional)</span>
                        </span>
                        <input
                          type="text"
                          maxLength={1000}
                          value={values.reimbursementNotes}
                          onChange={(event) =>
                            update("reimbursementNotes", event.target.value)
                          }
                          className={inputClass}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {current.id === "reimbursement" && values.entryType === "spending" ? (
            <div className="mt-5 border-t border-zinc-200 pt-5">
              <DebtPaymentPanel
                values={values}
                debtCases={debtCases}
                onEnable={enableDebtPayment}
                onDisable={disableDebtPayment}
                onAmount={(value) => update("debtPaymentAmount", value)}
                onCase={(value) => update("debtCaseId", value)}
                errors={showError ? errors : {}}
              />
            </div>
          ) : null}

          {current.id === "amount" ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Amount</span>
              <AmountInput
                value={values.amount}
                onChange={updateTransactionAmount}
                placeholder="0.00"
                size="lg"
                autofocus
              />
            </label>
          ) : null}

          {current.id === "date" ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Date</span>
              <input
                data-autofocus
                type="date"
                value={values.date}
                onChange={(e) => update("date", e.target.value)}
                className={inputClass}
              />
            </label>
          ) : null}

          {current.id === "category" ? (
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-zinc-700">
                  Category
                </span>
                <input
                  data-autofocus
                  type="text"
                  list="category-suggestions"
                  value={values.category}
                  onChange={(e) => updateCategory(e.target.value)}
                  className={inputClass}
                />
                <datalist id="category-suggestions">
                  {categories.map((option) => (
                    <option key={option.name} value={option.name}>
                      {option.bucket}
                    </option>
                  ))}
                </datalist>
                <span className="mt-1 block text-xs text-zinc-500">
                  Choosing a managed category fills its canonical bucket.
                </span>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-zinc-700">
                  Bucket
                </span>
                <input
                  type="text"
                  list="bucket-suggestions"
                  value={values.bucket}
                  onChange={(e) => update("bucket", e.target.value)}
                  className={inputClass}
                />
                <datalist id="bucket-suggestions">
                  {buckets.map((value) => (
                    <option key={value} value={value} />
                  ))}
                </datalist>
              </label>
            </div>
          ) : null}

          {current.id === "description" ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Description{" "}
                <span className="font-normal text-zinc-500">(optional)</span>
              </span>
              <input
                data-autofocus
                type="text"
                list="description-suggestions"
                value={values.description}
                onChange={(e) => update("description", e.target.value)}
                className={inputClass}
              />
              <datalist id="description-suggestions">
                {descriptions.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
          ) : null}

          {current.id === "contexts" ? (
            <ContextPicker
              contexts={contexts}
              selectedIds={values.contextIds}
              onToggle={toggleContext}
              autofocus
            />
          ) : null}

          {current.id === "review" ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-600">
                Review your entry, then confirm — or edit any field.
              </p>
              <dl className="divide-y divide-zinc-100 rounded-md border border-zinc-200">
                <ReviewRow label="Date" onEdit={() => goTo(0)}>
                  {values.date}
                </ReviewRow>
                <ReviewRow label="Amount" onEdit={() => goTo(1)}>
                  <span className="tabular-nums">
                    {/^\d+(\.\d{1,2})?$/.test(values.amount.trim())
                      ? formatCurrency(values.amount)
                      : "—"}
                  </span>
                </ReviewRow>
                <ReviewRow label="Type" onEdit={() => goTo(2)}>
                  <span className="capitalize">{values.entryType}</span>
                </ReviewRow>
                <ReviewRow label="Reimbursement" onEdit={() => goTo(3)}>
                  {values.reimbursementMode === "none" ? (
                    "No"
                  ) : (
                    <span>
                      {formatCurrency(values.reimbursementAmount || 0)} ·{" "}
                      {values.reimbursementCaseId === "new"
                        ? values.reimbursementPerson || "New case"
                        : selectedReimbursementCase?.person || "Selected case"}
                    </span>
                  )}
                </ReviewRow>
                <ReviewRow label="Debt repayment" onEdit={() => goTo(3)}>
                  {values.debtPaymentMode === "payment"
                    ? `${formatCurrency(values.debtPaymentAmount || 0)} · ${selectedDebtCase?.creditor ?? "Selected debt"}`
                    : "No"}
                </ReviewRow>
                <ReviewRow label="Category" onEdit={() => goTo(4)}>
                  {values.category || "—"}
                </ReviewRow>
                <ReviewRow label="Bucket" onEdit={() => goTo(4)}>
                  {values.bucket || "—"}
                </ReviewRow>
                <ReviewRow label="Contexts" onEdit={() => goTo(5)}>
                  {values.contextIds.length > 0
                    ? contexts
                        .filter((context) =>
                          values.contextIds.includes(String(context.id)),
                        )
                        .map((context) => context.name)
                        .join(", ")
                    : "None"}
                </ReviewRow>
                <ReviewRow label="Description" onEdit={() => goTo(6)}>
                  {values.description || "—"}
                </ReviewRow>
              </dl>
            </div>
          ) : null}

          {showError && stepError ? (
            <p className="mt-3 text-sm text-red-800">{stepError}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => goTo(step - 1)}
          disabled={step === 0 || submitting}
          className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Back
        </button>

        {isLast ? (
          <div className="flex flex-wrap justify-end gap-2">
            {mode === "create" ? (
              <button
                type="submit"
                name="intent"
                value="another"
                disabled={submitting}
                className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
              >
                {submittingIntent === "another"
                  ? "Adding…"
                  : "Confirm & add another"}
              </button>
            ) : null}
            <button
              ref={finishButtonRef}
              type="submit"
              name="intent"
              value="finish"
              disabled={submitting}
              className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {submittingIntent === "finish"
                ? mode === "edit"
                  ? "Saving…"
                  : "Adding…"
                : mode === "edit"
                  ? "Confirm changes"
                  : "Confirm & add"}
            </button>
            {mode === "create" ? (
              <p className="w-full text-right text-xs text-zinc-500">
                Add another keeps the date {values.date} for the next
                transaction.
              </p>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="min-h-11 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Next
          </button>
        )}
      </div>
        </>
      )}
    </form>
  );
}

function DebtPaymentPanel({
  values,
  debtCases,
  onEnable,
  onDisable,
  onAmount,
  onCase,
  errors,
}: {
  values: Values;
  debtCases: SuggestionProps["debtCases"];
  onEnable: () => void;
  onDisable: () => void;
  onAmount: (value: string) => void;
  onCase: (value: string) => void;
  errors: Partial<Record<keyof Values, string>>;
}) {
  // Everything in the entry form — typed amounts and the case balances they are
  // measured against — stays in the stored currency.
  const formatCurrency = useBaseCurrencyFormatter();
  const enabled = values.debtPaymentMode === "payment";
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-3 rounded-md border border-rose-200 bg-rose-50/50 p-3 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => (event.target.checked ? onEnable() : onDisable())}
          className="mt-0.5 h-4 w-4 accent-rose-800"
        />
        <span>
          <span className="block font-medium text-zinc-800">This spending repays a personal debt</span>
          <span className="mt-0.5 block text-xs text-zinc-500">
            This reduces what you owe someone. It remains ordinary personal spending.
          </span>
        </span>
      </label>
      {enabled ? (
        <div className="grid gap-3 rounded-md border border-rose-200 bg-white p-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-zinc-700">Personal debt</span>
            <select value={values.debtCaseId} onChange={(event) => onCase(event.target.value)} className={inputClass}>
              <option value="">Choose a debt</option>
              {debtCases.map((debtCase) => (
                <option key={debtCase.id} value={debtCase.id}>
                  {debtCase.creditor}{debtCase.description ? ` — ${debtCase.description}` : ""} ({formatCurrency(debtCase.balance)} owed)
                </option>
              ))}
            </select>
            <FieldError message={errors.debtCaseId} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-zinc-700">Amount applied</span>
            <input type="text" inputMode="decimal" value={values.debtPaymentAmount} onChange={(event) => onAmount(event.target.value)} className={inputClass} />
            <FieldError message={errors.debtPaymentAmount ?? errors.debtPaymentMode} />
          </label>
          {debtCases.length === 0 ? (
            <p className="text-xs text-amber-800 sm:col-span-2">
              Create a debt in Debts I owe, then return to this transaction.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ContextPicker({
  contexts,
  selectedIds,
  onToggle,
  autofocus = false,
}: {
  contexts: ContextOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  autofocus?: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-zinc-700">
        Contexts <span className="font-normal text-zinc-500">(optional)</span>
      </legend>
      <p className="text-xs text-zinc-500">
        Tag why this happened without replacing what you bought. Choose any that apply.
      </p>
      {contexts.length === 0 ? (
        <p className="rounded-md border border-dashed border-zinc-300 px-3 py-2 text-sm text-zinc-500">
          No contexts yet. Create them in Settings.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {contexts.map((context, index) => {
            const id = String(context.id);
            const selected = selectedIds.includes(id);
            return (
              <label
                key={context.id}
                className={`cursor-pointer rounded-md border px-3 py-2 text-sm transition ${
                  selected
                    ? "border-sky-300 bg-sky-50 text-sky-900"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                } ${context.archived && !selected ? "cursor-not-allowed opacity-50" : ""}`}
              >
                <input
                  data-autofocus={autofocus && index === 0 ? true : undefined}
                  type="checkbox"
                  checked={selected}
                  disabled={context.archived && !selected}
                  onChange={() => onToggle(id)}
                  className="mr-2 accent-sky-700"
                />
                {context.name}
                {context.archived ? " (archived)" : ""}
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

// Amount fields take a bare number in the *stored* currency, with that
// currency's symbol shown beside the field. The symbol comes from the currency
// settings — never a literal glyph. When a different display currency is
// configured the field stays on the stored currency (so what you type is what
// is saved) and a converted preview sits underneath.
function AmountInput({
  value,
  onChange,
  size = "md",
  placeholder,
  autofocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  size?: "md" | "lg";
  placeholder?: string;
  autofocus?: boolean;
}) {
  const symbol = useBaseCurrencySymbol();
  const large = size === "lg";
  return (
    <div>
      <div className="flex items-center rounded-md border border-zinc-300 bg-white focus-within:border-zinc-500">
        <span
          className={`shrink-0 text-zinc-400 ${
            large ? "py-3 pl-4 pr-2 text-2xl" : "py-2 pl-3 pr-1.5"
          }`}
        >
          {symbol}
        </span>
        <input
          data-autofocus={autofocus ? "" : undefined}
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`w-full min-w-0 flex-1 rounded-r-md bg-transparent pr-3 text-zinc-900 outline-none ${
            large ? "py-3 text-2xl tabular-nums" : "py-2"
          }`}
        />
      </div>
      <ConvertedAmountHint amount={value} />
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <span className="mt-1 block text-xs text-red-700">{message}</span>
  ) : null;
}

function ReviewRow({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-3 py-2 text-sm">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="flex items-center gap-3 text-zinc-900">
        <span>{children}</span>
        <button
          type="button"
          onClick={onEdit}
          className="text-xs text-zinc-500 underline hover:text-zinc-900"
        >
          Edit
        </button>
      </dd>
    </div>
  );
}
