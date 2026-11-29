import Link from "next/link";
import { notFound } from "next/navigation";
import { SplitEditor } from "@/components/split-editor";
import {
  getSplitGroup,
  getTransaction,
  listDistinctValues,
} from "@/lib/transactions";
import { listActiveCategoryOptions } from "@/lib/category-manager";

function toCents(value: string) {
  return Math.round(Number(value) * 100);
}

export default async function SplitTransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) notFound();

  const source = getTransaction(id);
  if (!source) notFound();

  const isEditingGroup = Boolean(source.splitGroupId);
  const groupParts = source.splitGroupId
    ? getSplitGroup(source.splitGroupId)
    : [];

  const replaceIds = isEditingGroup
    ? groupParts.map((part) => part.id)
    : [source.id];
  const totalCents = isEditingGroup
    ? groupParts.reduce((sum, part) => sum + toCents(part.amount), 0)
    : toCents(source.amount);

  // Editing a split preloads its parts; a first split seeds the source's full
  // amount as part one and an empty part two to divide into.
  const initialParts = isEditingGroup
    ? groupParts.map((part) => ({
        description: part.description,
        category: part.category,
        bucket: part.bucket,
        amount: part.amount,
      }))
    : [
        {
          description: source.description,
          category: source.category,
          bucket: source.bucket,
          amount: source.amount,
        },
        { description: "", category: "", bucket: "", amount: "" },
      ];

  const categories = listActiveCategoryOptions();
  const buckets = listDistinctValues("bucket");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          {isEditingGroup ? "Edit split" : "Split transaction"}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Divide this purchase across categories. The parts must add up to the
          total, so the amount you spent never changes.
        </p>
        {!isEditingGroup ? (
          <p className="mt-1 text-sm text-amber-800">
            Splitting replaces the original row with the parts. Any existing
            reimbursement or personal-debt repayment link on it is removed —
            re-link the parts afterward if needed.
          </p>
        ) : null}
      </div>

      <SplitEditor
        replaceIds={replaceIds}
        splitGroupId={source.splitGroupId ?? null}
        totalCents={totalCents}
        date={source.date}
        initialParts={initialParts}
        categories={categories}
        buckets={buckets}
      />

      <Link
        href="/transactions"
        className="inline-block text-sm text-zinc-500 underline hover:text-zinc-900"
      >
        Cancel
      </Link>
    </div>
  );
}
