CREATE TABLE `gpus` (
	`id` text PRIMARY KEY NOT NULL,
	`maker` text NOT NULL,
	`name` text NOT NULL,
	`vram_gb` integer NOT NULL,
	`list_price_cents` integer NOT NULL,
	`current_price_cents` integer NOT NULL,
	`price_source` text DEFAULT 'list' NOT NULL,
	`price_checked_at` integer NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
