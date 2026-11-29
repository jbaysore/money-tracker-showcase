CREATE TABLE `manual_subscription_transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`subscription_id` integer NOT NULL,
	`transaction_id` integer NOT NULL,
	FOREIGN KEY (`subscription_id`) REFERENCES `manual_subscriptions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `manual_subscription_transactions_uidx` ON `manual_subscription_transactions` (`subscription_id`,`transaction_id`);--> statement-breakpoint
CREATE INDEX `manual_subscription_transactions_transaction_idx` ON `manual_subscription_transactions` (`transaction_id`);--> statement-breakpoint
CREATE TABLE `manual_subscriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`cadence` text NOT NULL,
	`start_date` text,
	`end_date` text,
	`active` integer DEFAULT true NOT NULL,
	`typical_amount` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `manual_subscriptions_active_idx` ON `manual_subscriptions` (`active`);