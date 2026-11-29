CREATE TABLE `review_notes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`review_date` text,
	`transaction_id` integer,
	`completed_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `review_notes_completed_at_idx` ON `review_notes` (`completed_at`);--> statement-breakpoint
CREATE INDEX `review_notes_review_date_idx` ON `review_notes` (`review_date`);--> statement-breakpoint
CREATE INDEX `review_notes_transaction_idx` ON `review_notes` (`transaction_id`);