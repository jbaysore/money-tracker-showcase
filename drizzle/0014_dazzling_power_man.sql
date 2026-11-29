CREATE TABLE `net_worth_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`institution` text DEFAULT '' NOT NULL,
	`type` text NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `net_worth_accounts_name_uidx` ON `net_worth_accounts` (`name`);--> statement-breakpoint
CREATE INDEX `net_worth_accounts_type_idx` ON `net_worth_accounts` (`type`);--> statement-breakpoint
CREATE TABLE `net_worth_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `net_worth_snapshots_date_uidx` ON `net_worth_snapshots` (`date`);--> statement-breakpoint
CREATE INDEX `net_worth_snapshots_date_idx` ON `net_worth_snapshots` (`date`);--> statement-breakpoint
CREATE TABLE `net_worth_balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`snapshot_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`amount` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `net_worth_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `net_worth_accounts`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `net_worth_balances_snapshot_account_uidx` ON `net_worth_balances` (`snapshot_id`,`account_id`);--> statement-breakpoint
CREATE INDEX `net_worth_balances_account_idx` ON `net_worth_balances` (`account_id`);
