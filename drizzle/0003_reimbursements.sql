CREATE TABLE `reimbursement_allocations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`case_id` integer NOT NULL,
	`transaction_id` integer NOT NULL,
	`role` text NOT NULL,
	`amount` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `reimbursement_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reimbursement_allocations_transaction_uidx` ON `reimbursement_allocations` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `reimbursement_allocations_case_idx` ON `reimbursement_allocations` (`case_id`);--> statement-breakpoint
CREATE INDEX `reimbursement_allocations_role_idx` ON `reimbursement_allocations` (`role`);--> statement-breakpoint
CREATE TABLE `reimbursement_cases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`person` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`due_date` text,
	`notes` text DEFAULT '' NOT NULL,
	`written_off_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reimbursement_cases_person_idx` ON `reimbursement_cases` (`person`);--> statement-breakpoint
CREATE INDEX `reimbursement_cases_due_date_idx` ON `reimbursement_cases` (`due_date`);