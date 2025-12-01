import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Loader2, Bell, Mail, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function NotificationSettings() {
  const { data: preferences, isLoading } = trpc.notifications.getPreferences.useQuery();
  const updateMutation = trpc.notifications.updatePreferences.useMutation();

  const [emailOnComplete, setEmailOnComplete] = useState(true);
  const [emailOnFailed, setEmailOnFailed] = useState(true);
  const [browserPushEnabled, setBrowserPushEnabled] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>("default");

  useEffect(() => {
    if (preferences) {
      setEmailOnComplete(preferences.emailOnComplete);
      setEmailOnFailed(preferences.emailOnFailed);
      setBrowserPushEnabled(preferences.browserPushEnabled);
    }
  }, [preferences]);

  useEffect(() => {
    if ("Notification" in window) {
      setPushPermission(Notification.permission);
    }
  }, []);

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync({
        emailOnComplete,
        emailOnFailed,
        browserPushEnabled,
      });
      toast.success("Notification preferences saved");
    } catch (error) {
      toast.error("Failed to save preferences");
    }
  };

  const requestPushPermission = async () => {
    if (!("Notification" in window)) {
      toast.error("Browser notifications are not supported");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setPushPermission(permission);
      
      if (permission === "granted") {
        setBrowserPushEnabled(true);
        toast.success("Browser notifications enabled");
      } else {
        setBrowserPushEnabled(false);
        toast.error("Browser notification permission denied");
      }
    } catch (error) {
      toast.error("Failed to request notification permission");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container py-8 max-w-4xl">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Bell className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-3xl font-bold text-foreground">Notification Settings</h1>
          </div>
          <p className="text-muted-foreground">
            Manage how you receive updates about your enrichment jobs
          </p>
        </div>

        <div className="space-y-6">
          {/* Email Notifications */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary" />
                <CardTitle>Email Notifications</CardTitle>
              </div>
              <CardDescription>
                Receive email alerts for important job events
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="email-complete" className="text-base font-medium">
                    Job Completion
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Get notified when an enrichment job finishes successfully
                  </p>
                </div>
                <Switch
                  id="email-complete"
                  checked={emailOnComplete}
                  onCheckedChange={setEmailOnComplete}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="email-failed" className="text-base font-medium">
                    Job Failures
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Get notified when an enrichment job fails
                  </p>
                </div>
                <Switch
                  id="email-failed"
                  checked={emailOnFailed}
                  onCheckedChange={setEmailOnFailed}
                />
              </div>
            </CardContent>
          </Card>

          {/* Browser Push Notifications */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-primary" />
                <CardTitle>Browser Push Notifications</CardTitle>
              </div>
              <CardDescription>
                Get instant notifications in your browser (even when the tab is closed)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {pushPermission === "denied" && (
                <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
                  <p className="text-sm text-destructive">
                    Browser notifications are blocked. Please enable them in your browser settings.
                  </p>
                </div>
              )}

              {pushPermission === "granted" && (
                <div className="p-4 bg-primary/10 border border-primary/20 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                  <p className="text-sm text-primary">
                    Browser notifications are enabled
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="browser-push" className="text-base font-medium">
                    Enable Push Notifications
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Receive real-time alerts when jobs complete
                  </p>
                </div>
                <Switch
                  id="browser-push"
                  checked={browserPushEnabled && pushPermission === "granted"}
                  onCheckedChange={(checked) => {
                    if (checked && pushPermission !== "granted") {
                      requestPushPermission();
                    } else {
                      setBrowserPushEnabled(checked);
                    }
                  }}
                  disabled={pushPermission === "denied"}
                />
              </div>

              {pushPermission === "default" && (
                <Button
                  onClick={requestPushPermission}
                  variant="outline"
                  className="w-full"
                >
                  <Bell className="w-4 h-4 mr-2" />
                  Enable Browser Notifications
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Save Button */}
          <div className="flex justify-end gap-3">
            <Button
              onClick={handleSave}
              disabled={updateMutation.isPending}
              className="min-w-32"
            >
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Preferences"
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
