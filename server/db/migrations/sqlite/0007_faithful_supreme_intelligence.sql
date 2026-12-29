CREATE TABLE `media_info` (
	`mediaId` text PRIMARY KEY NOT NULL,
	`description` text,
	`place` text,
	`region` text,
	`country` text,
	`dateTaken` text,
	`datePrecision` text,
	`tags` text,
	`searchText` text NOT NULL,
	`importedAt` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`mediaId`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `media_person` (
	`mediaId` text NOT NULL,
	`personId` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`mediaId`, `personId`),
	FOREIGN KEY (`mediaId`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`personId`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_media_person_personId` ON `media_person` (`personId`);--> statement-breakpoint
CREATE TABLE `person` (
	`id` text PRIMARY KEY NOT NULL,
	`projectId` text NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `person_slug_unique` ON `person` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_person_project_name` ON `person` (`projectId`,`name`);--> statement-breakpoint
ALTER TABLE `media` ADD `contentHash` text;--> statement-breakpoint
ALTER TABLE `media` ADD `exif` text;--> statement-breakpoint
CREATE INDEX `idx_media_albumId_contentHash` ON `media` (`albumId`,`contentHash`);