"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImportForm } from "@/components/import-form";
import { NetWorthImportForm } from "@/components/net-worth-import-form";
import { ContextManager } from "@/components/context-manager";
import type {
  ManagedBucket,
  ManagedCategory,
} from "@/lib/category-manager";
import type { ManagedContext } from "@/lib/contexts";
import {
  COMMON_CURRENCIES,
  COMMON_LOCALES,
  formatCurrency,
  normalizeCurrencySettings,
  type CurrencySettings,
} from "@/lib/currency";
import { useCurrencySettings } from "@/components/currency-provider";
import { useDialogBehavior } from "@/components/use-dialog-behavior";

type Props = {
  open: boolean;
  onClose: () => void;
  theme: "dark" | "light";
  categories: string[];
  excluded: string[];
  managedCategories: ManagedCategory[];
  managedBuckets: ManagedBucket[];
  managedContexts: ManagedContext[];
};

// Directory of settings sections. Add new entries here as more settings land.
const SECTIONS = [
  { id: "appearance", label: "Appearance" },
  { id: "currency", label: "Currency & locale" },
  { id: "categories", label: "Categories & buckets" },
  { id: "contexts", label: "Contexts" },
  { id: "exclusions", label: "Exclusions" },
  { id: "import", label: "Import" },
  { id: "backups", label: "Backup & restore" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function SettingsMenu({
  open,
  onClose,
  theme: initialTheme,
  categories,
  excluded,
  managedCategories,
  managedBuckets,
  managedContexts,
}: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<SectionId>("appearance");
  const [theme, setTheme] = useState(initialTheme);
  const [excludedSet, setExcludedSet] = useState<Set<string>>(
    () => new Set(excluded),
  );
  const [savingExclusions, setSavingExclusions] = useState(false);
  const [exclusionsSaved, setExclusionsSaved] = useState(false);

  // Category rename/merge can change the exclusion names during a refresh.
  useEffect(() => {
    // This state is an editable Set, so it cannot be derived directly from props.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setExcludedSet(new Set(excluded));
  }, [excluded]);

  useDialogBehavior(open, onClose, dialogRef);

  if (!open) return null;

  async function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    // Apply instantly, then persist the cookie in the background.
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
    const body = new FormData();
    body.set("theme", next);
    try {
      await fetch("/api/settings/theme", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
    } catch {
      // Cookie failed to save; the visual change still applies for this session.
    }
  }

  function toggleCategory(category: string) {
    setExclusionsSaved(false);
    setExcludedSet((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  async function saveExclusions() {
    setSavingExclusions(true);
    const body = new FormData();
    excludedSet.forEach((category) => body.append("excluded", category));
    try {
      const res = await fetch("/api/settings/exclusions", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      if (res.ok) {
        setExclusionsSaved(true);
        router.refresh(); // update totals on the page behind the menu
      }
    } finally {
      setSavingExclusions(false);
    }
  }

  const activeLabel = SECTIONS.find((s) => s.id === active)?.label;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4">
      <div
        className="absolute inset-0 bg-black/50"
        aria-hidden="true"
        onClick={onClose}
      />
      {/* Full-screen sheet below md; centered sidebar dialog at md and up. */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="relative flex h-full max-h-full w-full max-w-full flex-col overflow-hidden border-zinc-200 bg-white shadow-xl md:h-[38rem] md:max-h-[88vh] md:max-w-5xl md:flex-row md:rounded-lg md:border"
      >
        {/* Directory: horizontal pill row on mobile, left sidebar on desktop. */}
        <aside className="w-full shrink-0 border-b border-zinc-200 bg-zinc-50 p-2 md:w-52 md:border-b-0 md:border-r md:p-3">
          <h2 className="hidden px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 md:block">
            Settings
          </h2>
          <nav className="flex gap-1 overflow-x-auto md:block md:space-y-1">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => setActive(section.id)}
                className={
                  active === section.id
                    ? "shrink-0 whitespace-nowrap rounded-md bg-zinc-900 px-3 py-2 text-sm text-white md:block md:w-full md:py-1.5 md:text-left"
                    : "shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 md:block md:w-full md:py-1.5 md:text-left"
                }
              >
                {section.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3">
            <h3 className="text-sm font-semibold text-zinc-900">{activeLabel}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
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

          <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-5">
            {active === "appearance" ? (
              <AppearanceSection theme={theme} onToggle={toggleTheme} />
            ) : null}
            {active === "currency" ? <CurrencySection /> : null}
            {active === "categories" ? (
              <CategoryManagerSection
                categories={managedCategories}
                buckets={managedBuckets}
                onChanged={() => router.refresh()}
              />
            ) : null}
            {active === "contexts" ? (
              <ContextManager
                contexts={managedContexts}
                onChanged={() => router.refresh()}
              />
            ) : null}
            {active === "exclusions" ? (
              <ExclusionsSection
                categories={categories}
                excludedSet={excludedSet}
                onToggle={toggleCategory}
                onSave={saveExclusions}
                saving={savingExclusions}
                saved={exclusionsSaved}
              />
            ) : null}
            {active === "import" ? <ImportSection /> : null}
            {active === "backups" ? <BackupSection onNavigate={onClose} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function AppearanceSection({
  theme,
  onToggle,
}: {
  theme: "dark" | "light";
  onToggle: () => void;
}) {
  const next = theme === "dark" ? "light" : "dark";
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">Choose how the tracker looks.</p>
      <div className="flex items-center justify-between gap-4 rounded-md border border-zinc-200 p-3">
        <div>
          <p className="text-sm font-medium text-zinc-900">Theme</p>
          <p className="text-sm text-zinc-500">
            Currently <span className="capitalize">{theme}</span> mode
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="shrink-0 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium capitalize text-white hover:bg-zinc-800"
        >
          Switch to {next} mode
        </button>
      </div>
    </div>
  );
}

function CurrencySection() {
  const router = useRouter();
  const { settings, setSettings } = useCurrencySettings();
  const [currency, setCurrency] = useState(settings.currency);
  const [locale, setLocale] = useState(settings.locale);
  const [baseCurrency, setBaseCurrency] = useState(settings.baseCurrency);
  const [rate, setRate] = useState(String(settings.rate));
  const [manualRate, setManualRate] = useState(settings.rateSource === "manual");
  const [rateDate, setRateDate] = useState(settings.rateDate);
  const [pending, setPending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const converts = currency !== baseCurrency && /^[A-Za-z]{3}$/.test(baseCurrency);

  let preview = "Enter a valid currency and locale";
  try {
    preview = formatCurrency(
      1234.56,
      normalizeCurrencySettings({
        currency,
        locale,
        baseCurrency,
        rate: converts ? rate : 1,
      }),
    );
  } catch {
    // The save request provides the detailed validation error.
  }

  function applySettings(next: CurrencySettings) {
    setCurrency(next.currency);
    setLocale(next.locale);
    setBaseCurrency(next.baseCurrency);
    setRate(String(next.rate));
    setRateDate(next.rateDate);
    setManualRate(next.rateSource === "manual");
    setSettings(next);
  }

  async function save() {
    setPending(true);
    setMessage(null);
    setWarning(null);
    setError(null);
    const body = new FormData();
    body.set("currency", currency);
    body.set("locale", locale);
    body.set("baseCurrency", baseCurrency);
    body.set("rate", rate);
    body.set("rateSource", manualRate ? "manual" : "auto");
    try {
      const response = await fetch("/api/settings/currency", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        warning?: string | null;
        settings?: CurrencySettings;
      };
      if (!response.ok || !data.ok || !data.settings) {
        throw new Error(data.error ?? "Could not save currency settings.");
      }
      applySettings(data.settings);
      setMessage("Currency display updated.");
      if (data.warning) setWarning(data.warning);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save currency settings.");
    } finally {
      setPending(false);
    }
  }

  async function refreshRate() {
    setRefreshing(true);
    setMessage(null);
    setWarning(null);
    setError(null);
    try {
      const response = await fetch("/api/settings/currency/rate", {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        settings?: CurrencySettings;
      };
      if (!response.ok || !data.ok || !data.settings) {
        throw new Error(data.error ?? "Could not refresh the exchange rate.");
      }
      applySettings(data.settings);
      setMessage(
        data.settings.rateDate
          ? `Rate updated (published ${data.settings.rateDate}).`
          : "Rate updated.",
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh the exchange rate.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Choose how monetary values are displayed throughout the tracker. Stored
        amounts are never rewritten: picking a different display currency
        converts them for display only, at the rate below.
      </p>
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}
      {warning ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{warning}</p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{message}</p>
      ) : null}
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-zinc-700">Stored amounts are in</span>
        <input
          value={baseCurrency}
          onChange={(event) => {
            setBaseCurrency(event.target.value.toUpperCase());
            setMessage(null);
          }}
          list="currency-options"
          maxLength={3}
          placeholder="USD"
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono uppercase text-zinc-900 sm:w-40"
        />
        <span className="mt-1 block text-xs text-zinc-500">
          The currency every amount in the database and in CSV exports is already
          denominated in. Changing this does not convert existing data.
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-zinc-700">Display currency</span>
          <input
            value={currency}
            onChange={(event) => {
              setCurrency(event.target.value.toUpperCase());
              setMessage(null);
            }}
            list="currency-options"
            maxLength={3}
            placeholder="USD"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono uppercase text-zinc-900"
          />
          <datalist id="currency-options">
            {COMMON_CURRENCIES.map((value) => <option key={value} value={value} />)}
          </datalist>
          <span className="mt-1 block text-xs text-zinc-500">Three-letter ISO code</span>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-zinc-700">Locale</span>
          <input
            value={locale}
            onChange={(event) => {
              setLocale(event.target.value);
              setMessage(null);
            }}
            list="locale-options"
            maxLength={64}
            placeholder="en-US"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-zinc-900"
          />
          <datalist id="locale-options">
            {COMMON_LOCALES.map((value) => <option key={value} value={value} />)}
          </datalist>
          <span className="mt-1 block text-xs text-zinc-500">BCP 47 language-region tag</span>
        </label>
      </div>
      {converts ? (
        <div className="space-y-3 rounded-md border border-zinc-200 bg-white p-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Exchange rate (1 {baseCurrency} = ? {currency})
              </span>
              <input
                value={rate}
                inputMode="decimal"
                onChange={(event) => {
                  setRate(event.target.value);
                  setManualRate(true);
                  setMessage(null);
                }}
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono tabular-nums text-zinc-900 sm:w-48"
              />
            </label>
            <button
              type="button"
              onClick={() => void refreshRate()}
              disabled={refreshing || pending}
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              {refreshing ? "Fetching…" : "Fetch live rate"}
            </button>
          </div>
          <p className="text-xs text-zinc-500">
            {manualRate
              ? "Using a manually entered rate. Fetching a live rate replaces it."
              : rateDate
                ? `European Central Bank reference rate published ${rateDate}. Fetched on demand only — never automatically in the background.`
                : "Save or fetch to pull the current reference rate."}
          </p>
          <label className="flex items-center gap-2 text-xs text-zinc-600">
            <input
              type="checkbox"
              checked={manualRate}
              onChange={(event) => {
                setManualRate(event.target.checked);
                setMessage(null);
              }}
              className="accent-zinc-700"
            />
            Pin this rate — do not refresh it when saving
          </label>
        </div>
      ) : null}
      <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Preview</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">{preview}</p>
        <p className="mt-1 text-xs text-zinc-500">
          {converts
            ? `A stored amount of 1234.56 ${baseCurrency}`
            : "A stored amount of 1234.56"}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void save()}
        disabled={pending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {pending ? "Saving…" : "Save currency display"}
      </button>
    </div>
  );
}

function ImportSection() {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <p className="text-sm text-zinc-600">
          Upload your spending workbook to load your transactions. This{" "}
          <strong>replaces all transactions</strong>, so it’s best for a first
          import or a full refresh. Submitting opens the import results page. A
          full database snapshot is created automatically before a confirmed
          import changes anything.
        </p>
        {/* Native form POST navigates to /import with the result, which closes
            this menu. That page is also the direct link and result surface. */}
        <ImportForm />
      </div>
      <div className="space-y-4 border-t border-zinc-200 pt-6">
        <p className="text-sm text-zinc-600">
          Net worth is a separate import. It reads only the{" "}
          <code className="rounded bg-zinc-100 px-1">Net Worth</code> sheet and
          never replaces transactions.
        </p>
        <NetWorthImportForm />
      </div>
    </div>
  );
}

function BackupSection({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Download the complete SQLite database, manage automatic snapshots, or
        preview and restore a backup through a confirmation workflow.
      </p>
      <Link
        href="/backups"
        onClick={onNavigate}
        className="inline-flex rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
      >
        Open backup and restore
      </Link>
    </div>
  );
}

const managerInputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900";

function CategoryManagerSection({
  categories,
  buckets,
  onChanged,
}: {
  categories: ManagedCategory[];
  buckets: ManagedBucket[];
  onChanged: () => void;
}) {
  const [view, setView] = useState<"categories" | "buckets">("categories");
  const [selectedCategoryName, setSelectedCategoryName] = useState<
    string | null
  >(null);
  const [selectedBucketName, setSelectedBucketName] = useState<string | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [managerError, setManagerError] = useState<string | null>(null);

  const selectedCategory =
    categories.find((category) => category.name === selectedCategoryName) ??
    null;
  const selectedBucket =
    buckets.find((bucket) => bucket.name === selectedBucketName) ?? null;
  const activeBuckets = buckets.filter((bucket) => !bucket.archived);
  const activeMergeCategories = categories.filter(
    (category) =>
      !category.archived && category.name !== selectedCategory?.name,
  );
  const activeMergeBuckets = buckets.filter(
    (bucket) => !bucket.archived && bucket.name !== selectedBucket?.name,
  );

  async function runAction(
    endpoint: "categories" | "buckets",
    values: Record<string, string>,
    success: string,
  ) {
    setPending(true);
    setMessage(null);
    setManagerError(null);
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => body.set(key, value));
    try {
      const response = await fetch(`/api/settings/${endpoint}`, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setManagerError(data.error ?? "Could not save the change.");
        return false;
      }
      setMessage(success);
      onChanged();
      return true;
    } catch {
      setManagerError("Could not save the change. Please try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-zinc-600">
          Keep names consistent and give every category one canonical bucket.
          Renames and merges update historical transactions; archived items stay
          in reports but are hidden from new entries.
        </p>
        <div className="mt-3 flex gap-1 rounded-md border border-zinc-200 bg-zinc-50 p-1 text-sm">
          <button
            type="button"
            onClick={() => setView("categories")}
            className={
              view === "categories"
                ? "rounded bg-zinc-900 px-3 py-1.5 text-white"
                : "rounded px-3 py-1.5 text-zinc-600 hover:bg-white"
            }
          >
            Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setView("buckets")}
            className={
              view === "buckets"
                ? "rounded bg-zinc-900 px-3 py-1.5 text-white"
                : "rounded px-3 py-1.5 text-zinc-600 hover:bg-white"
            }
          >
            Buckets ({buckets.length})
          </button>
        </div>
      </div>

      {managerError ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {managerError}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      {view === "categories" ? (
        <div className="space-y-5">
          <form
            className="grid gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              const saved = await runAction(
                "categories",
                {
                  intent: "create",
                  name: String(data.get("name") ?? ""),
                  bucket: String(data.get("bucket") ?? ""),
                },
                "Category created.",
              );
              if (saved) form.reset();
            }}
          >
            <input
              name="name"
              required
              maxLength={120}
              placeholder="New category name"
              className={managerInputClass}
            />
            <select
              name="bucket"
              required
              disabled={activeBuckets.length === 0}
              className={managerInputClass}
              defaultValue=""
            >
              <option value="" disabled>
                Canonical bucket
              </option>
              {activeBuckets.map((bucket) => (
                <option key={bucket.name} value={bucket.name}>
                  {bucket.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={pending || activeBuckets.length === 0}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              Create
            </button>
          </form>
          {activeBuckets.length === 0 ? (
            <p className="text-xs text-amber-900">
              Create a bucket before creating a category.
            </p>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-zinc-200 p-2">
              {categories.length === 0 ? (
                <p className="px-2 py-5 text-center text-sm text-zinc-500">
                  No categories yet.
                </p>
              ) : (
                categories.map((category) => (
                  <button
                    key={category.name}
                    type="button"
                    onClick={() => setSelectedCategoryName(category.name)}
                    className={
                      selectedCategory?.name === category.name
                        ? "flex w-full items-center justify-between gap-2 rounded-md bg-zinc-900 px-2 py-2 text-left text-sm text-white"
                        : "flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-100"
                    }
                  >
                    <span>
                      {category.name}
                      {category.archived ? " (archived)" : ""}
                    </span>
                    <span className="shrink-0 text-xs opacity-70">
                      {category.transactionCount}
                    </span>
                  </button>
                ))
              )}
            </div>

            {selectedCategory ? (
              <div className="space-y-4 rounded-md border border-zinc-200 p-3">
                <div>
                  <h4 className="font-medium text-zinc-900">
                    {selectedCategory.name}
                  </h4>
                  <p className="text-xs text-zinc-500">
                    {selectedCategory.transactionCount} historical transaction
                    {selectedCategory.transactionCount === 1 ? "" : "s"}
                  </p>
                </div>

                <form
                  className="space-y-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    await runAction(
                      "categories",
                      {
                        intent: "set-bucket",
                        name: selectedCategory.name,
                        bucket: String(data.get("bucket") ?? ""),
                      },
                      "Canonical bucket updated across historical transactions.",
                    );
                  }}
                >
                  <label className="block text-xs font-medium text-zinc-600">
                    Canonical bucket
                  </label>
                  <div className="flex gap-2">
                    <select
                      key={`${selectedCategory.name}:${selectedCategory.bucket}`}
                      name="bucket"
                      defaultValue={selectedCategory.bucket}
                      className={managerInputClass}
                    >
                      {activeBuckets.map((bucket) => (
                        <option key={bucket.name} value={bucket.name}>
                          {bucket.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={pending || selectedCategory.archived}
                      className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </form>

                <form
                  className="space-y-2 border-t border-zinc-200 pt-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const target = String(data.get("target") ?? "");
                    const saved = await runAction(
                      "categories",
                      {
                        intent: "rename",
                        name: selectedCategory.name,
                        target,
                      },
                      "Category renamed across historical transactions.",
                    );
                    if (saved) setSelectedCategoryName(target.trim());
                  }}
                >
                  <label className="block text-xs font-medium text-zinc-600">
                    Rename category
                  </label>
                  <div className="flex gap-2">
                    <input
                      name="target"
                      required
                      maxLength={120}
                      defaultValue={selectedCategory.name}
                      className={managerInputClass}
                    />
                    <button
                      type="submit"
                      disabled={pending}
                      className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50"
                    >
                      Rename
                    </button>
                  </div>
                </form>

                <form
                  className="space-y-2 border-t border-zinc-200 pt-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const target = String(data.get("target") ?? "");
                    if (
                      !window.confirm(
                        `Merge "${selectedCategory.name}" into "${target}"? Historical transactions will be changed.`,
                      )
                    ) {
                      return;
                    }
                    const saved = await runAction(
                      "categories",
                      {
                        intent: "merge",
                        name: selectedCategory.name,
                        target,
                      },
                      "Categories merged.",
                    );
                    if (saved) setSelectedCategoryName(target);
                  }}
                >
                  <label className="block text-xs font-medium text-zinc-600">
                    Merge into another category
                  </label>
                  <div className="flex gap-2">
                    <select
                      name="target"
                      required
                      defaultValue=""
                      className={managerInputClass}
                    >
                      <option value="" disabled>
                        Choose target
                      </option>
                      {activeMergeCategories.map((category) => (
                        <option key={category.name} value={category.name}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={pending || activeMergeCategories.length === 0}
                      className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-800 disabled:opacity-50"
                    >
                      Merge
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (
                      !selectedCategory.archived &&
                      !window.confirm(
                        `Archive category "${selectedCategory.name}"? It will stay in historical reports but will be hidden from new entries.`,
                      )
                    ) {
                      return;
                    }
                    void runAction(
                      "categories",
                      {
                        intent: selectedCategory.archived
                          ? "restore"
                          : "archive",
                        name: selectedCategory.name,
                      },
                      selectedCategory.archived
                        ? "Category restored."
                        : "Category archived.",
                    );
                  }}
                  className="border-t border-zinc-200 pt-3 text-sm text-zinc-600 underline disabled:opacity-50"
                >
                  {selectedCategory.archived
                    ? "Restore category"
                    : "Archive category"}
                </button>
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
                Select a category to manage it.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <form
            className="flex gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              const saved = await runAction(
                "buckets",
                {
                  intent: "create",
                  name: String(data.get("name") ?? ""),
                },
                "Bucket created.",
              );
              if (saved) form.reset();
            }}
          >
            <input
              name="name"
              required
              maxLength={120}
              placeholder="New bucket name"
              className={managerInputClass}
            />
            <button
              type="submit"
              disabled={pending}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              Create
            </button>
          </form>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-zinc-200 p-2">
              {buckets.length === 0 ? (
                <p className="px-2 py-5 text-center text-sm text-zinc-500">
                  No buckets yet.
                </p>
              ) : (
                buckets.map((bucket) => (
                  <button
                    key={bucket.name}
                    type="button"
                    onClick={() => setSelectedBucketName(bucket.name)}
                    className={
                      selectedBucket?.name === bucket.name
                        ? "flex w-full items-center justify-between gap-2 rounded-md bg-zinc-900 px-2 py-2 text-left text-sm text-white"
                        : "flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-100"
                    }
                  >
                    <span>
                      {bucket.name}
                      {bucket.archived ? " (archived)" : ""}
                    </span>
                    <span className="shrink-0 text-xs opacity-70">
                      {bucket.categoryCount} cat.
                    </span>
                  </button>
                ))
              )}
            </div>

            {selectedBucket ? (
              <div className="space-y-4 rounded-md border border-zinc-200 p-3">
                <div>
                  <h4 className="font-medium text-zinc-900">
                    {selectedBucket.name}
                  </h4>
                  <p className="text-xs text-zinc-500">
                    {selectedBucket.categoryCount} categories ·{" "}
                    {selectedBucket.transactionCount} transactions
                  </p>
                </div>

                <form
                  className="space-y-2 border-t border-zinc-200 pt-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const target = String(data.get("target") ?? "");
                    const saved = await runAction(
                      "buckets",
                      {
                        intent: "rename",
                        name: selectedBucket.name,
                        target,
                      },
                      "Bucket renamed across categories and historical transactions.",
                    );
                    if (saved) setSelectedBucketName(target.trim());
                  }}
                >
                  <label className="block text-xs font-medium text-zinc-600">
                    Rename bucket
                  </label>
                  <div className="flex gap-2">
                    <input
                      name="target"
                      required
                      maxLength={120}
                      defaultValue={selectedBucket.name}
                      className={managerInputClass}
                    />
                    <button
                      type="submit"
                      disabled={pending}
                      className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50"
                    >
                      Rename
                    </button>
                  </div>
                </form>

                <form
                  className="space-y-2 border-t border-zinc-200 pt-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const target = String(data.get("target") ?? "");
                    if (
                      !window.confirm(
                        `Merge bucket "${selectedBucket.name}" into "${target}"? Historical transactions will be changed.`,
                      )
                    ) {
                      return;
                    }
                    const saved = await runAction(
                      "buckets",
                      {
                        intent: "merge",
                        name: selectedBucket.name,
                        target,
                      },
                      "Buckets merged.",
                    );
                    if (saved) setSelectedBucketName(target);
                  }}
                >
                  <label className="block text-xs font-medium text-zinc-600">
                    Merge into another bucket
                  </label>
                  <div className="flex gap-2">
                    <select
                      name="target"
                      required
                      defaultValue=""
                      className={managerInputClass}
                    >
                      <option value="" disabled>
                        Choose target
                      </option>
                      {activeMergeBuckets.map((bucket) => (
                        <option key={bucket.name} value={bucket.name}>
                          {bucket.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={pending || activeMergeBuckets.length === 0}
                      className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-800 disabled:opacity-50"
                    >
                      Merge
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (
                      !selectedBucket.archived &&
                      !window.confirm(
                        `Archive bucket "${selectedBucket.name}"? It will be hidden from new entries and can only be archived after its categories are reassigned or archived.`,
                      )
                    ) {
                      return;
                    }
                    void runAction(
                      "buckets",
                      {
                        intent: selectedBucket.archived ? "restore" : "archive",
                        name: selectedBucket.name,
                      },
                      selectedBucket.archived
                        ? "Bucket restored."
                        : "Bucket archived.",
                    );
                  }}
                  className="border-t border-zinc-200 pt-3 text-sm text-zinc-600 underline disabled:opacity-50"
                >
                  {selectedBucket.archived ? "Restore bucket" : "Archive bucket"}
                </button>
                {!selectedBucket.archived && selectedBucket.categoryCount > 0 ? (
                  <p className="text-xs text-zinc-500">
                    Reassign or archive its categories before archiving this
                    bucket.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
                Select a bucket to manage it.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ExclusionsSection({
  categories,
  excludedSet,
  onToggle,
  onSave,
  saving,
  saved,
}: {
  categories: string[];
  excludedSet: Set<string>;
  onToggle: (category: string) => void;
  onSave: () => void;
  saving: boolean;
  saved: boolean;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Mark categories to exclude from Dashboard and Analysis totals.
        Transactions stay in the list either way.
      </p>

      {categories.length === 0 ? (
        <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
          No categories yet. Import or add a transaction first.
        </p>
      ) : (
        <>
          <ul className="columns-1 gap-x-8 sm:columns-2">
            {categories.map((category) => (
              <li key={category} className="mb-2 break-inside-avoid">
                <label className="flex items-center gap-2 text-sm text-zinc-700">
                  <input
                    type="checkbox"
                    checked={excludedSet.has(category)}
                    onChange={() => onToggle(category)}
                    className="rounded border-zinc-300"
                  />
                  <span>{category}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save exclusions"}
            </button>
            {saved ? (
              <span className="text-sm text-emerald-900">Saved</span>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
