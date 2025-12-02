import { eq, and, desc, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, jobs, leads, permutations, results, InsertJob, InsertLead, InsertPermutation, InsertResult, scheduledJobs, InsertScheduledJob, apiUsage, InsertApiUsage } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByName(name: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(and(eq(users.name, name), eq(users.loginMethod, 'name'))).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(userId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createUser(user: InsertUser) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(users).values(user);
  return result[0].insertId;
}

export async function updateUserLastSignedIn(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, userId));
}

// ==================== JOB MANAGEMENT ====================

export async function createJob(userId: number, totalLeads: number, filename?: string, verificationMode: 'quick' | 'deep' = 'deep') {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(jobs).values({
    userId,
    totalLeads,
    filename: filename || null,
    verificationMode,
    status: "pending",
  });

  return result[0].insertId;
}

export async function getJobById(jobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  return result[0];
}

export async function getUserJobs(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(jobs).where(and(eq(jobs.userId, userId), isNull(jobs.deletedAt))).orderBy(desc(jobs.createdAt));
}

export async function getAllJobs() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(jobs).where(isNull(jobs.deletedAt)).orderBy(desc(jobs.createdAt));
}

export async function getApiUsageStats() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const today = new Date();
  const todayStr = today.toISOString().split('T')[0]; // YYYY-MM-DD format

  const result = await db.select().from(apiUsage).where(eq(apiUsage.date, todayStr));
  
  // Sum up API calls across all users for today
  const totalCallsUsed = result.reduce((sum, record) => sum + record.apiCallsUsed, 0);
  const dailyLimit = 500000;

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  return {
    callsUsed: totalCallsUsed,
    dailyLimit,
    remaining: dailyLimit - totalCallsUsed,
    resetTime: tomorrow,
  };
}

export async function updateJobProgress(jobId: number, updates: {
  processedLeads?: number;
  validCount?: number;
  catchAllCount?: number;
  invalidCount?: number;
  apiCallsUsed?: number;
  status?: "pending" | "processing" | "completed" | "failed" | "cancelled";
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(jobs).set(updates).where(eq(jobs.id, jobId));
}

export async function completeJob(jobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(jobs).set({ status: "completed", completedAt: new Date() }).where(eq(jobs.id, jobId));
}

export async function updateJobParent(jobId: number, parentJobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(jobs).set({ parentJobId }).where(eq(jobs.id, jobId));
}

export async function deleteJob(jobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(jobs).set({ deletedAt: new Date() }).where(eq(jobs.id, jobId));
}

// ==================== LEAD MANAGEMENT ====================

export async function createLeads(leadsData: InsertLead[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(leads).values(leadsData);
}

export async function getJobLeads(jobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(leads).where(eq(leads.jobId, jobId));
}

// ==================== PERMUTATION MANAGEMENT ====================

export async function createPermutation(permutationData: InsertPermutation) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(permutations).values(permutationData);
}

export async function createPermutations(permutationsData: InsertPermutation[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  if (permutationsData.length === 0) return;
  
  // Batch insert all permutations
  await db.insert(permutations).values(permutationsData);
}

export async function getLeadPermutations(leadId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(permutations).where(eq(permutations.leadId, leadId));
}

export async function updatePermutationVerification(permutationId: number, verification: {
  verificationStatus: "valid" | "invalid" | "catch-all" | "unknown";
  verificationCode?: string;
  verificationMessage?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(permutations).set({
    ...verification,
    verifiedAt: new Date(),
  }).where(eq(permutations.id, permutationId));
}

// ==================== RESULTS MANAGEMENT ====================

export async function createResult(resultData: InsertResult) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(results).values(resultData);
}

export async function getJobResults(jobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(results).where(eq(results.jobId, jobId));
}

export async function getJobResultsByStatus(jobId: number, status: "valid" | "catch-all" | "invalid") {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(results).where(
    and(
      eq(results.jobId, jobId),
      eq(results.verificationStatus, status)
    )
  );
}

// ==================== SCHEDULED JOBS MANAGEMENT ====================

export async function createScheduledJob(data: InsertScheduledJob) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(scheduledJobs).values(data);
  return result[0].insertId;
}

export async function getUserScheduledJobs(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(scheduledJobs).where(eq(scheduledJobs.userId, userId)).orderBy(desc(scheduledJobs.scheduledFor));
}

export async function getPendingScheduledJobs() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.select().from(scheduledJobs).where(
    and(
      eq(scheduledJobs.status, "pending"),
      // Get jobs scheduled for now or earlier
      // Note: This is a simplified check; in production, use proper timestamp comparison
    )
  );
}

export async function updateScheduledJobStatus(id: number, status: "pending" | "executed" | "cancelled", executedJobId?: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const updates: any = { status };
  if (status === "executed") {
    updates.executedAt = new Date();
    if (executedJobId) {
      updates.executedJobId = executedJobId;
    }
  }

  await db.update(scheduledJobs).set(updates).where(eq(scheduledJobs.id, id));
}

// ==================== API USAGE TRACKING ====================

export async function trackApiUsage(userId: number, apiCallsUsed: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

  // Try to update existing record for today
  const existing = await db.select().from(apiUsage).where(
    and(
      eq(apiUsage.userId, userId),
      eq(apiUsage.date, today)
    )
  ).limit(1);

  if (existing.length > 0) {
    // Update existing record
    await db.update(apiUsage).set({
      apiCallsUsed: existing[0].apiCallsUsed + apiCallsUsed,
      jobsCompleted: existing[0].jobsCompleted + 1,
    }).where(eq(apiUsage.id, existing[0].id));
  } else {
    // Create new record
    await db.insert(apiUsage).values({
      userId,
      date: today,
      apiCallsUsed,
      jobsCompleted: 1,
    });
  }
}

export async function getUserApiUsage(userId: number, startDate?: string, endDate?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  let query = db.select().from(apiUsage).where(eq(apiUsage.userId, userId));

  // Note: Date range filtering would require additional SQL logic
  // For now, return all records and filter in application code if needed

  return query.orderBy(desc(apiUsage.date));
}

export async function getTodayApiUsage(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const today = new Date().toISOString().split('T')[0];

  const result = await db.select().from(apiUsage).where(
    and(
      eq(apiUsage.userId, userId),
      eq(apiUsage.date, today)
    )
  ).limit(1);

  return result[0] || null;
}


// ==================== NOTIFICATION PREFERENCES ====================

export async function getNotificationPreferences(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const { notificationPreferences } = await import("../drizzle/schema");
  const result = await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)).limit(1);
  return result[0] || null;
}

export async function upsertNotificationPreferences(userId: number, preferences: {
  emailOnComplete?: boolean;
  emailOnFailed?: boolean;
  browserPushEnabled?: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const { notificationPreferences } = await import("../drizzle/schema");
  
  // Check if preferences exist
  const existing = await getNotificationPreferences(userId);
  
  if (existing) {
    // Update existing preferences
    await db.update(notificationPreferences)
      .set(preferences)
      .where(eq(notificationPreferences.userId, userId));
  } else {
    // Insert new preferences
    await db.insert(notificationPreferences).values({
      userId,
      emailOnComplete: preferences.emailOnComplete ?? true,
      emailOnFailed: preferences.emailOnFailed ?? true,
      browserPushEnabled: preferences.browserPushEnabled ?? false,
    });
  }
}
