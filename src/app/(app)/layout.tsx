import { cookies } from "next/headers";
import { AppNav } from "@/components/app-nav";
import { BottomNav } from "@/components/bottom-nav";
import {
  listCategoriesForSettings,
  listExcludedCategories,
} from "@/lib/exclusions";
import {
  listManagedBuckets,
  listManagedCategories,
} from "@/lib/category-manager";
import { listManagedContexts } from "@/lib/contexts";
import { CurrencyProvider } from "@/components/currency-provider";
import { getCurrencySettings } from "@/lib/currency-settings";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Loaded here so the settings menu (in the nav) is available over any page.
  const theme =
    (await cookies()).get("theme")?.value === "light" ? "light" : "dark";
  const categories = listCategoriesForSettings();
  const excluded = listExcludedCategories();
  const managedCategories = listManagedCategories();
  const managedBuckets = listManagedBuckets();
  const managedContexts = listManagedContexts();
  const currencySettings = getCurrencySettings();

  return (
    <CurrencyProvider initialSettings={currencySettings}>
      <div className="min-h-full">
        <AppNav
          theme={theme}
          categories={categories}
          excluded={excluded}
          managedCategories={managedCategories}
          managedBuckets={managedBuckets}
          managedContexts={managedContexts}
        />
        {/* pb-28 keeps content clear of the fixed bottom tab bar on mobile. */}
        <main className="mx-auto max-w-6xl px-4 py-6 pb-28 md:pb-6">
          {children}
        </main>
        <BottomNav />
      </div>
    </CurrencyProvider>
  );
}
