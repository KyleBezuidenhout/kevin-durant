import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, boolean, decimal } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Enrichment jobs table - tracks the status of each lead enrichment job
 */
export const jobs = mysqlTable("jobs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  parentJobId: int("parentJobId"),
  filename: varchar("filename", { length: 500 }),
  status: mysqlEnum("status", ["pending", "processing", "completed", "failed", "cancelled"]).default("pending").notNull(),
  verificationMode: mysqlEnum("verification_mode", ["quick", "deep"]).notNull().default("deep"),
  totalLeads: int("totalLeads").notNull().default(0),
  processedLeads: int("processedLeads").notNull().default(0),
  validCount: int("validCount").notNull().default(0),
  catchAllCount: int("catchAllCount").notNull().default(0),
  invalidCount: int("invalidCount").notNull().default(0),
  apiCallsUsed: int("apiCallsUsed").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  completedAt: timestamp("completedAt"),
  deletedAt: timestamp("deletedAt"),
});

export type Job = typeof jobs.$inferSelect;
export type InsertJob = typeof jobs.$inferInsert;

/**
 * Input leads table - stores the raw lead data uploaded by the user
 */
export const leads = mysqlTable("leads", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  firstName: varchar("firstName", { length: 255 }).notNull(),
  lastName: varchar("lastName", { length: 255 }).notNull(),
  companyWebsite: varchar("companyWebsite", { length: 500 }).notNull(),
  companySize: varchar("companySize", { length: 50 }),
  originalData: text("originalData"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Lead = typeof leads.$inferSelect;
export type InsertLead = typeof leads.$inferInsert;

/**
 * Email permutations table - stores all generated email permutations with scores
 */
export const permutations = mysqlTable("permutations", {
  id: int("id").autoincrement().primaryKey(),
  leadId: int("leadId").notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  pattern: varchar("pattern", { length: 100 }).notNull(),
  score: int("score").notNull(),
  verificationStatus: mysqlEnum("verificationStatus", ["pending", "valid", "invalid", "catch-all", "unknown"]).default("pending").notNull(),
  verificationCode: varchar("verificationCode", { length: 50 }),
  verificationMessage: text("verificationMessage"),
  mxRecord: varchar("mxRecord", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  verifiedAt: timestamp("verifiedAt"),
});

export type Permutation = typeof permutations.$inferSelect;
export type InsertPermutation = typeof permutations.$inferInsert;

/**
 * Results table - stores the final best email found for each lead
 */
export const results = mysqlTable("results", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  leadId: int("leadId").notNull(),
  firstName: varchar("firstName", { length: 255 }).notNull(),
  lastName: varchar("lastName", { length: 255 }).notNull(),
  companyWebsite: varchar("companyWebsite", { length: 500 }).notNull(),
  companySize: varchar("companySize", { length: 50 }),
  originalData: text("originalData"),
  email: varchar("email", { length: 320 }),
  pattern: varchar("pattern", { length: 100 }),
  score: int("score"),
  verificationStatus: mysqlEnum("verificationStatus", ["valid", "catch-all", "invalid"]).notNull(),
  mxRecord: varchar("mxRecord", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Result = typeof results.$inferSelect;
export type InsertResult = typeof results.$inferInsert;

/**
 * Scheduled jobs table - stores jobs scheduled for future execution
 */
export const scheduledJobs = mysqlTable("scheduledJobs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  scheduledFor: timestamp("scheduledFor").notNull(),
  status: mysqlEnum("status", ["pending", "executed", "cancelled"]).default("pending").notNull(),
  jobData: text("jobData").notNull(), // JSON string of job configuration
  executedJobId: int("executedJobId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  executedAt: timestamp("executedAt"),
});

export type ScheduledJob = typeof scheduledJobs.$inferSelect;
export type InsertScheduledJob = typeof scheduledJobs.$inferInsert;

/**
 * API usage tracking table - tracks daily API consumption
 */
export const apiUsage = mysqlTable("apiUsage", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  date: varchar("date", { length: 10 }).notNull(), // YYYY-MM-DD format
  apiCallsUsed: int("apiCallsUsed").notNull().default(0),
  jobsCompleted: int("jobsCompleted").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ApiUsage = typeof apiUsage.$inferSelect;
export type InsertApiUsage = typeof apiUsage.$inferInsert;

/**
 * User notification preferences table
 */
export const notificationPreferences = mysqlTable("notificationPreferences", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  emailOnComplete: boolean("emailOnComplete").default(true).notNull(),
  emailOnFailed: boolean("emailOnFailed").default(true).notNull(),
  browserPushEnabled: boolean("browserPushEnabled").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type NotificationPreference = typeof notificationPreferences.$inferSelect;
export type InsertNotificationPreference = typeof notificationPreferences.$inferInsert;
