CREATE TABLE `contributions` (
	`id` text PRIMARY KEY NOT NULL,
	`goal_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text DEFAULT 'usd' NOT NULL,
	`supporter_name` text,
	`note` text,
	`stripe_checkout_session_id` text NOT NULL,
	`stripe_payment_intent_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contributions_stripe_checkout_session_id_unique` ON `contributions` (`stripe_checkout_session_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `contributions_stripe_payment_intent_id_unique` ON `contributions` (`stripe_payment_intent_id`);--> statement-breakpoint
CREATE INDEX `contributions_goal` ON `contributions` (`goal_id`);--> statement-breakpoint
CREATE TABLE `webhook_events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`received_at` integer NOT NULL
);
