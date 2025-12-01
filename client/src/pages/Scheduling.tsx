import { useState, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Upload, Clock, Loader2, Calendar, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";
import { format } from "date-fns";

export default function Scheduling() {
  const { user } = useAuth();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [apiKey1, setApiKey1] = useState("");
  const [apiKey2, setApiKey2] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: scheduledJobs, refetch } = trpc.scheduling.list.useQuery();

  const scheduleJobMutation = trpc.scheduling.create.useMutation({
    onSuccess: () => {
      toast.success("Job scheduled successfully!");
      setCsvFile(null);
      setScheduledDate("");
      setScheduledTime("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      refetch();
    },
    onError: (error: any) => {
      toast.error(`Failed to schedule job: ${error.message}`);
    },
  });

  const cancelJobMutation = trpc.scheduling.cancel.useMutation({
    onSuccess: () => {
      toast.success("Scheduled job cancelled");
      refetch();
    },
    onError: (error: any) => {
      toast.error(`Failed to cancel job: ${error.message}`);
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.endsWith('.csv')) {
        toast.error("Please upload a CSV file");
        return;
      }
      setCsvFile(file);
    }
  };

  const handleSchedule = async () => {
    if (!csvFile || !apiKey1 || !scheduledDate || !scheduledTime) {
      toast.error("Please fill in all required fields");
      return;
    }

    try {
      const text = await csvFile.text();
      const lines = text.split('\n').filter(line => line.trim());
      if (lines.length < 2) {
        toast.error("CSV must have at least a header row and one data row");
        return;
      }

      // Parse CSV (assuming columns: First Name, Last Name, Company Website, Company Size)
      const leads = lines.slice(1).map(line => {
        const [firstName, lastName, companyWebsite, companySize] = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        return { firstName, lastName, companyWebsite, companySize };
      });

      const scheduledFor = new Date(`${scheduledDate}T${scheduledTime}`);

      scheduleJobMutation.mutate({
        scheduledFor: scheduledFor.toISOString(),
        jobData: {
          leads,
          apiKey1,
          apiKey2: apiKey2 || undefined,
        },
      });
    } catch (error: any) {
      toast.error(`Failed to parse CSV: ${error.message}`);
    }
  };

  const handleCancel = (id: number) => {
    if (confirm("Are you sure you want to cancel this scheduled job?")) {
      cancelJobMutation.mutate({ id });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <span className="px-2 py-1 text-xs rounded-full bg-yellow-500/20 text-yellow-500">Pending</span>;
      case "executed":
        return <span className="px-2 py-1 text-xs rounded-full bg-primary/20 text-primary">Executed</span>;
      case "cancelled":
        return <span className="px-2 py-1 text-xs rounded-full bg-destructive/20 text-destructive">Cancelled</span>;
      default:
        return <span className="px-2 py-1 text-xs rounded-full bg-muted text-muted-foreground">{status}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container py-8 max-w-6xl">
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-foreground mb-2">Job Scheduling</h1>
              <p className="text-muted-foreground">
                Schedule enrichment jobs for off-peak hours to maximize your daily limits
              </p>
            </div>
            <Link href="/">
              <Button variant="outline">Back to Jobs</Button>
            </Link>
          </div>
        </div>

        {/* Schedule New Job */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Schedule New Job</CardTitle>
            <CardDescription>
              Upload a CSV and choose when to run the enrichment
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="csv-file">CSV File *</Label>
              <div className="flex gap-2">
                <Input
                  id="csv-file"
                  type="file"
                  accept=".csv"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  disabled={scheduleJobMutation.isPending}
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scheduleJobMutation.isPending}
                >
                  <Upload className="w-4 h-4" />
                </Button>
              </div>
              {csvFile && (
                <p className="text-sm text-muted-foreground">
                  Selected: {csvFile.name} ({(csvFile.size / 1024).toFixed(2)} KB)
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="scheduled-date">Scheduled Date *</Label>
                <Input
                  id="scheduled-date"
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  disabled={scheduleJobMutation.isPending}
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="scheduled-time">Scheduled Time *</Label>
                <Input
                  id="scheduled-time"
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  disabled={scheduleJobMutation.isPending}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="api-key-1">Mail Tester Ninja API Key 1 *</Label>
              <Input
                id="api-key-1"
                type="password"
                placeholder="sub_1SYb0gAJu6gy4fiYgzbuups6"
                value={apiKey1}
                onChange={(e) => setApiKey1(e.target.value)}
                disabled={scheduleJobMutation.isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="api-key-2">Mail Tester Ninja API Key 2 (Optional)</Label>
              <Input
                id="api-key-2"
                type="password"
                placeholder="sub_1SYcPSAJu6gy4fiYtGBmFnsY"
                value={apiKey2}
                onChange={(e) => setApiKey2(e.target.value)}
                disabled={scheduleJobMutation.isPending}
              />
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={handleSchedule}
              disabled={!csvFile || !apiKey1 || !scheduledDate || !scheduledTime || scheduleJobMutation.isPending}
            >
              {scheduleJobMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Scheduling...
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 mr-2" />
                  Schedule Job
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Scheduled Jobs List */}
        <Card>
          <CardHeader>
            <CardTitle>Scheduled Jobs</CardTitle>
            <CardDescription>View and manage your scheduled enrichment jobs</CardDescription>
          </CardHeader>
          <CardContent>
            {!scheduledJobs || scheduledJobs.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No scheduled jobs yet. Schedule one above to get started!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {scheduledJobs.map((job: any) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between p-4 rounded-lg border bg-card"
                  >
                    <div className="flex items-center gap-4">
                      <Clock className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <p className="font-medium">Job #{job.id}</p>
                        <p className="text-sm text-muted-foreground">
                          Scheduled for {format(new Date(job.scheduledFor), "PPpp")}
                        </p>
                        {job.executedJobId && (
                          <p className="text-xs text-primary mt-1">
                            Executed as Job #{job.executedJobId}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {getStatusBadge(job.status)}
                      {job.status === "pending" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancel(job.id)}
                          disabled={cancelJobMutation.isPending}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
