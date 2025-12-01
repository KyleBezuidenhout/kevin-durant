CREATE TABLE `jobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`status` enum('pending','processing','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
	`totalLeads` int NOT NULL DEFAULT 0,
	`processedLeads` int NOT NULL DEFAULT 0,
	`validCount` int NOT NULL DEFAULT 0,
	`catchAllCount` int NOT NULL DEFAULT 0,
	`invalidCount` int NOT NULL DEFAULT 0,
	`apiCallsUsed` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	CONSTRAINT `jobs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leads` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`firstName` varchar(255) NOT NULL,
	`lastName` varchar(255) NOT NULL,
	`companyWebsite` varchar(500) NOT NULL,
	`companySize` varchar(50),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `leads_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permutations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`leadId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`pattern` varchar(100) NOT NULL,
	`score` int NOT NULL,
	`verificationStatus` enum('pending','valid','invalid','catch-all','unknown') NOT NULL DEFAULT 'pending',
	`verificationCode` varchar(50),
	`verificationMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`verifiedAt` timestamp,
	CONSTRAINT `permutations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `results` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`leadId` int NOT NULL,
	`firstName` varchar(255) NOT NULL,
	`lastName` varchar(255) NOT NULL,
	`companyWebsite` varchar(500) NOT NULL,
	`companySize` varchar(50),
	`email` varchar(320),
	`pattern` varchar(100),
	`score` int,
	`verificationStatus` enum('valid','catch-all','invalid') NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `results_id` PRIMARY KEY(`id`)
);
