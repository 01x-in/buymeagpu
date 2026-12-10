CREATE TABLE `price_checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`gpu_id` text NOT NULL,
	`price_cents` integer NOT NULL,
	`source` text NOT NULL,
	`checked_at` integer NOT NULL,
	FOREIGN KEY (`gpu_id`) REFERENCES `gpus`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `price_checks_gpu_time` ON `price_checks` (`gpu_id`,`checked_at`);--> statement-breakpoint
ALTER TABLE `gpus` ADD `bestbuy_sku` text;