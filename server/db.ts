import { eq, and, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, jobs, leads, permutations, results, InsertJob, InsertLead, InsertPermutation, InsertResult } from "../drizzle/schema";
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

// ==================== JOB MANAGEMENT ====================

export async function createJob(userId: number, totalLeads: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(jobs).values({
    userId,
    totalLeads,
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

  return db.select().from(jobs).where(eq(jobs.userId, userId)).orderBy(desc(jobs.createdAt));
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

  await db.update(jobs).set({
    status: "completed",
    completedAt: new Date(),
  }).where(eq(jobs.id, jobId));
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

export async function createPermutations(permutationsData: InsertPermutation[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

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
