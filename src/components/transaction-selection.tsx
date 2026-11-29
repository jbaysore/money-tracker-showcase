"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type SelectionContextValue = {
  isSelected: (id: number) => boolean;
  toggle: (id: number) => void;
  setAll: (select: boolean) => void;
  clear: () => void;
  /** Selected ids that are still on the current page. */
  ids: number[];
  count: number;
  allSelected: boolean;
  someSelected: boolean;
};

const SelectionContext = createContext<SelectionContextValue | null>(null);

export function useTransactionSelection() {
  const ctx = useContext(SelectionContext);
  if (!ctx) {
    throw new Error(
      "useTransactionSelection must be used within a TransactionSelectionProvider",
    );
  }
  return ctx;
}

// Holds which rows are checked. The page keys this provider on the current view
// (filters/sort/page), so navigating resets the selection to a clean slate.
export function TransactionSelectionProvider({
  pageIds,
  children,
}: {
  pageIds: number[];
  children: React.ReactNode;
}) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  const value = useMemo<SelectionContextValue>(() => {
    const visible = pageIds.filter((id) => selected.has(id));
    return {
      isSelected: (id) => selected.has(id),
      toggle: (id) =>
        setSelected((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        }),
      setAll: (select) => setSelected(select ? new Set(pageIds) : new Set()),
      clear: () => setSelected(new Set()),
      ids: visible,
      count: visible.length,
      allSelected: pageIds.length > 0 && visible.length === pageIds.length,
      someSelected: visible.length > 0 && visible.length < pageIds.length,
    };
  }, [selected, pageIds]);

  return (
    <SelectionContext.Provider value={value}>
      {children}
    </SelectionContext.Provider>
  );
}

// The padding gives the box a comfortable tap area without drawing a bigger
// control; -m keeps it from shifting the surrounding layout.
export function SelectionCheckbox({ id }: { id: number }) {
  const { isSelected, toggle } = useTransactionSelection();
  return (
    <label className="-m-2 inline-flex cursor-pointer p-2">
      <input
        type="checkbox"
        checked={isSelected(id)}
        onChange={() => toggle(id)}
        aria-label="Select transaction"
        className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
      />
    </label>
  );
}

export function SelectAllCheckbox() {
  const { allSelected, someSelected, setAll } = useTransactionSelection();
  const ref = useRef<HTMLInputElement>(null);

  // `indeterminate` is DOM-only state, not an attribute — set it imperatively.
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = someSelected;
  }, [someSelected]);

  return (
    <label className="-m-2 inline-flex cursor-pointer p-2">
      <input
        ref={ref}
        type="checkbox"
        checked={allSelected}
        onChange={(event) => setAll(event.target.checked)}
        aria-label="Select all transactions on this page"
        className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
      />
    </label>
  );
}
