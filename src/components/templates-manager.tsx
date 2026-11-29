"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCurrencyFormatter } from "@/components/currency-provider";
import { BaseCurrencyNote } from "@/components/base-currency-note";
import {
  FREQUENCIES,
  FREQUENCY_LABELS,
  type Frequency,
} from "@/lib/template-schedule";
import type { TemplateWithDue } from "@/lib/templates";
import type { ContextOption } from "@/lib/contexts";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-500";

type FormState = {
  name: string;
  description: string;
  entryType: "income" | "spending";
  amount: string;
  category: string;
  bucket: string;
  frequency: Frequency;
  anchorDate: string;
  contextIds: number[];
};

function emptyForm(today: string): FormState {
  return {
    name: "",
    description: "",
    entryType: "spending",
    amount: "",
    category: "",
    bucket: "",
    frequency: "none",
    anchorDate: today,
    contextIds: [],
  };
}

function scheduleSummary(template: TemplateWithDue) {
  if (template.frequency === "none") return "Manual";
  return `${FREQUENCY_LABELS[template.frequency]} from ${template.anchorDate}`;
}

export function TemplatesManager({
  templates,
  categories,
  buckets,
  today,
  contexts,
}: {
  templates: TemplateWithDue[];
  categories: { name: string; bucket: string }[];
  buckets: string[];
  today: string;
  contexts: ContextOption[];
}) {
  const router = useRouter();
  const formatCurrency = useCurrencyFormatter();
  const [form, setForm] = useState<FormState>(() => emptyForm(today));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const due = templates.filter((t) => t.dueDates.length > 0);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === "category") {
        const canonical = categories.find((c) => c.name === value);
        if (canonical) next.bucket = canonical.bucket;
      }
      return next;
    });
  }

  function resetForm() {
    setForm(emptyForm(today));
    setEditingId(null);
  }

  async function post(body: FormData, successMessage?: string) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        posted?: number;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not complete the action.");
        return null;
      }
      if (successMessage) setMessage(successMessage);
      router.refresh();
      return data;
    } catch {
      setError("Something went wrong. Please try again.");
      return null;
    } finally {
      setPending(false);
    }
  }

  async function save() {
    const body = new FormData();
    body.set("intent", "save");
    if (editingId != null) body.set("id", String(editingId));
    body.set("name", form.name);
    body.set("description", form.description);
    body.set("entryType", form.entryType);
    body.set("amount", form.amount);
    body.set("category", form.category);
    body.set("bucket", form.bucket);
    body.set("frequency", form.frequency);
    if (form.frequency !== "none") body.set("anchorDate", form.anchorDate);
    form.contextIds.forEach((contextId) =>
      body.append("contextId", String(contextId)),
    );
    const result = await post(
      body,
      editingId != null ? "Template updated." : "Template created.",
    );
    if (result) resetForm();
  }

  function editTemplate(template: TemplateWithDue) {
    setEditingId(template.id);
    setForm({
      name: template.name,
      description: template.description,
      entryType: template.entryType,
      amount: template.amount,
      category: template.category,
      bucket: template.bucket,
      frequency: template.frequency,
      anchorDate: template.anchorDate ?? today,
      contextIds: template.contextIds,
    });
    setError(null);
    setMessage(null);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(template: TemplateWithDue) {
    if (!window.confirm(`Delete the template "${template.name}"?`)) return;
    const body = new FormData();
    body.set("intent", "delete");
    body.set("id", String(template.id));
    await post(body, "Template deleted.");
    if (editingId === template.id) resetForm();
  }

  async function postDue(template: TemplateWithDue) {
    const preview = template.dueDates.slice(0, 6).join(", ");
    const more =
      template.dueDates.length > 6
        ? `, +${template.dueDates.length - 6} more`
        : "";
    if (
      !window.confirm(
        `Post ${template.dueDates.length} transaction${
          template.dueDates.length === 1 ? "" : "s"
        } for "${template.name}" (${formatCurrency(template.amount)} each) dated ${preview}${more}?`,
      )
    ) {
      return;
    }
    const body = new FormData();
    body.set("intent", "post");
    body.set("id", String(template.id));
    await post(
      body,
      `Posted ${template.dueDates.length} transaction${
        template.dueDates.length === 1 ? "" : "s"
      }.`,
    );
  }

  return (
    <div className="space-y-8">
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      {due.length > 0 ? (
        <section className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">
            Ready to post ({due.length})
          </h2>
          <ul className="space-y-2">
            {due.map((template) => (
              <li
                key={template.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-white p-3"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-zinc-900">{template.name}</p>
                  <p className="text-zinc-600">
                    {template.dueDates.length} due ·{" "}
                    {formatCurrency(template.amount)} each ·{" "}
                    {template.dueDates.slice(0, 4).join(", ")}
                    {template.dueDates.length > 4
                      ? `, +${template.dueDates.length - 4} more`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void postDue(template)}
                  disabled={pending}
                  className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  Post {template.dueDates.length}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-4 rounded-md border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">
          {editingId != null ? "Edit template" : "New template"}
        </h2>
        <BaseCurrencyNote />
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-zinc-600">Template name</span>
            <input
              type="text"
              value={form.name}
              maxLength={120}
              placeholder="e.g. Rent, Netflix, Paycheck"
              onChange={(e) => set("name", e.target.value)}
              className={inputClass}
            />
          </label>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm text-zinc-600">
              Contexts <span className="text-zinc-500">(optional)</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {contexts.map((context) => {
                const selected = form.contextIds.includes(context.id);
                return (
                  <label
                    key={context.id}
                    className={`rounded-md border px-2 py-1.5 text-sm ${
                      selected
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700"
                    } ${context.archived && !selected ? "opacity-50" : ""}`}
                  >
                    <input
                      type="checkbox"
                      className="mr-2 accent-amber-700"
                      checked={selected}
                      disabled={context.archived && !selected}
                      onChange={() =>
                        set(
                          "contextIds",
                          selected
                            ? form.contextIds.filter((id) => id !== context.id)
                            : [...form.contextIds, context.id],
                        )
                      }
                    />
                    {context.name}{context.archived ? " (archived)" : ""}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">Type</span>
            <select
              value={form.entryType}
              onChange={(e) =>
                set("entryType", e.target.value as FormState["entryType"])
              }
              className={inputClass}
            >
              <option value="spending">Spending</option>
              <option value="income">Income</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">Amount</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={form.amount}
              onChange={(e) => set("amount", e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">Category</span>
            <input
              type="text"
              list="template-category-options"
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">Bucket</span>
            <input
              type="text"
              list="template-bucket-options"
              value={form.bucket}
              onChange={(e) => set("bucket", e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-zinc-600">
              Description <span className="font-normal">(optional)</span>
            </span>
            <input
              type="text"
              value={form.description}
              maxLength={500}
              onChange={(e) => set("description", e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">Schedule</span>
            <select
              value={form.frequency}
              onChange={(e) => set("frequency", e.target.value as Frequency)}
              className={inputClass}
            >
              {FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {FREQUENCY_LABELS[freq]}
                </option>
              ))}
            </select>
          </label>
          {form.frequency !== "none" ? (
            <label className="text-sm">
              <span className="mb-1 block text-zinc-600">Starts on</span>
              <input
                type="date"
                value={form.anchorDate}
                onChange={(e) => set("anchorDate", e.target.value)}
                className={inputClass}
              />
            </label>
          ) : null}

          <datalist id="template-category-options">
            {categories.map((c) => (
              <option key={c.name} value={c.name} />
            ))}
          </datalist>
          <datalist id="template-bucket-options">
            {buckets.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>

          <div className="flex items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={pending}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {editingId != null ? "Save changes" : "Create template"}
            </button>
            {editingId != null ? (
              <button
                type="button"
                onClick={resetForm}
                disabled={pending}
                className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
        {form.frequency !== "none" ? (
          <p className="text-xs text-zinc-500">
            Scheduled templates don&apos;t post automatically — due occurrences
            appear above for you to review and confirm.
          </p>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-900">
          Your templates ({templates.length})
        </h2>
        {templates.length === 0 ? (
          <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
            No templates yet. Create one above to reuse a common transaction.
          </p>
        ) : (
          <ul className="space-y-2">
            {templates.map((template) => (
              <li
                key={template.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white p-3"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-zinc-900">
                    {template.name}
                    {template.dueDates.length > 0 ? (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                        {template.dueDates.length} due
                      </span>
                    ) : null}
                  </p>
                  <p className="text-zinc-600">
                    <span className="capitalize">{template.entryType}</span> ·{" "}
                    {formatCurrency(template.amount)} · {template.category} /{" "}
                    {template.bucket} · {scheduleSummary(template)}
                    {template.lastPostedDate
                      ? ` · last posted ${template.lastPostedDate}`
                      : ""}
                    {template.contextNames.length > 0
                      ? ` · ${template.contextNames.join(", ")}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/transactions/new?templateId=${template.id}`}
                    className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Use now
                  </Link>
                  <button
                    type="button"
                    onClick={() => editTemplate(template)}
                    className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(template)}
                    disabled={pending}
                    className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
