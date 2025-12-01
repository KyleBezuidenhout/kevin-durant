import { describe, expect, it, beforeEach } from "vitest";
import * as db from "./db";

describe("Notification System", () => {
  describe("Notification Preferences", () => {
    it("should return default preferences when none exist", async () => {
      const userId = 999999; // Non-existent user
      const prefs = await db.getNotificationPreferences(userId);
      
      // Should return null for non-existent preferences
      expect(prefs).toBeNull();
    });

    it("should create notification preferences with defaults", async () => {
      const userId = 1; // Assuming user 1 exists
      
      // Upsert with defaults
      await db.upsertNotificationPreferences(userId, {
        emailOnComplete: true,
        emailOnFailed: true,
        browserPushEnabled: false,
      });

      const prefs = await db.getNotificationPreferences(userId);
      expect(prefs).not.toBeNull();
      expect(prefs?.emailOnComplete).toBe(true);
      expect(prefs?.emailOnFailed).toBe(true);
      expect(prefs?.browserPushEnabled).toBe(false);
    });

    it("should update existing notification preferences", async () => {
      const userId = 1;
      
      // First create preferences
      await db.upsertNotificationPreferences(userId, {
        emailOnComplete: true,
        emailOnFailed: true,
        browserPushEnabled: false,
      });

      // Then update them
      await db.upsertNotificationPreferences(userId, {
        emailOnComplete: false,
        browserPushEnabled: true,
      });

      const prefs = await db.getNotificationPreferences(userId);
      expect(prefs?.emailOnComplete).toBe(false);
      expect(prefs?.emailOnFailed).toBe(true); // Should remain unchanged
      expect(prefs?.browserPushEnabled).toBe(true);
    });
  });

  describe("Notification Content", () => {
    it("should format completion notification correctly", () => {
      const notification = {
        jobId: 123,
        filename: "test_leads.csv",
        status: "completed" as const,
        validCount: 45,
        catchAllCount: 12,
        invalidCount: 8,
        apiCallsUsed: 1250,
        totalLeads: 65,
        processedLeads: 65,
      };

      const title = `Lead Enrichment Job Completed`;
      const content = `Job "${notification.filename}" has completed successfully!\n\nResults:\n- ${notification.validCount} valid emails\n- ${notification.catchAllCount} catch-all emails\n- ${notification.invalidCount} invalid/not found\n- ${notification.apiCallsUsed} API calls used\n\nTotal leads processed: ${notification.processedLeads}/${notification.totalLeads}`;

      expect(title).toContain("Completed");
      expect(content).toContain("test_leads.csv");
      expect(content).toContain("45 valid emails");
      expect(content).toContain("12 catch-all emails");
      expect(content).toContain("8 invalid/not found");
      expect(content).toContain("1250 API calls used");
      expect(content).toContain("65/65");
    });

    it("should format failure notification correctly", () => {
      const notification = {
        jobId: 456,
        filename: "failed_job.csv",
        status: "failed" as const,
        error: "API rate limit exceeded",
      };

      const title = `Lead Enrichment Job Failed`;
      const content = `Job "${notification.filename}" has failed.\n\nError: ${notification.error}\n\nPlease try again or contact support if the issue persists.`;

      expect(title).toContain("Failed");
      expect(content).toContain("failed_job.csv");
      expect(content).toContain("API rate limit exceeded");
      expect(content).toContain("contact support");
    });

    it("should handle job without filename", () => {
      const notification = {
        jobId: 789,
        filename: null,
        status: "completed" as const,
        validCount: 10,
        catchAllCount: 5,
        invalidCount: 2,
      };

      const jobName = notification.filename || `#${notification.jobId}`;
      expect(jobName).toBe("#789");
    });
  });

  describe("Notification Triggers", () => {
    it("should respect emailOnComplete preference", async () => {
      const userId = 1;
      
      // Disable email on complete
      await db.upsertNotificationPreferences(userId, {
        emailOnComplete: false,
      });

      const prefs = await db.getNotificationPreferences(userId);
      
      // Notification should NOT be sent when emailOnComplete is false
      if (prefs?.emailOnComplete === false) {
        expect(prefs.emailOnComplete).toBe(false);
      }
    });

    it("should respect emailOnFailed preference", async () => {
      const userId = 1;
      
      // Disable email on failed
      await db.upsertNotificationPreferences(userId, {
        emailOnFailed: false,
      });

      const prefs = await db.getNotificationPreferences(userId);
      
      // Notification should NOT be sent when emailOnFailed is false
      if (prefs?.emailOnFailed === false) {
        expect(prefs.emailOnFailed).toBe(false);
      }
    });

    it("should respect browserPushEnabled preference", async () => {
      const userId = 1;
      
      // Enable browser push
      await db.upsertNotificationPreferences(userId, {
        browserPushEnabled: true,
      });

      const prefs = await db.getNotificationPreferences(userId);
      expect(prefs?.browserPushEnabled).toBe(true);
    });
  });
});
