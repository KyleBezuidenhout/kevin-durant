import { toast } from "sonner";

export interface JobNotification {
  jobId: number;
  filename: string | null;
  status: "completed" | "failed";
  validCount?: number;
  catchAllCount?: number;
  invalidCount?: number;
  apiCallsUsed?: number;
  totalLeads?: number;
  processedLeads?: number;
  error?: string;
}

/**
 * Request browser notification permission
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!("Notification" in window)) {
    console.warn("Browser notifications not supported");
    return "denied";
  }

  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch (error) {
    console.error("Failed to request notification permission:", error);
    return "denied";
  }
}

/**
 * Show browser push notification
 */
export function showBrowserNotification(notification: JobNotification) {
  if (!("Notification" in window)) {
    console.warn("Browser notifications not supported");
    return;
  }

  if (Notification.permission !== "granted") {
    console.warn("Browser notification permission not granted");
    return;
  }

  const jobName = notification.filename || `Job #${notification.jobId}`;
  
  if (notification.status === "completed") {
    const title = "✅ Enrichment Job Completed";
    const body = `${jobName}\n\n` +
      `✓ ${notification.validCount || 0} valid emails\n` +
      `⚠ ${notification.catchAllCount || 0} catch-all\n` +
      `✗ ${notification.invalidCount || 0} invalid\n\n` +
      `Processed: ${notification.processedLeads || 0}/${notification.totalLeads || 0} leads`;

    new Notification(title, {
      body,
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      tag: `job-${notification.jobId}`,
      requireInteraction: false,
    });
  } else if (notification.status === "failed") {
    const title = "❌ Enrichment Job Failed";
    const body = `${jobName}\n\n${notification.error || "Unknown error occurred"}`;

    new Notification(title, {
      body,
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      tag: `job-${notification.jobId}`,
      requireInteraction: true,
    });
  }
}

/**
 * Show toast notification (when user is on the page)
 */
export function showToastNotification(notification: JobNotification) {
  const jobName = notification.filename || `Job #${notification.jobId}`;
  
  if (notification.status === "completed") {
    toast.success(`${jobName} completed!`, {
      description: `${notification.validCount || 0} valid, ${notification.catchAllCount || 0} catch-all, ${notification.invalidCount || 0} invalid`,
      duration: 5000,
    });
  } else if (notification.status === "failed") {
    toast.error(`${jobName} failed`, {
      description: notification.error || "Unknown error occurred",
      duration: 7000,
    });
  }
}

/**
 * Handle job completion notification (combines toast + browser push)
 */
export function notifyJobCompletion(notification: JobNotification, browserPushEnabled: boolean) {
  // Always show toast if user is on the page
  showToastNotification(notification);

  // Show browser push if enabled and permission granted
  if (browserPushEnabled) {
    showBrowserNotification(notification);
  }
}
