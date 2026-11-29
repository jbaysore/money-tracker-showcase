import { TemplatesManager } from "@/components/templates-manager";
import { listTemplates } from "@/lib/templates";
import { listDistinctValues } from "@/lib/transactions";
import { listActiveCategoryOptions } from "@/lib/category-manager";
import { toISODate } from "@/lib/date-ranges";
import { listContextOptions } from "@/lib/contexts";

export default async function TemplatesPage() {
  const today = toISODate(new Date());
  const templates = listTemplates(today);
  const categories = listActiveCategoryOptions();
  const buckets = listDistinctValues("bucket");
  const contexts = listContextOptions(true);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          Templates
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-600">
          Save common transactions to reuse them, and optionally put them on a
          schedule. Scheduled templates never post on their own — when
          occurrences come due they appear here for you to review and confirm.
        </p>
      </div>
      <TemplatesManager
        templates={templates}
        categories={categories}
        buckets={buckets}
        today={today}
        contexts={contexts}
      />
    </div>
  );
}
