CREATE TABLE `personal_debt_cases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`creditor` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`original_amount` text NOT NULL,
	`due_date` text,
	`notes` text DEFAULT '' NOT NULL,
	`forgiven_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `personal_debt_cases_creditor_idx` ON `personal_debt_cases` (`creditor`);--> statement-breakpoint
CREATE INDEX `personal_debt_cases_due_date_idx` ON `personal_debt_cases` (`due_date`);--> statement-breakpoint
CREATE TABLE `personal_debt_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`case_id` integer NOT NULL,
	`transaction_id` integer NOT NULL,
	`amount` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `personal_debt_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `personal_debt_payments_transaction_uidx` ON `personal_debt_payments` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `personal_debt_payments_case_idx` ON `personal_debt_payments` (`case_id`);