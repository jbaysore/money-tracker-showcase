import { BackupWorkspace } from "@/components/backup-workspace";
import { listDatabaseSnapshots } from "@/lib/backups";

export default async function BackupsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">Backup and restore</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Protect the complete tracker database, keep automatic safety snapshots, and inspect a backup before replacing live data.
        </p>
      </div>
      <BackupWorkspace
        snapshots={listDatabaseSnapshots()}
        restored={params.restored === "1"}
      />
    </div>
  );
}
