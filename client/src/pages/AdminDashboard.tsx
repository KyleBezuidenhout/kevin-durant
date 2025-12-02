import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Loader2, Users, TrendingUp, Clock, Download } from "lucide-react";
import { toast } from "sonner";

export default function AdminDashboard() {
  const [userFilter, setUserFilter] = useState("");

  const { data: allJobs, isLoading: jobsLoading } = trpc.jobs.listAll.useQuery();
  const { data: apiUsage, isLoading: apiLoading } = trpc.jobs.apiUsageStats.useQuery();

  if (jobsLoading || apiLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Filter jobs by user if filter is set
  const filteredJobs = userFilter
    ? allJobs?.filter((job) => job.userId.toString().includes(userFilter))
    : allJobs;

  // Calculate user statistics
  const userStats = allJobs?.reduce((acc, job) => {
    const userId = job.userId;
    if (!acc[userId]) {
      acc[userId] = {
        totalJobs: 0,
        totalLeads: 0,
        validEmails: 0,
        avgHitRate: 0,
      };
    }
    acc[userId].totalJobs++;
    acc[userId].totalLeads += job.totalLeads;
    acc[userId].validEmails += job.validCount;
    return acc;
  }, {} as Record<number, { totalJobs: number; totalLeads: number; validEmails: number; avgHitRate: number }>);

  // Calculate average hit rates
  if (userStats) {
    Object.keys(userStats).forEach((userId) => {
      const stats = userStats[parseInt(userId)];
      stats.avgHitRate = stats.totalLeads > 0 ? (stats.validEmails / stats.totalLeads) * 100 : 0;
    });
  }

  const usagePercentage = apiUsage ? (apiUsage.callsUsed / apiUsage.dailyLimit) * 100 : 0;
  const resetTime = apiUsage?.resetTime ? new Date(apiUsage.resetTime) : new Date();
  const hoursUntilReset = Math.max(0, Math.floor((resetTime.getTime() - Date.now()) / (1000 * 60 * 60)));
  const minutesUntilReset = Math.max(0, Math.floor(((resetTime.getTime() - Date.now()) % (1000 * 60 * 60)) / (1000 * 60)));

  return (
    <div className="container mx-auto py-8 space-y-8">
      <div>
        <h1 className="text-4xl font-bold">Admin Dashboard</h1>
        <p className="text-muted-foreground mt-2">System-wide overview and user management</p>
      </div>

      {/* API Usage Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">API Calls Used Today</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{apiUsage?.callsUsed.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              of {apiUsage?.dailyLimit.toLocaleString()} daily limit
            </p>
            <div className="mt-2 h-2 bg-secondary rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  usagePercentage >= 90 ? 'bg-red-500' :
                  usagePercentage >= 75 ? 'bg-yellow-500' :
                  'bg-green-500'
                }`}
                style={{ width: `${Math.min(usagePercentage, 100)}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Remaining Calls</CardTitle>
            <Download className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">{apiUsage?.remaining.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              {(100 - usagePercentage).toFixed(1)}% remaining
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Limit Resets In</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{hoursUntilReset}h {minutesUntilReset}m</div>
            <p className="text-xs text-muted-foreground">
              {resetTime.toLocaleTimeString()} UTC
            </p>
          </CardContent>
        </Card>
      </div>

      {/* User Statistics */}
      <Card>
        <CardHeader>
          <CardTitle>User Statistics</CardTitle>
          <CardDescription>Performance metrics across all users</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {userStats && Object.entries(userStats).map(([userId, stats]) => (
              <div key={userId} className="flex items-center justify-between p-4 border rounded-lg">
                <div className="flex items-center gap-4">
                  <Users className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <p className="font-medium">User ID: {userId}</p>
                    <p className="text-sm text-muted-foreground">
                      {stats.totalJobs} jobs • {stats.totalLeads} leads processed
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-primary">{stats.validEmails} valid emails</p>
                  <p className={`text-sm font-medium ${
                    stats.avgHitRate >= 50 ? 'text-green-500' :
                    stats.avgHitRate >= 25 ? 'text-yellow-500' :
                    'text-red-500'
                  }`}>
                    {stats.avgHitRate.toFixed(1)}% avg hit rate
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* All Jobs Table */}
      <Card>
        <CardHeader>
          <CardTitle>All Jobs</CardTitle>
          <CardDescription>View and manage jobs from all users</CardDescription>
          <div className="mt-4">
            <Label htmlFor="user-filter">Filter by User ID</Label>
            <Input
              id="user-filter"
              type="text"
              placeholder="Enter user ID..."
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {filteredJobs?.map((job) => {
              const hitRate = job.totalLeads > 0 ? (job.validCount / job.totalLeads) * 100 : 0;
              
              return (
                <div key={job.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold">{job.filename}</h3>
                      <p className="text-sm text-muted-foreground">
                        User ID: {job.userId} • Job ID: {job.id} • {job.verificationMode} mode
                      </p>
                    </div>
                    <div className={`px-2 py-1 rounded text-xs font-medium ${
                      job.status === 'completed' ? 'bg-green-500/10 text-green-500' :
                      job.status === 'processing' ? 'bg-blue-500/10 text-blue-500' :
                      job.status === 'failed' ? 'bg-red-500/10 text-red-500' :
                      'bg-gray-500/10 text-gray-500'
                    }`}>
                      {job.status}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-5 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Total</p>
                      <p className="font-bold">{job.totalLeads}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Valid</p>
                      <p className="font-bold text-primary">{job.validCount}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Catch-All</p>
                      <p className="font-bold text-yellow-500">{job.catchAllCount}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Invalid</p>
                      <p className="font-bold text-red-500">{job.invalidCount}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Hit Rate</p>
                      <p className={`font-bold ${
                        hitRate >= 50 ? 'text-green-500' :
                        hitRate >= 25 ? 'text-yellow-500' :
                        'text-red-500'
                      }`}>
                        {hitRate.toFixed(0)}%
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
