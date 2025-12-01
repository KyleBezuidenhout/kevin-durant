import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Download, CheckCircle2, XCircle, Clock, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export default function JobsList() {
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);

  const { data: jobs, isLoading } = trpc.jobs.list.useQuery(undefined, {
    refetchInterval: 3000, // Refresh every 3 seconds
  });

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
      <div>
        <h2 className="text-2xl font-bold mb-4">Your Jobs</h2>
        <div className="grid gap-4">
          {jobs.map((job) => {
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
                        <CardTitle className="text-lg">Job #{job.id}</CardTitle>
                        <CardDescription>
                          {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
                        </CardDescription>
                      </div>
                    </div>
                    {getStatusBadge(job.status)}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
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
                    <div className="flex flex-wrap gap-2 pt-2">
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
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
