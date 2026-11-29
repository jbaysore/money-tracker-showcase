CREATE TABLE `subscription_decisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`identifier` text NOT NULL,
	`status` text NOT NULL,
	`display_name` text,
	`cadence` text,
	`typical_amount` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subscription_decisions_identifier_unique` ON `subscription_decisions` (`identifier`);--> statement-breakpoint
CREATE INDEX `subscription_decisions_status_idx` ON `subscription_decisions` (`status`);