import Link from "next/link";
import { toISODate } from "@/lib/date-ranges";
import {
  latestNetWorthSnapshot,
  netWorthSnapshotDates,
  prefillSnapshotBalances,
} from "@/lib/net-worth";
import { NetWorthSnapshotForm } from "@/components/net-worth-snapshot-form";

export default function NewNetWorthSnapshotPage() {
  const latest = latestNetWorthSnapshot();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/net-worth" className="text-sm text-zinc-500 underline">
          Back to net worth
        </Link>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-zinc-900">
          Log a snapshot
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Enter each account&apos;s balance on this date. Liability accounts
          take the amount owed as a positive number. Fields start from the
          latest snapshot.
        </p>
      </div>
      <NetWorthSnapshotForm
        date={toISODate(new Date())}
        accounts={prefillSnapshotBalances(latest)}
        existingDates={netWorthSnapshotDates()}
      />
    </div>
  );
}
