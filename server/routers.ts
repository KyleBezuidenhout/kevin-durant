import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { generatePermutations, generateCorePermutations, generateAdditionalPermutations } from "./permutationEngine";
import VerificationService from "./verificationService";
import { TRPCError } from "@trpc/server";
import { processJob, activeJobs } from "./jobProcessor";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  jobs: router({
    // Create a new enrichment job
    create: protectedProcedure
      .input(z.object({
        filename: z.string().optional(),
        verificationMode: z.enum(['quick', 'deep']).default('deep'),
        leads: z.array(z.object({
          firstName: z.string(),
          lastName: z.string(),
          companyWebsite: z.string(),
          companySize: z.string().optional(),
          originalData: z.record(z.string(), z.any()).optional(),
        })),
      }))
      .mutation(async ({ ctx, input }) => {
        const { leads, filename, verificationMode } = input;
        
        const apiKey = process.env.MAIL_TESTER_API_KEY;
        
        if (!apiKey) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Mail Tester API key not configured",
          });
        }

        // Create job
        const jobId = await db.createJob(ctx.user.id, leads.length, filename, verificationMode);

        // Store leads
        const leadsData = leads.map(lead => ({
          jobId,
          firstName: lead.firstName,
          lastName: lead.lastName,
          companyWebsite: lead.companyWebsite,
          companySize: lead.companySize || null,
          originalData: lead.originalData ? JSON.stringify(lead.originalData) : null,
        }));
        await db.createLeads(leadsData);

        // Start background processing
        processJob(jobId, apiKey, verificationMode).catch(err => {
          console.error(`[Job ${jobId}] Processing error:`, err);
          db.updateJobProgress(jobId, { status: 'failed' });
        });

        return { jobId };
      }),

    // Get job status
    get: protectedProcedure
      .input(z.object({ jobId: z.number() }))
      .query(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        return job;
      }),

    // List user's jobs
    list: protectedProcedure
      .query(async ({ ctx }) => {
        return db.getUserJobs(ctx.user.id);
      }),

    // Cancel a job
    cancel: protectedProcedure
      .input(z.object({ jobId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        // Mark for cancellation
        const activeJob = activeJobs.get(input.jobId);
        if (activeJob) {
          activeJob.cancel = true;
        }

        await db.updateJobProgress(input.jobId, { status: 'cancelled' });

        return { success: true };
      }),
  }),

  results: router({
    // Get job results
    get: protectedProcedure
      .input(z.object({ jobId: z.number() }))
      .query(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        const results = await db.getJobResults(input.jobId);
        return results;
      }),

    // Get results by status
    getByStatus: protectedProcedure
      .input(z.object({
        jobId: z.number(),
        status: z.enum(['valid', 'catch-all', 'invalid']),
      }))
      .query(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        const results = await db.getJobResultsByStatus(input.jobId, input.status);
        return results;
      }),

    // Export results as CSV
    exportCSV: protectedProcedure
      .input(z.object({
        jobId: z.number(),
        status: z.enum(['all', 'valid', 'catch-all', 'invalid']).optional(),
      }))
      .query(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        let results;
        if (input.status && input.status !== 'all') {
          results = await db.getJobResultsByStatus(input.jobId, input.status);
        } else {
          results = await db.getJobResults(input.jobId);
        }

        // Generate CSV with all original columns + Email + Verification Status + MX Record
        let headers: string[] = [];
        let rows: string[][] = [];

        if (results.length > 0 && results[0].originalData) {
          // Parse originalData from first result to get column names
          const originalData = JSON.parse(results[0].originalData);
          const originalHeaders = Object.keys(originalData);
          
          // Headers: all original columns + Email + Verification Status + MX Record
          headers = [...originalHeaders, 'Email', 'Verification Status', 'MX Record'];
          
          // Rows: all original values + email + status + mx
          rows = results.map(r => {
            const original = r.originalData ? JSON.parse(r.originalData) : {};
            const originalValues = originalHeaders.map(h => original[h] || '');
            return [
              ...originalValues,
              r.email || 'no email found',
              r.verificationStatus,
              r.mxRecord || '',
            ];
          });
        } else {
          // Fallback to basic columns if no originalData
          headers = ['First Name', 'Last Name', 'Company Website', 'Company Size', 'Email', 'Verification Status', 'MX Record'];
          rows = results.map(r => [
            r.firstName,
            r.lastName,
            r.companyWebsite,
            r.companySize || '',
            r.email || 'no email found',
            r.verificationStatus,
            r.mxRecord || '',
          ]);
        }

        const csv = [
          headers.join(','),
          ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
        ].join('\n');

        return { csv };
      }),
  }),

  usage: router({
    getToday: protectedProcedure.query(async ({ ctx }) => {
      return db.getTodayApiUsage(ctx.user.id);
    }),
    getWeek: protectedProcedure.query(async ({ ctx }) => {
      const usage = await db.getUserApiUsage(ctx.user.id);
      return usage.slice(0, 7);
    }),
    getMonth: protectedProcedure.query(async ({ ctx }) => {
      const usage = await db.getUserApiUsage(ctx.user.id);
      return usage.slice(0, 30);
    }),
  }),

  notifications: router({
    getPreferences: protectedProcedure.query(async ({ ctx }) => {
      const prefs = await db.getNotificationPreferences(ctx.user.id);
      // Return default preferences if none exist
      return prefs || {
        emailOnComplete: true,
        emailOnFailed: true,
        browserPushEnabled: false,
      };
    }),
    updatePreferences: protectedProcedure
      .input(z.object({
        emailOnComplete: z.boolean().optional(),
        emailOnFailed: z.boolean().optional(),
        browserPushEnabled: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await db.upsertNotificationPreferences(ctx.user.id, input);
        return { success: true };
      }),
  }),

  scheduling: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserScheduledJobs(ctx.user.id);
    }),
    create: protectedProcedure
      .input(z.object({
        scheduledFor: z.string(),
        jobData: z.object({
          leads: z.array(z.object({
            firstName: z.string(),
            lastName: z.string(),
            companyWebsite: z.string(),
            companySize: z.string().optional(),
          })),
        }),
      }))
      .mutation(async ({ ctx, input }) => {
        const id = await db.createScheduledJob({
          userId: ctx.user.id,
          scheduledFor: new Date(input.scheduledFor),
          jobData: JSON.stringify(input.jobData),
        });
        return { id };
      }),
    cancel: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await db.updateScheduledJobStatus(input.id, "cancelled");
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;

// Note: processJob is now imported from ./jobProcessor.ts
// (removed inline implementation to match Google Sheets workflow)

