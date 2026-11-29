ALTER TABLE `transactions` ADD `split_group_id` text;--> statement-breakpoint
CREATE INDEX `transactions_split_group_idx` ON `transactions` (`split_group_id`);