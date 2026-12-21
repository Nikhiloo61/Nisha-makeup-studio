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
CREATE UNIQUE INDEX `bookings_slot_unique` ON `bookings` (`slot`);CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`salt` text NOT NULL,
	`digest` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_email_unique` ON `customers` (`email`);--> statement-breakpoint
CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`price` integer NOT NULL,
	`description` text NOT NULL,
	`photo` text,
	`created` integer NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`customer` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `bookings` ADD `customer` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `quoted` integer;
CREATE TABLE `payment_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`upi` text NOT NULL,
	`payee` text NOT NULL
);
