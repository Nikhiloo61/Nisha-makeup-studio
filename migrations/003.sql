CREATE TABLE `studio_records` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`data` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `bookings` ADD `minutes` integer DEFAULT 240 NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `packageInfo` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `coupon` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `change` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `reference` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `proof` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `rejection` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `paid` integer;--> statement-breakpoint
ALTER TABLE `bookings` ADD `refunded` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `ledger` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `due` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_reference_unique` ON `bookings` (`reference`);