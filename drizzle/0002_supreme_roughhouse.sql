CREATE TABLE `leaderboard_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`subject` text NOT NULL,
	`display_name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `leaderboard_identity` ON `leaderboard_accounts` (`provider`,`subject`);--> statement-breakpoint
CREATE TABLE `leaderboard_best` (
	`board` text NOT NULL,
	`account_id` text NOT NULL,
	`run_id` text NOT NULL,
	`completed_at` text NOT NULL,
	`mp` integer NOT NULL,
	`wins` integer NOT NULL,
	`rank` integer NOT NULL,
	`sb` real NOT NULL,
	`bp` real NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `leaderboard_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`run_id`) REFERENCES `leaderboard_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `leaderboard_best_account` ON `leaderboard_best` (`board`,`account_id`);--> statement-breakpoint
CREATE INDEX `leaderboard_best_order` ON `leaderboard_best` (`board`,"mp" desc,"wins" desc,`rank`,"sb" desc,"bp" desc,`completed_at`,`run_id`);--> statement-breakpoint
CREATE TABLE `leaderboard_codes` (
	`hash` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`client_challenge` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `leaderboard_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `leaderboard_codes_expiry` ON `leaderboard_codes` (`expires_at`);--> statement-breakpoint
CREATE TABLE `leaderboard_oauth` (
	`hash` text PRIMARY KEY NOT NULL,
	`verifier` text NOT NULL,
	`return_to` text NOT NULL,
	`client_challenge` text NOT NULL,
	`client_state` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `leaderboard_oauth_expiry` ON `leaderboard_oauth` (`expires_at`);--> statement-breakpoint
CREATE TABLE `leaderboard_rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `leaderboard_rate_limits_expiry` ON `leaderboard_rate_limits` (`expires_at`);--> statement-breakpoint
CREATE TABLE `leaderboard_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`seed` integer NOT NULL,
	`difficulty` text NOT NULL,
	`format` text NOT NULL,
	`catalogue_release` text NOT NULL,
	`rules_version` text NOT NULL,
	`opponent_policy` text NOT NULL,
	`replay_version` integer NOT NULL,
	`issued_at` integer NOT NULL,
	`status` text DEFAULT 'issued' NOT NULL,
	`completed_at` text,
	`mp` integer,
	`wins` integer,
	`rank` integer,
	`sb` real,
	`bp` real,
	`replay_wall_ms` real,
	`decisions` text,
	FOREIGN KEY (`account_id`) REFERENCES `leaderboard_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `leaderboard_sessions` (
	`hash` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `leaderboard_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `leaderboard_sessions_expiry` ON `leaderboard_sessions` (`expires_at`);