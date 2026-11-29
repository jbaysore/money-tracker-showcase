CREATE TABLE `transaction_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`category` text NOT NULL,
	`bucket` text NOT NULL,
	`entry_type` text NOT NULL,
	`amount` text NOT NULL,
	`frequency` text DEFAULT 'none' NOT NULL,
	`anchor_date` text,
	`last_posted_date` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
