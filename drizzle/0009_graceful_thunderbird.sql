CREATE TABLE `contexts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contexts_name_unique` ON `contexts` (`name`);--> statement-breakpoint
CREATE INDEX `contexts_archived_idx` ON `contexts` (`archived`);--> statement-breakpoint
CREATE TABLE `template_contexts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`template_id` integer NOT NULL,
	`context_id` integer NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `transaction_templates`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`context_id`) REFERENCES `contexts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `template_contexts_pair_uidx` ON `template_contexts` (`template_id`,`context_id`);--> statement-breakpoint
CREATE INDEX `template_contexts_template_idx` ON `template_contexts` (`template_id`);--> statement-breakpoint
CREATE INDEX `template_contexts_context_idx` ON `template_contexts` (`context_id`);--> statement-breakpoint
CREATE TABLE `transaction_contexts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`context_id` integer NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`context_id`) REFERENCES `contexts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transaction_contexts_pair_uidx` ON `transaction_contexts` (`transaction_id`,`context_id`);--> statement-breakpoint
CREATE INDEX `transaction_contexts_transaction_idx` ON `transaction_contexts` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `transaction_contexts_context_idx` ON `transaction_contexts` (`context_id`);