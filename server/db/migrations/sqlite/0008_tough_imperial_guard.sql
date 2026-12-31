CREATE TABLE `project_invitation` (
	`email` text NOT NULL,
	`project_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`email`, `project_id`),
	FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Signing in was open to anyone: end the sessions of users without a project
DELETE FROM `auth_session` WHERE `user_id` NOT IN (SELECT `user_id` FROM `project_membership`);
