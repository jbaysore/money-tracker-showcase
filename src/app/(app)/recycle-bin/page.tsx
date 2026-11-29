import { RecycleBin } from "@/components/recycle-bin";
import { getRetentionHours, listRecoverable } from "@/lib/undo";

export default async function RecycleBinPage() {
  const operations = listRecoverable();
  const retentionHours = getRetentionHours();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          Recycle bin
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-600">
          Deletes, bulk edits, and imports are recoverable here for a limited
          time. Restoring re-applies the previous state.
        </p>
      </div>
      <RecycleBin operations={operations} retentionHours={retentionHours} />
    </div>
  );
}
