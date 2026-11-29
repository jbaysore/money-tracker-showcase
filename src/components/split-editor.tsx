"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBaseCurrencyFormatter } from "@/components/currency-provider";
import { BaseCurrencyNote } from "@/components/base-currency-note";

type Part = {
  description: string;
  category: string;
  bucket: string;
  amount: string;
};

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-500";

function toCents(value: string) {
  return /^\d+(\.\d{1,2})?$/.test(value.trim()) ? Math.round(Number(value) * 100) : 0;
}

export function SplitEditor({
  replaceIds,
  splitGroupId,
  totalCents,
  date,
  initialParts,
  categories,
  buckets,
}: {
  replaceIds: number[];
  splitGroupId: string | null;
  totalCents: number;
  date: string;
  initialParts: Part[];
  categories: { name: string; bucket: string }[];
  buckets: string[];
}) {
  const router = useRouter();
  // Parts must sum to the stored total, so this screen works in the stored
  // currency end to end rather than the display currency.
  const formatCurrency = useBaseCurrencyFormatter();
  const [parts, setParts] = useState<Part[]>(initialParts);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allocatedCents = parts.reduce((sum, part) => sum + toCents(part.amount), 0);
  const remainingCents = totalCents - allocatedCents;

  const allPartsValid = parts.every(
    (part) =>
      part.category.trim() &&
      part.bucket.trim() &&
      /^\d+(\.\d{1,2})?$/.test(part.amount.trim()) &&
      Number(part.amount) > 0,
  );
  const canSave =
    parts.length >= 2 && remainingCents === 0 && allPartsValid && !submitting;

  function updatePart(index: number, patch: Partial<Part>) {
    setParts((current) =>
      current.map((part, i) => {
        if (i !== index) return part;
        const next = { ...part, ...patch };
        // Selecting a managed category fills its canonical bucket.
        if (patch.category !== undefined) {
          const canonical = categories.find((c) => c.name === patch.category);
          if (canonical) next.bucket = canonical.bucket;
        }
        return next;
      }),
    );
  }

  function addPart() {
    // Seed the new part's amount with whatever is left to allocate.
    const seed =
      remainingCents > 0 ? (remainingCents / 100).toFixed(2) : "";
    setParts((current) => [
      ...current,
      { description: "", category: "", bucket: "", amount: seed },
    ]);
  }

  function removePart(index: number) {
    setParts((current) => current.filter((_, i) => i !== index));
  }

  async function save() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/transactions/split", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          replaceIds,
          splitGroupId: splitGroupId ?? undefined,
          parts: parts.map((part) => ({
            description: part.description,
            category: part.category,
            bucket: part.bucket,
            amount: part.amount,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save the split.");
        return;
      }
      router.push("/transactions");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const remainingLabel =
    remainingCents === 0
      ? "Fully allocated"
      : remainingCents > 0
        ? `${formatCurrency(remainingCents / 100)} left to allocate`
        : `${formatCurrency(-remainingCents / 100)} over the total`;

  return (
    <div className="space-y-4">
      <BaseCurrencyNote />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white p-4">
        <div>
          <p className="text-sm text-zinc-500">Purchase total ({date})</p>
          <p className="text-2xl font-semibold tabular-nums text-zinc-900">
            {formatCurrency(totalCents / 100)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-zinc-500">Allocated</p>
          <p className="text-lg font-medium tabular-nums text-zinc-900">
            {formatCurrency(allocatedCents / 100)}
          </p>
          <p
            className={`text-sm ${
              remainingCents === 0
                ? "text-emerald-700"
                : "text-amber-700"
            }`}
          >
            {remainingLabel}
          </p>
        </div>
      </div>

      <datalist id="split-category-options">
        {categories.map((option) => (
          <option key={option.name} value={option.name} />
        ))}
      </datalist>
      <datalist id="split-bucket-options">
        {buckets.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>

      <ul className="space-y-3">
        {parts.map((part, index) => (
          <li
            key={index}
            className="grid gap-2 rounded-md border border-zinc-200 bg-white p-3 sm:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] sm:items-end"
          >
            <label className="text-sm">
              <span className="mb-1 block text-zinc-600">
                Description <span className="font-normal">(optional)</span>
              </span>
              <input
                type="text"
                value={part.description}
                maxLength={500}
                onChange={(event) =>
                  updatePart(index, { description: event.target.value })
                }
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-zinc-600">Category</span>
              <input
                type="text"
                list="split-category-options"
                value={part.category}
                onChange={(event) =>
                  updatePart(index, { category: event.target.value })
                }
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-zinc-600">Bucket</span>
              <input
                type="text"
                list="split-bucket-options"
                value={part.bucket}
                onChange={(event) =>
                  updatePart(index, { bucket: event.target.value })
                }
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-zinc-600">Amount</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={part.amount}
                onChange={(event) =>
                  updatePart(index, { amount: event.target.value })
                }
                className={`${inputClass} tabular-nums`}
              />
            </label>
            <button
              type="button"
              onClick={() => removePart(index)}
              disabled={parts.length <= 2}
              title={
                parts.length <= 2
                  ? "A split needs at least two parts"
                  : "Remove this part"
              }
              className="justify-self-start rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 sm:justify-self-auto"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={addPart}
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          + Add part
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!canSave}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          title={
            remainingCents !== 0
              ? "Parts must add up to the purchase total"
              : undefined
          }
        >
          {submitting ? "Saving…" : "Save split"}
        </button>
      </div>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
