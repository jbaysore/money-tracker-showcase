import { PersonalDebtWorkspace } from "@/components/personal-debt-workspace";
import { listPersonalDebtCases } from "@/lib/personal-debts";
import { toISODate } from "@/lib/date-ranges";

export default function PersonalDebtsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">Debts I owe</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Track informal personal debts to friends, family, or another person and connect actual repayments to spending transactions. Credit cards and scheduled bills do not belong here.
        </p>
      </div>
      <PersonalDebtWorkspace
        cases={listPersonalDebtCases()}
        today={toISODate(new Date())}
      />
    </div>
  );
}
