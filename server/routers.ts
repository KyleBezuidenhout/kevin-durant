import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { generatePermutations, generateCorePermutations, generateAdditionalPermutations } from "./permutationEngine";
import VerificationService from "./verificationService";
import { TRPCError } from "@trpc/server";

// In-memory job processor (for MVP, can be replaced with a proper queue later)
const activeJobs = new Map<number, { status: string; cancel: boolean }>();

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
        leads: z.array(z.object({
          firstName: z.string(),
          lastName: z.string(),
          companyWebsite: z.string(),
          companySize: z.string().optional(),
          originalData: z.record(z.string(), z.any()).optional(),
        })),
      }))
      .mutation(async ({ ctx, input }) => {
        const { leads, filename } = input;
        
        const apiKey = process.env.MAIL_TESTER_API_KEY;
        
        if (!apiKey) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Mail Tester API key not configured",
          });
        }

        // Create job
        const jobId = await db.createJob(ctx.user.id, leads.length, filename);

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
        processJob(jobId, apiKey).catch(err => {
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

/**
 * Background job processor
 */
async function processJob(jobId: number, apiKey: string) {
  console.log(`[Job ${jobId}] Starting processing...`);

  // Mark job as active
  activeJobs.set(jobId, { status: 'processing', cancel: false });

  try {
    // Update job status
    await db.updateJobProgress(jobId, { status: 'processing' });

    // Get leads
    const leads = await db.getJobLeads(jobId);
    console.log(`[Job ${jobId}] Processing ${leads.length} leads`);

    // Initialize verification service with single API key
    const verificationService = new VerificationService(apiKey);

    let processedCount = 0;
    let validCount = 0;
    let catchAllCount = 0;
    let invalidCount = 0;
    let apiCallsUsed = 0;

    for (const lead of leads) {
      // Check for cancellation
      const activeJob = activeJobs.get(jobId);
      if (activeJob?.cancel) {
        console.log(`[Job ${jobId}] Cancelled by user`);
        break;
      }

      try {
        // HYBRID STRATEGY: Try 10 core patterns first
        const corePermutations = generateCorePermutations({
          firstName: lead.firstName,
          lastName: lead.lastName,
          companyWebsite: lead.companyWebsite,
          companySize: lead.companySize || undefined,
        });

        console.log(`[Job ${jobId}] Lead ${lead.id}: Verifying ${corePermutations.length} core patterns`);

        // Verify ALL core permutations (no early stopping)
        const coreResults = await verificationService.verifyAllPermutations(corePermutations);
        apiCallsUsed += coreResults.length;

        // Find all valid emails from core patterns (exclude 'unknown' status)
        const validResults = coreResults.filter(r => r.status === 'valid');
        const catchAllResults = coreResults.filter(r => r.status === 'catch-all');

        let bestResult = null;

        if (validResults.length > 0) {
          // DEDUPLICATION: Pick highest-scoring valid email
          bestResult = validResults.reduce((best, current) => 
            current.score > best.score ? current : best
          );
          validCount++;
        } else if (catchAllResults.length > 0) {
          // No valid found in core, pick highest-scoring catch-all
          bestResult = catchAllResults.reduce((best, current) => 
            current.score > best.score ? current : best
          );
          catchAllCount++;
        } else {
          // No valid or catch-all in core patterns, try additional 16 patterns
          console.log(`[Job ${jobId}] Lead ${lead.id}: No valid in core, trying ${16} additional patterns`);
          
          const additionalPermutations = generateAdditionalPermutations({
            firstName: lead.firstName,
            lastName: lead.lastName,
            companyWebsite: lead.companyWebsite,
            companySize: lead.companySize || undefined,
          });

          const additionalResults = await verificationService.verifyAllPermutations(additionalPermutations);
          apiCallsUsed += additionalResults.length;

          const additionalValidResults = additionalResults.filter(r => r.status === 'valid');
          const additionalCatchAllResults = additionalResults.filter(r => r.status === 'catch-all');

          if (additionalValidResults.length > 0) {
            bestResult = additionalValidResults.reduce((best, current) => 
              current.score > best.score ? current : best
            );
            validCount++;
          } else if (additionalCatchAllResults.length > 0) {
            bestResult = additionalCatchAllResults.reduce((best, current) => 
              current.score > best.score ? current : best
            );
            catchAllCount++;
          } else {
            // No valid or catch-all found in any pattern
            invalidCount++;
          }
        }

        // Create result in database
        if (bestResult) {
          await db.createResult({
            jobId,
            leadId: lead.id,
            firstName: lead.firstName,
            lastName: lead.lastName,
            companyWebsite: lead.companyWebsite,
            companySize: lead.companySize,
            originalData: lead.originalData,
            email: bestResult.email,
            pattern: bestResult.pattern,
            score: bestResult.score,
            verificationStatus: bestResult.status as 'valid' | 'catch-all' | 'invalid', // Type assertion safe here since we filtered
            mxRecord: bestResult.mx || null,
          });
        } else {
          await db.createResult({
            jobId,
            leadId: lead.id,
            firstName: lead.firstName,
            lastName: lead.lastName,
            companyWebsite: lead.companyWebsite,
            companySize: lead.companySize,
            originalData: lead.originalData,
            email: null,
            pattern: null,
            score: null,
            verificationStatus: 'invalid',
            mxRecord: null,
          });
        }

        processedCount++;

        // Update progress
        await db.updateJobProgress(jobId, {
          processedLeads: processedCount,
          validCount,
          catchAllCount,
          invalidCount,
          apiCallsUsed,
        });

        console.log(`[Job ${jobId}] Progress: ${processedCount}/${leads.length} (${validCount} valid, ${catchAllCount} catch-all, ${invalidCount} invalid)`);
      } catch (error: any) {
        console.error(`[Job ${jobId}] Error processing lead ${lead.id}:`, error);
        // Continue with next lead
      }
    }

    // Complete job
    await db.completeJob(jobId);
    activeJobs.delete(jobId);

    console.log(`[Job ${jobId}] Completed! Final: ${validCount} valid, ${catchAllCount} catch-all, ${invalidCount} invalid`);

    // Send notification to owner
    try {
      const job = await db.getJobById(jobId);
      const prefs = await db.getNotificationPreferences(job.userId);
      
      if (prefs?.emailOnComplete !== false) {
        const { notifyOwner } = await import('./_core/notification');
        await notifyOwner({
          title: `Lead Enrichment Job Completed`,
          content: `Job "${job.filename || `#${jobId}`}" has completed successfully!\n\nResults:\n- ${validCount} valid emails\n- ${catchAllCount} catch-all emails\n- ${invalidCount} invalid/not found\n- ${apiCallsUsed} API calls used\n\nTotal leads processed: ${processedCount}/${leads.length}`,
        });
      }
    } catch (notifError) {
      console.error(`[Job ${jobId}] Failed to send completion notification:`, notifError);
    }
  } catch (error: any) {
    console.error(`[Job ${jobId}] Fatal error:`, error);
    await db.updateJobProgress(jobId, { status: 'failed' });
    activeJobs.delete(jobId);

    // Send failure notification to owner
    try {
      const job = await db.getJobById(jobId);
      const prefs = await db.getNotificationPreferences(job.userId);
      
      if (prefs?.emailOnFailed !== false) {
        const { notifyOwner } = await import('./_core/notification');
        await notifyOwner({
          title: `Lead Enrichment Job Failed`,
          content: `Job "${job.filename || `#${jobId}`}" has failed.\n\nError: ${error.message || 'Unknown error'}\n\nPlease try again or contact support if the issue persists.`,
        });
      }
    } catch (notifError) {
      console.error(`[Job ${jobId}] Failed to send failure notification:`, notifError);
    }
  }
}
