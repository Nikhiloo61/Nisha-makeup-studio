CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`venue` text NOT NULL,
	`service` text NOT NULL,
	`day` text NOT NULL,
	`time` text NOT NULL,
	`status` text NOT NULL,
	`slot` text,
	`amount` integer,
	`link` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_slot_unique` ON `bookings` (`slot`);