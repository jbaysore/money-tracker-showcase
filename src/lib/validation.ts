import { z } from "zod";

export const entryTypeSchema = z.enum(["income", "spending"]);

export const transactionInputSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  description: z.string().trim().max(500).default(""),
  category: z.string().trim().min(1, "Category is required").max(120),
  bucket: z.string().trim().min(1, "Bucket is required").max(120),
  entryType: entryTypeSchema,
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Amount must be a positive number")
    .refine((value) => Number(value) > 0, "Amount must be greater than zero"),
  contextNames: z.array(z.string().trim().min(1).max(120)).optional(),
});

export type TransactionInput = z.infer<typeof transactionInputSchema>;

// Fields editable inline in the transactions table (no amount/date/type change).
export const transactionFieldsSchema = transactionInputSchema.pick({
  description: true,
  category: true,
  bucket: true,
});

export type TransactionFields = z.infer<typeof transactionFieldsSchema>;

// One line of a split purchase: its own category/bucket/amount (and optional
// description). Date and entry type come from the source, not the part.
export const splitPartSchema = z.object({
  description: z.string().trim().max(500).default(""),
  category: z.string().trim().min(1, "Category is required").max(120),
  bucket: z.string().trim().min(1, "Bucket is required").max(120),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Amount must be a positive number")
    .refine((value) => Number(value) > 0, "Amount must be greater than zero"),
});

export type SplitPartInput = z.infer<typeof splitPartSchema>;

export const frequencySchema = z.enum([
  "none",
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "semiannual",
  "yearly",
]);

// A saved transaction template. A schedule (frequency != "none") requires an
// anchor date; a manual template ("none") ignores it.
export const templateInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    description: z.string().trim().max(500).default(""),
    category: z.string().trim().min(1, "Category is required").max(120),
    bucket: z.string().trim().min(1, "Bucket is required").max(120),
    entryType: entryTypeSchema,
    amount: z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,2})?$/, "Amount must be a positive number")
      .refine((value) => Number(value) > 0, "Amount must be greater than zero"),
    frequency: frequencySchema.default("none"),
    anchorDate: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.frequency !== "none" &&
      !/^\d{4}-\d{2}-\d{2}$/.test(value.anchorDate ?? "")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["anchorDate"],
        message: "Pick a start date for the schedule.",
      });
    }
  });

export type TemplateInput = z.infer<typeof templateInputSchema>;

export function monthFromDate(date: string): string {
  return date.slice(0, 7);
}

export function formatAmount(amount: string | number): string {
  const n = typeof amount === "number" ? amount : Number(amount);
  return n.toFixed(2);
}
