import { ReimbursementWorkspace } from "@/components/reimbursement-workspace";
import {
  listLegacyReimbursementCandidates,
  listReimbursementCases,
  previewAutomaticLegacyMigration,
} from "@/lib/reimbursements";

export default function ReimbursementsPage() {
  const cases = listReimbursementCases();
  const legacyCandidates = listLegacyReimbursementCandidates();
  const automaticPreview = previewAutomaticLegacyMigration();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          Reimbursements
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Track money paid for other people, partial repayments, and outstanding
          balances without treating those movements as personal spending or
          income.
        </p>
      </div>
      <ReimbursementWorkspace
        cases={cases}
        legacyCandidates={legacyCandidates}
        automaticPreview={automaticPreview}
      />
    </div>
  );
}
