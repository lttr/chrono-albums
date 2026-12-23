-- Projects with several owners keep the earliest one, the others become members
UPDATE `project_membership` SET `role` = 'member'
WHERE `role` = 'owner' AND EXISTS (
	SELECT 1 FROM `project_membership` AS `earlier`
	WHERE `earlier`.`project_id` = `project_membership`.`project_id`
		AND `earlier`.`role` = 'owner'
		AND (`earlier`.`created_at`, `earlier`.`user_id`) < (`project_membership`.`created_at`, `project_membership`.`user_id`)
);--> statement-breakpoint
-- Projects without an owner get the oldest user account, promoted if it is already a member
INSERT INTO `project_membership` (`user_id`, `project_id`, `role`)
SELECT (SELECT `id` FROM `auth_user` ORDER BY `created_at`, `id` LIMIT 1), `project`.`id`, 'owner'
FROM `project`
WHERE EXISTS (SELECT 1 FROM `auth_user`) AND NOT EXISTS (
	SELECT 1 FROM `project_membership` AS `m`
	WHERE `m`.`project_id` = `project`.`id` AND `m`.`role` = 'owner'
)
ON CONFLICT (`user_id`, `project_id`) DO UPDATE SET `role` = 'owner';--> statement-breakpoint
CREATE UNIQUE INDEX `idx_project_single_owner` ON `project_membership` (`project_id`) WHERE role = 'owner';