ALTER TABLE `profiles` ADD `stripe_payouts_enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `stripe_status_at` integer DEFAULT 0 NOT NULL;