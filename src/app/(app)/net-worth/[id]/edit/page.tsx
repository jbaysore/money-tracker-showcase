import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getNetWorthSnapshot,
  netWorthSnapshotDates,
  prefillSnapshotBalances,
} from "@/lib/net-worth";
import { NetWorthSnapshotForm } from "@/components/net-worth-snapshot-form";

export default async function EditNetWorthSnapshotPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const snapshot = getNetWorthSnapshot(id);
  if (!snapshot) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/net-worth" className="text-sm text-zinc-500 underline">
          Back to net worth
        </Link>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-zinc-900">
          Edit snapshot
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Update the balances recorded on {snapshot.date}. Liability accounts
          take the amount owed as a positive number.
        </p>
      </div>
      <NetWorthSnapshotForm
        date={snapshot.date}
        snapshotId={snapshot.id}
        accounts={prefillSnapshotBalances(snapshot)}
        existingDates={netWorthSnapshotDates()}
      />
    </div>
  );
}
