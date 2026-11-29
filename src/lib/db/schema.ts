import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const entryTypes = ["income", "spending"] as const;
export type EntryType = (typeof entryTypes)[number];

export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(), // YYYY-MM-DD
    description: text("description").notNull().default(""),
    category: text("category").notNull(),
    bucket: text("bucket").notNull(),
    entryType: text("entry_type").$type<EntryType>().notNull(),
    amount: text("amount").notNull(), // positive decimal string
    reviewed: integer("reviewed", { mode: "boolean" }).notNull().default(false),
    // Non-null when this row is one part of a split purchase; parts share the id
    // and sum to the original total. Null for ordinary transactions.
    splitGroupId: text("split_group_id"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("transactions_date_idx").on(table.date),
    index("transactions_category_idx").on(table.category),
    index("transactions_bucket_idx").on(table.bucket),
    index("transactions_entry_type_idx").on(table.entryType),
    index("transactions_split_group_idx").on(table.splitGroupId),
  ],
);

export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;

/** Categories omitted from income/spending totals (Settings). */
export const excludedCategories = sqliteTable("excluded_categories", {
  category: text("category").primaryKey(),
});

export type ExcludedCategory = typeof excludedCategories.$inferSelect;

/** Persistent bucket metadata. Transaction strings remain the source of history. */
export const bucketDefinitions = sqliteTable("bucket_definitions", {
  name: text("name").primaryKey(),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type BucketDefinition = typeof bucketDefinitions.$inferSelect;

/** Persistent category metadata, including its one canonical bucket. */
export const categoryDefinitions = sqliteTable("category_definitions", {
  name: text("name").primaryKey(),
  bucket: text("bucket").notNull(),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type CategoryDefinition = typeof categoryDefinitions.$inferSelect;

/** Managed, orthogonal transaction labels such as Vacation or Relationship. */
export const contexts = sqliteTable(
  "contexts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull().unique(),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("contexts_archived_idx").on(table.archived)],
);

export const transactionContexts = sqliteTable(
  "transaction_contexts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    transactionId: integer("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    contextId: integer("context_id")
      .notNull()
      .references(() => contexts.id, { onDelete: "cascade" }),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("transaction_contexts_pair_uidx").on(
      table.transactionId,
      table.contextId,
    ),
    index("transaction_contexts_transaction_idx").on(table.transactionId),
    index("transaction_contexts_context_idx").on(table.contextId),
  ],
);

export type Context = typeof contexts.$inferSelect;
export type TransactionContext = typeof transactionContexts.$inferSelect;

/**
 * Saved transaction templates, optionally recurring. `frequency`='none' means a
 * manual template. Scheduled templates carry an `anchorDate` (schedule start);
 * `lastPostedDate` tracks the latest occurrence already posted so due
 * occurrences can be recomputed on demand (no background worker).
 */
export const transactionTemplates = sqliteTable("transaction_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  category: text("category").notNull(),
  bucket: text("bucket").notNull(),
  entryType: text("entry_type").$type<EntryType>().notNull(),
  amount: text("amount").notNull(),
  frequency: text("frequency").notNull().default("none"),
  anchorDate: text("anchor_date"),
  lastPostedDate: text("last_posted_date"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type TransactionTemplate = typeof transactionTemplates.$inferSelect;

export const templateContexts = sqliteTable(
  "template_contexts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    templateId: integer("template_id")
      .notNull()
      .references(() => transactionTemplates.id, { onDelete: "cascade" }),
    contextId: integer("context_id")
      .notNull()
      .references(() => contexts.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("template_contexts_pair_uidx").on(
      table.templateId,
      table.contextId,
    ),
    index("template_contexts_template_idx").on(table.templateId),
    index("template_contexts_context_idx").on(table.contextId),
  ],
);

export type TemplateContext = typeof templateContexts.$inferSelect;

/**
 * Recycle-bin operation log. Each row captures enough JSON snapshot to reverse a
 * recoverable action (delete, bulk edit, import-replace). Retention is applied
 * at read time; expired rows are purged on access. `undoneAt` marks a restored
 * op so it no longer appears as recoverable.
 */
export const undoOperations = sqliteTable("undo_operations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  itemCount: integer("item_count").notNull().default(0),
  payload: text("payload").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  undoneAt: text("undone_at"),
});

export type UndoOperation = typeof undoOperations.$inferSelect;

/** Generic key/value app settings (e.g. recycle-bin retention hours). */
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Reusable transactions-list views: a name + the saved query string. */
export const savedViews = sqliteTable("saved_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  query: text("query").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type SavedView = typeof savedViews.$inferSelect;

export const reimbursementRoles = ["outlay", "repayment"] as const;
export type ReimbursementRole = (typeof reimbursementRoles)[number];

export const reimbursementCases = sqliteTable(
  "reimbursement_cases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    person: text("person").notNull(),
    description: text("description").notNull().default(""),
    dueDate: text("due_date"),
    notes: text("notes").notNull().default(""),
    writtenOffAt: text("written_off_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("reimbursement_cases_person_idx").on(table.person),
    index("reimbursement_cases_due_date_idx").on(table.dueDate),
  ],
);

export const reimbursementAllocations = sqliteTable(
  "reimbursement_allocations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    caseId: integer("case_id")
      .notNull()
      .references(() => reimbursementCases.id, { onDelete: "cascade" }),
    transactionId: integer("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    role: text("role").$type<ReimbursementRole>().notNull(),
    amount: text("amount").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("reimbursement_allocations_transaction_uidx").on(
      table.transactionId,
    ),
    index("reimbursement_allocations_case_idx").on(table.caseId),
    index("reimbursement_allocations_role_idx").on(table.role),
  ],
);

export type ReimbursementCase = typeof reimbursementCases.$inferSelect;
export type ReimbursementAllocation =
  typeof reimbursementAllocations.$inferSelect;

// Informal liabilities only (friends, family, shared purchases, personal
// loans). This deliberately has no lender/account type, interest, minimum
// payment, statement, or recurrence fields, so it does not become a credit-card
// or scheduled-bill tracker.
export const personalDebtCases = sqliteTable(
  "personal_debt_cases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    creditor: text("creditor").notNull(),
    description: text("description").notNull().default(""),
    originalAmount: text("original_amount").notNull(),
    dueDate: text("due_date"),
    notes: text("notes").notNull().default(""),
    forgivenAt: text("forgiven_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("personal_debt_cases_creditor_idx").on(table.creditor),
    index("personal_debt_cases_due_date_idx").on(table.dueDate),
  ],
);

export const personalDebtPayments = sqliteTable(
  "personal_debt_payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    caseId: integer("case_id")
      .notNull()
      .references(() => personalDebtCases.id, { onDelete: "cascade" }),
    transactionId: integer("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    amount: text("amount").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("personal_debt_payments_transaction_uidx").on(
      table.transactionId,
    ),
    index("personal_debt_payments_case_idx").on(table.caseId),
  ],
);

export type PersonalDebtCase = typeof personalDebtCases.$inferSelect;
export type PersonalDebtPayment = typeof personalDebtPayments.$inferSelect;

/**
 * Actionable, manually-created reminders for financial follow-ups. A note may
 * point at a transaction, but it remains useful if that transaction is later
 * deleted (the foreign key is cleared rather than cascading the note).
 */
export const reviewNotes = sqliteTable(
  "review_notes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    details: text("details").notNull().default(""),
    reviewDate: text("review_date"),
    transactionId: integer("transaction_id").references(() => transactions.id, {
      onDelete: "set null",
    }),
    completedAt: text("completed_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("review_notes_completed_at_idx").on(table.completedAt),
    index("review_notes_review_date_idx").on(table.reviewDate),
    index("review_notes_transaction_idx").on(table.transactionId),
  ],
);

export type ReviewNote = typeof reviewNotes.$inferSelect;

export const subscriptionDecisionStatuses = ["confirmed", "dismissed"] as const;
export type SubscriptionDecisionStatus =
  (typeof subscriptionDecisionStatuses)[number];

/**
 * The user's verdict on a detected recurring pattern, plus any corrections to
 * what detection guessed. Keyed by the detection identifier rather than a
 * transaction, because a pattern is derived from many rows and owns no row of
 * its own. A row here never creates or edits transactions.
 */
export const subscriptionDecisions = sqliteTable(
  "subscription_decisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    identifier: text("identifier").notNull().unique(),
    status: text("status").notNull(),
    /** Overrides for what detection inferred; null means "use detection". */
    displayName: text("display_name"),
    cadence: text("cadence"),
    typicalAmount: text("typical_amount"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("subscription_decisions_status_idx").on(table.status)],
);

export type SubscriptionDecision = typeof subscriptionDecisions.$inferSelect;

/**
 * A subscription entered by hand because detection missed it — too few
 * charges, an inconsistent description, or simply not a pattern the scorer
 * recognises. It carries no amount history of its own: the charges come from
 * the linked transactions below, so a manual entry is grounded in real rows
 * rather than being a free-floating claim.
 */
export const manualSubscriptions = sqliteTable(
  "manual_subscriptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    cadence: text("cadence").notNull(),
    /** When the subscription began; may predate the earliest linked charge. */
    startDate: text("start_date"),
    /** Set only for one that has ended. */
    endDate: text("end_date"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    /** Overrides the charge derived from the linked transactions. */
    typicalAmount: text("typical_amount"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("manual_subscriptions_active_idx").on(table.active)],
);

/**
 * Which existing transactions make up a manual subscription. Deleting a
 * transaction removes its link and leaves the subscription, matching how
 * reimbursement and debt links behave.
 */
export const manualSubscriptionTransactions = sqliteTable(
  "manual_subscription_transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriptionId: integer("subscription_id")
      .notNull()
      .references(() => manualSubscriptions.id, { onDelete: "cascade" }),
    transactionId: integer("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("manual_subscription_transactions_uidx").on(
      table.subscriptionId,
      table.transactionId,
    ),
    index("manual_subscription_transactions_transaction_idx").on(
      table.transactionId,
    ),
  ],
);

export type ManualSubscription = typeof manualSubscriptions.$inferSelect;

/** Closed set of account kinds used to split assets from liabilities. */
export const netWorthAccountTypes = [
  "cash",
  "investment",
  "retirement",
  "liability",
  "other",
] as const;
export type NetWorthAccountType = (typeof netWorthAccountTypes)[number];

/**
 * Managed catalog of accounts that appear on net-worth snapshots. Rename and
 * archive in place; historical balances stay linked by id. Informal personal
 * debts and reimbursements are not accounts — add one here only if it should
 * count toward net worth.
 */
export const netWorthAccounts = sqliteTable(
  "net_worth_accounts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    institution: text("institution").notNull().default(""),
    type: text("type").$type<NetWorthAccountType>().notNull(),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("net_worth_accounts_name_uidx").on(table.name),
    index("net_worth_accounts_type_idx").on(table.type),
  ],
);

export type NetWorthAccount = typeof netWorthAccounts.$inferSelect;

/** One complete set of account balances on a calendar date. */
export const netWorthSnapshots = sqliteTable(
  "net_worth_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("net_worth_snapshots_date_uidx").on(table.date),
    index("net_worth_snapshots_date_idx").on(table.date),
  ],
);

export type NetWorthSnapshot = typeof netWorthSnapshots.$inferSelect;

/**
 * A single account's signed balance on a snapshot. Liabilities are stored
 * negative so net worth is the sum of every line.
 */
export const netWorthBalances = sqliteTable(
  "net_worth_balances",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => netWorthSnapshots.id, { onDelete: "cascade" }),
    accountId: integer("account_id")
      .notNull()
      .references(() => netWorthAccounts.id, { onDelete: "restrict" }),
    amount: text("amount").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("net_worth_balances_snapshot_account_uidx").on(
      table.snapshotId,
      table.accountId,
    ),
    index("net_worth_balances_account_idx").on(table.accountId),
  ],
);

export type NetWorthBalance = typeof netWorthBalances.$inferSelect;
