import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Activity, DollarSign, TrendingUp, Calendar, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";

export default function Dashboard() {
  const [costPerVerification, setCostPerVerification] = useState("0.0005"); // Default $0.0005 per verification

  const { data: todayUsage, isLoading: todayLoading } = trpc.usage.getToday.useQuery();
  const { data: weekUsage, isLoading: weekLoading } = trpc.usage.getWeek.useQuery();
  const { data: monthUsage, isLoading: monthLoading } = trpc.usage.getMonth.useQuery();

  const calculateCost = (apiCalls: number) => {
    const cost = apiCalls * parseFloat(costPerVerification);
    return cost.toFixed(2);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat().format(num);
  };

  if (todayLoading || weekLoading || monthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const todayApiCalls = todayUsage?.apiCallsUsed || 0;
  const weekApiCalls = weekUsage?.reduce((sum: number, day: any) => sum + day.apiCallsUsed, 0) || 0;
  const monthApiCalls = monthUsage?.reduce((sum: number, day: any) => sum + day.apiCallsUsed, 0) || 0;

  const todayCost = calculateCost(todayApiCalls);
  const weekCost = calculateCost(weekApiCalls);
  const monthCost = calculateCost(monthApiCalls);

  // Calculate daily limit (70 emails/30s = 140 per minute = 8,400 per hour = 201,600 per day with dual keys)
  const dailyLimit = 201600; // Conservative estimate
  const todayPercentage = (todayApiCalls / dailyLimit) * 100;

  return (
    <div className="min-h-screen bg-background">
      <div className="container py-8 max-w-7xl">
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-foreground mb-2">API Usage Dashboard</h1>
              <p className="text-muted-foreground">
                Track your Mail Tester Ninja API consumption and costs
              </p>
            </div>
            <Link href="/">
              <Button variant="outline">Back to Jobs</Button>
            </Link>
          </div>
        </div>

        {/* Cost Configuration */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Cost Configuration</CardTitle>
            <CardDescription>Set your cost per verification to calculate expenses</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-end gap-4">
              <div className="flex-1 space-y-2">
                <Label htmlFor="cost-per-verification">Cost per Verification (USD)</Label>
                <Input
                  id="cost-per-verification"
                  type="number"
                  step="0.0001"
                  value={costPerVerification}
                  onChange={(e) => setCostPerVerification(e.target.value)}
                  placeholder="0.0005"
                />
                <p className="text-xs text-muted-foreground">
                  Default: $0.0005 per verification (adjust based on your plan)
                </p>
              </div>
              <Button onClick={() => toast.success("Cost updated!")}>
                Update
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {/* Today's Usage */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Today's Usage</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatNumber(todayApiCalls)}</div>
              <p className="text-xs text-muted-foreground">
                API calls ({todayPercentage.toFixed(1)}% of daily limit)
              </p>
              <div className="mt-4 flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-primary" />
                <span className="text-lg font-semibold text-primary">${todayCost}</span>
              </div>
            </CardContent>
          </Card>

          {/* This Week */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">This Week</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatNumber(weekApiCalls)}</div>
              <p className="text-xs text-muted-foreground">
                API calls (last 7 days)
              </p>
              <div className="mt-4 flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-primary" />
                <span className="text-lg font-semibold text-primary">${weekCost}</span>
              </div>
            </CardContent>
          </Card>

          {/* This Month */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">This Month</CardTitle>
              <Calendar className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatNumber(monthApiCalls)}</div>
              <p className="text-xs text-muted-foreground">
                API calls (last 30 days)
              </p>
              <div className="mt-4 flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-primary" />
                <span className="text-lg font-semibold text-primary">${monthCost}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Daily Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Daily Breakdown (Last 30 Days)</CardTitle>
            <CardDescription>API calls and estimated costs per day</CardDescription>
          </CardHeader>
          <CardContent>
            {monthUsage && monthUsage.length > 0 ? (
              <div className="space-y-2">
                {monthUsage.map((day: any) => (
                  <div
                    key={day.date}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="font-medium">{day.date}</p>
                        <p className="text-sm text-muted-foreground">
                          {day.jobsCompleted} jobs completed
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{formatNumber(day.apiCallsUsed)} calls</p>
                      <p className="text-sm text-primary">${calculateCost(day.apiCallsUsed)}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <Activity className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No usage data yet. Start enriching leads to see your statistics!</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Rate Limit Info */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Rate Limit Information</CardTitle>
            <CardDescription>Your current API limits with dual Starter keys</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-muted/30 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Per 30 Seconds</p>
                <p className="text-2xl font-bold">70 emails</p>
                <p className="text-xs text-muted-foreground mt-1">35 per key × 2 keys</p>
              </div>
              <div className="p-4 bg-muted/30 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Per Hour</p>
                <p className="text-2xl font-bold">8,400 emails</p>
                <p className="text-xs text-muted-foreground mt-1">Theoretical maximum</p>
              </div>
              <div className="p-4 bg-muted/30 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Per Day</p>
                <p className="text-2xl font-bold">200,000 emails</p>
                <p className="text-xs text-muted-foreground mt-1">100k per key × 2 keys</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
