import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, CheckCircle2, XCircle, Clock, Loader2, AlertCircle, Search, Filter, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { notifyJobCompletion } from "@/lib/notifications";
import { useEffect, useRef } from "react";

export default function JobsList() {
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  
  // Track notified jobs to avoid duplicate notifications
  const notifiedJobs = useRef<Set<number>>(new Set());
  
  // Get notification preferences
  const { data: notificationPrefs } = trpc.notifications.getPreferences.useQuery();

  const { data: jobs, isLoading } = trpc.jobs.list.useQuery(undefined, {
    refetchInterval: 3000, // Refresh every 3 seconds
  });

  // Monitor job status changes and show notifications
  useEffect(() => {
    if (!jobs) return;

    jobs.forEach(job => {
      // Skip if already notified
      if (notifiedJobs.current.has(job.id)) return;

      // Check if job just completed or failed
      if (job.status === "completed" || job.status === "failed") {
        notifiedJobs.current.add(job.id);
        
        notifyJobCompletion(
          {
            jobId: job.id,
            filename: job.filename,
            status: job.status,
            validCount: job.validCount,
            catchAllCount: job.catchAllCount,
            invalidCount: job.invalidCount,
            apiCallsUsed: job.apiCallsUsed,
            totalLeads: job.totalLeads,
            processedLeads: job.processedLeads,
          },
          notificationPrefs?.browserPushEnabled || false
        );
      }
    });
  }, [jobs, notificationPrefs]);

  const { data: selectedJob } = trpc.jobs.get.useQuery(
    { jobId: selectedJobId! },
    { enabled: !!selectedJobId, refetchInterval: 2000 }
  );

  const { data: results } = trpc.results.get.useQuery(
    { jobId: selectedJobId! },
    { enabled: !!selectedJobId && selectedJob?.status === "completed" }
  );

  const exportCSVQuery = trpc.results.exportCSV.useQuery(
    { jobId: selectedJobId!, status: "all" },
    { enabled: false }
  );

  const exportValidQuery = trpc.results.exportCSV.useQuery(
    { jobId: selectedJobId!, status: "valid" },
    { enabled: false }
  );

  const exportCatchAllQuery = trpc.results.exportCSV.useQuery(
    { jobId: selectedJobId!, status: "catch-all" },
    { enabled: false }
  );

  const exportInvalidQuery = trpc.results.exportCSV.useQuery(
    { jobId: selectedJobId!, status: "invalid" },
    { enabled: false }
  );

  const rerunMutation = trpc.jobs.rerunInDeepMode.useMutation({
    onSuccess: (data) => {
      toast.success(`Re-running ${data.failedLeadsCount} failed leads in Deep mode...`);
    },
    onError: (error) => {
      toast.error(`Re-run failed: ${error.message}`);
    },
  });

  const deleteMutation = trpc.jobs.delete.useMutation({
    onSuccess: () => {
      toast.success('Job deleted successfully');
      setSelectedJobId(null);
    },
    onError: (error) => {
      toast.error(`Delete failed: ${error.message}`);
    },
  });

  const handleExport = async (status: "all" | "valid" | "catch-all" | "invalid") => {
    if (!selectedJobId) return;

    try {
      let csv: string;

      if (status === "all") {
        const result = await exportCSVQuery.refetch();
        csv = result.data?.csv || "";
      } else if (status === "valid") {
        const result = await exportValidQuery.refetch();
        csv = result.data?.csv || "";
      } else if (status === "catch-all") {
        const result = await exportCatchAllQuery.refetch();
        csv = result.data?.csv || "";
      } else {
        const result = await exportInvalidQuery.refetch();
        csv = result.data?.csv || "";
      }

      if (!csv) {
        toast.error("No data to export");
        return;
      }

      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `leads_${status}_${selectedJobId}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success(`Exported ${status} results`);
    } catch (error: any) {
      toast.error(`Export failed: ${error.message}`);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle2 className="w-5 h-5 text-primary" />;
      case "processing":
        return <Loader2 className="w-5 h-5 animate-spin text-blue-500" />;
      case "failed":
        return <XCircle className="w-5 h-5 text-destructive" />;
      case "cancelled":
        return <AlertCircle className="w-5 h-5 text-yellow-500" />;
      default:
        return <Clock className="w-5 h-5 text-muted-foreground" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      completed: "default",
      processing: "secondary",
      failed: "destructive",
      cancelled: "outline",
      pending: "outline",
    };

    return (
      <Badge variant={variants[status] || "outline"} className="capitalize">
        {status}
      </Badge>
    );
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  // Filter jobs based on search and filters
  const filteredJobs = jobs?.filter((job) => {
    // Status filter
    if (statusFilter !== "all" && job.status !== statusFilter) {
      return false;
    }

    // Date range filter
    if (startDate && new Date(job.createdAt) < new Date(startDate)) {
      return false;
    }
    if (endDate && new Date(job.createdAt) > new Date(endDate)) {
      return false;
    }

    // Search query (search by job ID)
    if (searchQuery && !job.id.toString().includes(searchQuery)) {
      return false;
    }

    return true;
  });

  if (!jobs || jobs.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          No jobs yet. Upload a CSV to get started.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Job History & Filters</CardTitle>
              <CardDescription>Search and filter your enrichment jobs</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-muted/30 rounded-lg">
            <div className="space-y-2">
              <Label htmlFor="search" className="text-xs">Search by Job ID</Label>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Job ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="status-filter" className="text-xs">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="status-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="start-date" className="text-xs">Start Date</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="end-date" className="text-xs">End Date</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Clear filters button */}
          {(searchQuery || statusFilter !== "all" || startDate || endDate) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("all");
                setStartDate("");
                setEndDate("");
              }}
            >
              Clear Filters
            </Button>
          )}
        </CardContent>
      </Card>

      {!filteredJobs || filteredJobs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Filter className="w-12 h-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">
              {jobs && jobs.length > 0 ? "No jobs match your filters" : "No jobs yet. Upload a CSV to get started."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div>
          <h2 className="text-2xl font-bold mb-4">Results ({filteredJobs.length})</h2>
          <div className="grid gap-4">
          {filteredJobs.map((job) => {
            const progress = job.totalLeads > 0 ? (job.processedLeads / job.totalLeads) * 100 : 0;

            return (
              <Card
                key={job.id}
                className={`cursor-pointer transition-colors ${
                  selectedJobId === job.id ? "ring-2 ring-primary" : ""
                }`}
                onClick={() => setSelectedJobId(job.id)}
              >
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      {getStatusIcon(job.status)}
                      <div>
                        <CardTitle className="text-lg">{job.filename || `Job #${job.id}`}</CardTitle>
                        <CardDescription>
                          {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {getStatusBadge(job.status)}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`Delete job "${job.filename || `Job #${job.id}`}"? This will hide it from your list but keep all data in the database.`)) {
                            deleteMutation.mutate({ jobId: job.id });
                          }
                        }}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Total Leads</p>
                      <p className="text-2xl font-bold">{job.totalLeads}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Processed</p>
                      <p className="text-2xl font-bold">{job.processedLeads}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Valid</p>
                      <p className="text-2xl font-bold text-primary">{job.validCount}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Catch-All</p>
                      <p className="text-2xl font-bold text-yellow-500">{job.catchAllCount}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Hit Rate</p>
                      <p className={`text-2xl font-bold ${
                        job.totalLeads === 0 ? 'text-muted-foreground' :
                        (job.validCount / job.totalLeads * 100) >= 50 ? 'text-green-500' :
                        (job.validCount / job.totalLeads * 100) >= 25 ? 'text-yellow-500' :
                        'text-red-500'
                      }`}>
                        {job.totalLeads === 0 ? '0%' : `${Math.round(job.validCount / job.totalLeads * 100)}%`}
                      </p>
                    </div>
                  </div>

                  {job.status === "processing" && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Progress</span>
                        <span className="font-medium">{Math.round(progress)}%</span>
                      </div>
                      <Progress value={progress} />
                    </div>
                  )}

                  {job.status === "completed" && selectedJobId === job.id && (
                    <div className="space-y-2 pt-2">
                      {/* Re-run button for all jobs with invalid leads */}
                      {job.invalidCount > 0 && (
                        <Button
                          size="sm"
                          variant="default"
                          className="w-full"
                          onClick={(e) => {
                            e.stopPropagation();
                            rerunMutation.mutate({ jobId: job.id });
                          }}
                          disabled={rerunMutation.isPending}
                        >
                          {rerunMutation.isPending ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <RefreshCw className="w-4 h-4 mr-2" />
                          )}
                          {job.verificationMode === 'quick' 
                            ? `Re-run Failed Leads in Deep Mode (${job.invalidCount} leads)`
                            : `Re-run Failed Leads (${job.invalidCount} leads)`
                          }
                        </Button>
                      )}
                      
                      {/* Export buttons */}
                      <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExport("all");
                        }}
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Export All
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-primary border-primary/50 hover:bg-primary/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExport("valid");
                        }}
                      >
                        <CheckCircle2 className="w-4 h-4 mr-2" />
                        Export Valid
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-yellow-500 border-yellow-500/50 hover:bg-yellow-500/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExport("catch-all");
                        }}
                      >
                        <AlertCircle className="w-4 h-4 mr-2" />
                        Export Catch-All
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive border-destructive/50 hover:bg-destructive/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExport("invalid");
                        }}
                      >
                        <XCircle className="w-4 h-4 mr-2" />
                        Export Invalid
                      </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
        </div>
      )}
    </div>
  );
}
