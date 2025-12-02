/**
 * Background Job Processor - OPTIMIZED
 * Matches Google Sheets workflow with batched verification:
 * 1. Generate ALL permutations for ALL leads
 * 2. Verify in batches of 165 (rate limit)
 * 3. Store results during rate limit waits
 * 4. Deduplicate to find best email per lead
 * 5. Store deduplicated results
 */

import VerificationService from './verificationService';
import { generateAllPermutations, generateCorePermutations, generateAdditionalPermutations } from './permutationEngine';
import * as db from './db';

interface ActiveJob {
  status: 'processing' | 'completed' | 'failed' | 'cancelled';
  cancel: boolean;
}

export const activeJobs = new Map<number, ActiveJob>();

const BATCH_SIZE = 165; // Ultimate plan rate limit with 5-request buffer

export async function processJob(jobId: number, apiKey: string, verificationMode: 'quick' | 'deep' = 'deep', isRerun: boolean = false) {
  console.log(`[Job ${jobId}] Starting processing with ${verificationMode} mode${isRerun ? ' (re-run - additional patterns only)' : ''}...`);

  // Mark job as active
  activeJobs.set(jobId, { status: 'processing', cancel: false });

  try {
    // Update job status
    await db.updateJobProgress(jobId, { status: 'processing' });

    // Get leads
    const leads = await db.getJobLeads(jobId);
    console.log(`[Job ${jobId}] Processing ${leads.length} leads`);

    // Initialize verification service
    const verificationService = new VerificationService(apiKey);

    // PHASE 1: Generate ALL permutations for ALL leads
    console.log(`[Job ${jobId}] Phase 1: Generating permutations...`);
    const allPermutations: Array<{
      leadId: number;
      email: string;
      pattern: string;
      score: number;
    }> = [];

    for (const lead of leads) {
      let permutations;
      
      if (verificationMode === 'quick') {
        // Quick mode: 10 core patterns
        permutations = generateCorePermutations({
          firstName: lead.firstName,
          lastName: lead.lastName,
          companyWebsite: lead.companyWebsite,
          companySize: lead.companySize || undefined,
        });
      } else if (isRerun) {
        // Deep mode re-run: only 16 additional patterns (10 already checked in Quick mode)
        permutations = generateAdditionalPermutations({
          firstName: lead.firstName,
          lastName: lead.lastName,
          companyWebsite: lead.companyWebsite,
          companySize: lead.companySize || undefined,
        });
      } else {
        // Deep mode fresh: all 26 patterns
        permutations = generateAllPermutations({
          firstName: lead.firstName,
          lastName: lead.lastName,
          companyWebsite: lead.companyWebsite,
          companySize: lead.companySize || undefined,
        });
      }

      permutations.forEach(p => {
        allPermutations.push({
          leadId: lead.id,
          ...p,
        });
      });
    }

    console.log(`[Job ${jobId}] Generated ${allPermutations.length} total permutations for ${leads.length} leads`);

    // PHASE 2: Verify ALL permutations in batches
    console.log(`[Job ${jobId}] Phase 2: Verifying in batches of ${BATCH_SIZE}...`);
    let verifiedCount = 0;
    let apiCallsUsed = 0;
    const allResults: Array<{
      leadId: number;
      email: string;
      pattern: string;
      score: number;
      status: 'valid' | 'invalid' | 'catch-all' | 'unknown';
      code: string | null;
      message: string | null;
      mx: string | null;
    }> = [];

    // Process in batches
    for (let i = 0; i < allPermutations.length; i += BATCH_SIZE) {
      // Check for cancellation
      const activeJob = activeJobs.get(jobId);
      if (activeJob?.cancel) {
        console.log(`[Job ${jobId}] Cancelled by user`);
        break;
      }

      const batch = allPermutations.slice(i, i + BATCH_SIZE);
      console.log(`[Job ${jobId}] Verifying batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(allPermutations.length / BATCH_SIZE)} (${batch.length} emails)...`);

      // Verify batch (sequential within batch to respect rate limit)
      const batchResults = [];
      for (const perm of batch) {
        try {
          const result = await verificationService.verifyEmail(perm.email);
          apiCallsUsed++;

          batchResults.push({
            leadId: perm.leadId,
            email: perm.email,
            pattern: perm.pattern,
            score: perm.score,
            status: result.status,
            code: result.code || null,
            message: result.message || null,
            mx: result.mx || null,
          });

          verifiedCount++;
        } catch (error: any) {
          console.error(`[Job ${jobId}] Error verifying ${perm.email}:`, error.message);
          batchResults.push({
            leadId: perm.leadId,
            email: perm.email,
            pattern: perm.pattern,
            score: perm.score,
            status: 'unknown' as const,
            code: null,
            message: error.message,
            mx: null,
          });
        }
      }

      allResults.push(...batchResults);

      // PHASE 3: Store batch results in database (during rate limit wait if applicable)
      console.log(`[Job ${jobId}] Storing ${batchResults.length} results in database...`);
      
      const permutationsToInsert = batchResults.map(r => ({
        leadId: r.leadId,
        email: r.email,
        pattern: r.pattern,
        score: r.score,
        verificationStatus: r.status,
        verificationCode: r.code,
        verificationMessage: r.message,
        mxRecord: r.mx,
        verifiedAt: new Date(),
      }));

      await db.createPermutations(permutationsToInsert);

      // Update progress
      await db.updateJobProgress(jobId, {
        processedLeads: Math.floor((verifiedCount / allPermutations.length) * leads.length),
        apiCallsUsed,
      });

      console.log(`[Job ${jobId}] Progress: ${verifiedCount}/${allPermutations.length} verified`);
    }

    console.log(`[Job ${jobId}] Phase 2 complete: Verified ${verifiedCount} permutations`);

    // PHASE 4: Deduplicate - find best email per lead
    console.log(`[Job ${jobId}] Phase 4: Deduplicating...`);
    let validCount = 0;
    let catchAllCount = 0;
    let invalidCount = 0;

    for (const lead of leads) {
      // Get all verified permutations for this lead
      const leadPermutations = await db.getLeadPermutations(lead.id);

      // Filter by status priority: valid > catch-all > invalid
      const validPerms = leadPermutations.filter(p => p.verificationStatus === 'valid');
      const catchAllPerms = leadPermutations.filter(p => p.verificationStatus === 'catch-all');

      let bestPerm = null;
      let finalStatus: 'valid' | 'catch-all' | 'invalid' = 'invalid';

      if (validPerms.length > 0) {
        // Pick highest-scoring valid email
        bestPerm = validPerms.reduce((best, current) => 
          current.score > best.score ? current : best
        );
        finalStatus = 'valid';
        validCount++;
      } else if (catchAllPerms.length > 0) {
        // Pick highest-scoring catch-all email
        bestPerm = catchAllPerms.reduce((best, current) => 
          current.score > best.score ? current : best
        );
        finalStatus = 'catch-all';
        catchAllCount++;
      } else {
        // No valid or catch-all found
        invalidCount++;
      }

      // PHASE 5: Store deduplicated result
      await db.createResult({
        jobId,
        leadId: lead.id,
        firstName: lead.firstName,
        lastName: lead.lastName,
        companyWebsite: lead.companyWebsite,
        companySize: lead.companySize,
        originalData: lead.originalData,
        email: bestPerm?.email || null,
        pattern: bestPerm?.pattern || null,
        score: bestPerm?.score || null,
        verificationStatus: finalStatus,
        mxRecord: bestPerm?.mxRecord || null,
      });
    }

    console.log(`[Job ${jobId}] Deduplication complete: ${validCount} valid, ${catchAllCount} catch-all, ${invalidCount} invalid`);

    // Update final job stats
    await db.updateJobProgress(jobId, {
      processedLeads: leads.length,
      validCount,
      catchAllCount,
      invalidCount,
      apiCallsUsed,
    });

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
          content: `Job #${jobId} finished processing ${leads.length} leads.\n\nResults:\n- ${validCount} valid emails\n- ${catchAllCount} catch-all domains\n- ${invalidCount} invalid/not found\n- ${apiCallsUsed} API calls used`,
        });
      }
    } catch (notifError: any) {
      console.error(`[Job ${jobId}] Error sending notification:`, notifError);
      // Don't fail the job if notification fails
    }

  } catch (error: any) {
    console.error(`[Job ${jobId}] Fatal error:`, error);
    await db.updateJobProgress(jobId, { 
      status: 'failed'
    });
    activeJobs.delete(jobId);

    // Send failure notification
    try {
      const job = await db.getJobById(jobId);
      const prefs = await db.getNotificationPreferences(job.userId);
      
      if (prefs?.emailOnFailed !== false) {
        const { notifyOwner } = await import('./_core/notification');
        await notifyOwner({
          title: `Lead Enrichment Job Failed`,
          content: `Job #${jobId} failed with error: ${error.message}`,
        });
      }
    } catch (notifError: any) {
      console.error(`[Job ${jobId}] Error sending failure notification:`, notifError);
    }

    throw error;
  }
}
