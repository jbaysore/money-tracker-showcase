import {
  listNetWorthAccounts,
  listNetWorthSnapshots,
} from "@/lib/net-worth";
import { NetWorthWorkspace } from "@/components/net-worth-workspace";

export default function NetWorthPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          Net worth
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Point-in-time account balances. Net worth is assets plus signed
          liabilities (debts stored as negative amounts). Personal debts and
          reimbursements are tracked separately and are not included here.
        </p>
      </div>
      <NetWorthWorkspace
        snapshots={listNetWorthSnapshots()}
        accounts={listNetWorthAccounts(true)}
      />
    </div>
  );
}
