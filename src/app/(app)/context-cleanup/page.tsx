import { ContextCleanupWorkspace } from "@/components/context-cleanup-workspace";
import {
  listActiveCategoryOptions,
  listManagedCategories,
} from "@/lib/category-manager";
import { listManagedContexts } from "@/lib/contexts";

export const dynamic = "force-dynamic";

export default async function ContextCleanupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : undefined;
  };
  const contextId = Number(one("contextId"));
  const initialContextId =
    Number.isInteger(contextId) && contextId > 0 ? contextId : undefined;

  return (
    <ContextCleanupWorkspace
      contexts={listManagedContexts()
        .filter((context) => !context.archived)
        .map(({ id, name }) => ({ id, name }))}
      sourceCategories={listManagedCategories()
        .filter((category) => category.transactionCount > 0)
        .map(({ name, transactionCount }) => ({ name, transactionCount }))}
      targetCategories={listActiveCategoryOptions()}
      initialContextId={initialContextId}
      initialSourceCategory={one("category")}
    />
  );
}
