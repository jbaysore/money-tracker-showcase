"use client";

import { useEffect, useRef, useState } from "react";

type Fields = { description: string; category: string; bucket: string };
type Field = keyof Fields;

const FIELD_LABEL: Record<Field, string> = {
  description: "description",
  category: "category",
  bucket: "bucket",
};

// Renders the Description / Category / Bucket cells for one transaction row and
// lets each be edited in place. Category and bucket edits can shift each other
// (the server applies the category's canonical bucket), so all three cells are
// owned here and refreshed together from the save response.
export function EditableTransactionCells({
  id,
  description,
  category,
  bucket,
  categoryOptions,
  bucketOptions,
}: {
  id: number;
  description: string;
  category: string;
  bucket: string;
  categoryOptions: string[];
  bucketOptions: string[];
}) {
  const [values, setValues] = useState<Fields>({
    description,
    category,
    bucket,
  });
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelledRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // The caller keys this component on its field values, so fresh server data
  // (sort, filter, pagination, refresh) remounts it with correct initial state
  // — no prop-sync effect needed.

  // Focus and select the field's text when its editor opens.
  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  function startEdit(field: Field) {
    setEditing(field);
    setDraft(values[field]);
    setError(null);
    cancelledRef.current = false;
  }

  function cancel() {
    cancelledRef.current = true;
    setEditing(null);
    setError(null);
  }

  async function commit(field: Field) {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    if (saving) return;
    // Unchanged (after trimming) — just close the editor.
    if (draft.trim() === values[field].trim()) {
      setEditing(null);
      return;
    }

    const next: Fields = { ...values, [field]: draft };
    setSaving(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("description", next.description);
      body.set("category", next.category);
      body.set("bucket", next.bucket);
      const res = await fetch(`/api/transactions/${id}`, {
        method: "PATCH",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        transaction?: Fields;
      };
      if (!res.ok || !data.ok || !data.transaction) {
        setError(data.error ?? "Could not save.");
        return; // stay in edit mode so the value isn't lost
      }
      setValues({
        description: data.transaction.description,
        category: data.transaction.category,
        bucket: data.transaction.bucket,
      });
      setEditing(null);
    } catch {
      setError("Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function renderField(field: Field) {
    if (editing === field) {
      const listId =
        field === "category"
          ? `cat-opts-${id}`
          : field === "bucket"
            ? `buk-opts-${id}`
            : undefined;
      const options =
        field === "category"
          ? categoryOptions
          : field === "bucket"
            ? bucketOptions
            : [];
      return (
        <div className="space-y-1">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            list={listId}
            disabled={saving}
            aria-label={`Edit ${FIELD_LABEL[field]}`}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void commit(field);
              } else if (event.key === "Escape") {
                event.preventDefault();
                cancel();
              }
            }}
            onBlur={() => void commit(field)}
            className="w-full rounded-md border border-zinc-400 bg-white px-2 py-1 text-sm outline-none focus:border-zinc-600"
          />
          {listId ? (
            <datalist id={listId}>
              {options.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          ) : null}
          {error ? <span className="block text-xs text-red-700">{error}</span> : null}
        </div>
      );
    }

    const value = values[field];
    const isEmpty = value.trim().length === 0;
    return (
      <button
        type="button"
        onClick={() => startEdit(field)}
        aria-label={`Edit ${FIELD_LABEL[field]}`}
        title={`Edit ${FIELD_LABEL[field]}`}
        className="-mx-1 w-full rounded px-1 py-0.5 text-left hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500"
      >
        {isEmpty ? <span className="text-zinc-400">—</span> : value}
      </button>
    );
  }

  return (
    <>
      <td className="px-3 py-2">{renderField("description")}</td>
      <td className="px-3 py-2">{renderField("category")}</td>
      <td className="px-3 py-2">{renderField("bucket")}</td>
    </>
  );
}
