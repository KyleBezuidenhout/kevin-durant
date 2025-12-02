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
import jwt from "jsonwebtoken";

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
    loginByName: publicProcedure
      .input(z.object({ name: z.string().min(1).max(100) }))
      .mutation(async ({ ctx, input }) => {
        const { name } = input;
        
        // Find or create user by name
        let user = await db.getUserByName(name);
        
        if (!user) {
          // Create new user with name-based openId
          const openId = `name_${name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
          const isAdmin = name === 'Admin 101';
          const userId = await db.createUser({
            openId,
            name,
            email: null,
            loginMethod: 'name',
            role: isAdmin ? 'admin' : 'user',
          });
          user = await db.getUserById(userId);
        }
        
        if (!user) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create user' });
        }
        
        // Update last signed in
        await db.updateUserLastSignedIn(user.id);
        
        // Set session cookie
        const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: '30d' });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, cookieOptions);
        
        return { user };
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

    // Get user's jobs
    list: protectedProcedure.query(async ({ ctx }) => {
      return await db.getUserJobs(ctx.user.id);
    }),

    // Get all jobs (admin only)
    listAll: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== 'admin') {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
      }
      return await db.getAllJobs();
    }),

    // Get API usage stats (admin only)
    apiUsageStats: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== 'admin') {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
      }
      return await db.getApiUsageStats();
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

    // Re-run failed leads from Quick mode in Deep mode
    rerunInDeepMode: protectedProcedure
      .input(z.object({ jobId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        if (job.verificationMode !== 'quick') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Can only re-run Quick mode jobs' });
        }

        if (job.status !== 'completed') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Job must be completed first' });
        }

        const apiKey = process.env.MAIL_TESTER_API_KEY;
        if (!apiKey) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'API key not configured' });
        }

        // Get all leads from original job
        const allLeads = await db.getJobLeads(input.jobId);
        
        // Get results to identify which leads failed
        const results = await db.getJobResults(input.jobId);
        const validLeadIds = new Set(results.filter(r => r.verificationStatus === 'valid').map(r => r.leadId));
        
        // Filter to only failed leads (no valid email found)
        const failedLeads = allLeads.filter(lead => !validLeadIds.has(lead.id));

        if (failedLeads.length === 0) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'No failed leads to re-run' });
        }

        // Create new job for failed leads in Deep mode
        const newJobId = await db.createJob(
          ctx.user.id,
          failedLeads.length,
          `${job.filename || 'Untitled'} (Re-run)`,
          'deep'
        );

        // Update new job to reference parent
        await db.updateJobParent(newJobId, input.jobId);

        // Copy failed leads to new job
        const leadsData = failedLeads.map(lead => ({
          jobId: newJobId,
          firstName: lead.firstName,
          lastName: lead.lastName,
          companyWebsite: lead.companyWebsite,
          companySize: lead.companySize || null,
          originalData: lead.originalData,
        }));
        await db.createLeads(leadsData);

        // Start background processing with isRerun=true to only check additional 16 patterns
        processJob(newJobId, apiKey, 'deep', true).catch(err => {
          console.error(`[Job ${newJobId}] Processing error:`, err);
          db.updateJobProgress(newJobId, { status: 'failed' });
        });

        return { jobId: newJobId, failedLeadsCount: failedLeads.length };
      }),

    // Delete a job (soft delete)
    delete: protectedProcedure
      .input(z.object({ jobId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);

        if (!job || job.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }

        await db.deleteJob(input.jobId);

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

