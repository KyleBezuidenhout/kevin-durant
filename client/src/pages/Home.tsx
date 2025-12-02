import { useState, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Mail, Upload, Loader2, CheckCircle2, AlertCircle, CloudUpload, Settings, LogOut } from "lucide-react";
import { toast } from "sonner";
import { getLoginUrl } from "@/const";
import JobsList from "./JobsList";
import ColumnMapping from "@/components/ColumnMapping";
import { Link } from "wouter";

interface ParsedLead {
  firstName: string;
  lastName: string;
  companyWebsite: string;
  companySize?: string;
}

export default function Home() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [userName, setUserName] = useState("");
  const [csvStats, setCsvStats] = useState<{ rows: number; columns: number } | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showColumnMapping, setShowColumnMapping] = useState(false);
  const [csvData, setCsvData] = useState<{ headers: string[]; rows: string[][] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createJobMutation = trpc.jobs.create.useMutation({
    onSuccess: (data) => {
      toast.success(`Job created! Processing ${data.jobId}...`);
      setCsvFile(null);
      setCsvData(null);
      setShowColumnMapping(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setIsProcessing(false);
    },
    onError: (error) => {
      toast.error(`Failed to create job: ${error.message}`);
      setIsProcessing(false);
    },
  });

  const loginByNameMutation = trpc.auth.loginByName.useMutation({
    onSuccess: () => {
      window.location.reload();
    },
    onError: (error) => {
      toast.error(`Login failed: ${error.message}`);
    },
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      window.location.reload();
    },
  });

  const processFile = async (file: File) => {
    setCsvError(null);
    setCsvStats(null);
    
    if (!file.name.endsWith('.csv')) {
      setCsvError("Invalid file format. Please upload a CSV file (.csv extension required).");
      return;
    }

    if (file.size === 0) {
      setCsvError("Empty file detected. Please upload a CSV file with data.");
      return;
    }

    setCsvFile(file);

    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      if (lines.length === 0) {
        setCsvError("Empty CSV file. Please add data to your CSV file.");
        setCsvFile(null);
        return;
      }

      if (lines.length < 2) {
        setCsvError("CSV must have at least a header row and one data row. Please add lead data.");
        setCsvFile(null);
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
      
      if (headers.length === 0 || headers.every(h => !h)) {
        setCsvError("No column headers detected. Please ensure your CSV has a header row.");
        setCsvFile(null);
        return;
      }

      const rows = lines.slice(1).map(line => 
        line.split(',').map(v => v.trim().replace(/^"|"$/g, ''))
      );

      setCsvData({ headers, rows });
      setCsvStats({ rows: rows.length, columns: headers.length });
    } catch (error: any) {
      setCsvError(`Failed to parse CSV: ${error.message}. Please check your file format.`);
      setCsvFile(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const parseCSVWithMapping = (mapping: {
    firstName: number;
    lastName: number;
    companyWebsite: number;
    companySize?: number;
  }): any[] => {
    if (!csvData) return [];

    const leads: any[] = [];
    for (const row of csvData.rows) {
      if (row.length > mapping.firstName && row.length > mapping.lastName && row.length > mapping.companyWebsite) {
        // Create originalData object with all CSV columns
        const originalData: Record<string, string> = {};
        csvData.headers.forEach((header, index) => {
          originalData[header] = row[index] || '';
        });

        leads.push({
          firstName: row[mapping.firstName],
          lastName: row[mapping.lastName],
          companyWebsite: row[mapping.companyWebsite],
          companySize: mapping.companySize !== undefined ? row[mapping.companySize] : undefined,
          originalData,
        });
      }
    }

    return leads;
  };

  const handleNext = () => {
    if (!csvFile) {
      toast.error("Please upload a CSV file");
      return;
    }

    setShowColumnMapping(true);
  };

  const handleColumnMappingConfirm = (mapping: {
    firstName: number;
    lastName: number;
    companyWebsite: number;
    companySize?: number;
    verificationMode: 'quick' | 'deep';
  }) => {
    setIsProcessing(true);

    try {
      const leads = parseCSVWithMapping(mapping);

      if (leads.length === 0) {
        toast.error("No valid leads found in CSV");
        setIsProcessing(false);
        return;
      }

      createJobMutation.mutate({
        filename: csvFile?.name,
        leads,
        verificationMode: mapping.verificationMode,
      });
    } catch (error: any) {
      toast.error(error.message);
      setIsProcessing(false);
    }
  };

  const handleColumnMappingCancel = () => {
    setShowColumnMapping(false);
  };

  const handleNameLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (userName.trim()) {
      loginByNameMutation.mutate({ name: userName.trim() });
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-primary/10 rounded-full">
                <Mail className="w-8 h-8 text-primary" />
              </div>
            </div>
            <CardTitle className="text-2xl">Lead Enrichment Pipeline</CardTitle>
            <CardDescription>
              Generate and verify email permutations for your leads
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleNameLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="userName">Enter Your Name</Label>
                <Input
                  id="userName"
                  type="text"
                  placeholder="John Doe"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  required
                  disabled={loginByNameMutation.isPending}
                />
              </div>
              <Button 
                type="submit"
                className="w-full" 
                size="lg"
                disabled={loginByNameMutation.isPending || !userName.trim()}
              >
                {loginByNameMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Signing In...
                  </>
                ) : (
                  'Continue'
                )}
              </Button>
            </form>
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Or</span>
              </div>
            </div>
            <Button 
              variant="outline"
              className="w-full" 
              size="lg"
              onClick={() => window.location.href = getLoginUrl()}
            >
              Sign In with Manus OAuth
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (showColumnMapping && csvData) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container py-8 max-w-6xl">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Mail className="w-6 h-6 text-primary" />
              </div>
              <h1 className="text-3xl font-bold text-foreground">Email Validation</h1>
            </div>
            <p className="text-muted-foreground">
              Step 2: Map your CSV columns to the required fields
            </p>
          </div>

          <ColumnMapping
            headers={csvData.headers}
            previewRows={csvData.rows}
            totalLeads={csvData.rows.length}
            onConfirm={handleColumnMappingConfirm}
            onCancel={handleColumnMappingCancel}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container py-8 max-w-6xl">
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Mail className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-3xl font-bold text-foreground">Email Validation</h1>
              </div>
              <p className="text-muted-foreground">
                Upload a CSV file with your lead's first name, last name, and website - then we'll find and verify their email.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground mr-2">Welcome, {user?.name || 'User'}</span>
              {user?.role === 'admin' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.href = "/admin"}
                >
                  <Settings className="w-4 h-4 mr-2" />
                  Admin Dashboard
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href = "/settings/notifications"}
              >
                <Settings className="w-4 h-4 mr-2" />
                Notifications
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle>New Enrichment Job</CardTitle>
            <CardDescription>
              Upload a CSV file with your leads. You'll map the columns in the next step.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="csv-file">CSV File</Label>
              <div className="flex gap-2">
                <Input
                  id="csv-file"
                  type="file"
                  accept=".csv"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  disabled={isProcessing}
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                >
                  <Upload className="w-4 h-4" />
                </Button>
              </div>
              
              {/* Error State */}
              {csvError && (
                <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-md">
                  <AlertCircle className="w-4 h-4 text-red-500 mt-0.5" />
                  <p className="text-sm text-red-500 font-medium">
                    {csvError}
                  </p>
                </div>
              )}

              {/* Success State */}
              {csvFile && csvStats && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Selected: {csvFile.name} ({(csvFile.size / 1024).toFixed(2)} KB)
                  </p>
                  <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-md">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    <p className="text-sm text-green-500 font-medium">
                      {csvStats.rows} leads detected with {csvStats.columns} columns
                    </p>
                  </div>
                </div>
              )}

              {/* Drag and Drop Zone */}
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                className={`
                  mt-4 border-2 border-dashed rounded-lg p-8 text-center transition-colors
                  ${
                    isDragging
                      ? 'border-green-500 bg-green-500/10'
                      : 'border-border hover:border-green-500/50 hover:bg-green-500/5'
                  }
                  ${isProcessing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
                onClick={() => !isProcessing && fileInputRef.current?.click()}
              >
                <CloudUpload className={`w-12 h-12 mx-auto mb-3 ${
                  isDragging ? 'text-green-500' : 'text-muted-foreground'
                }`} />
                <p className="text-sm font-medium text-foreground mb-1">
                  {isDragging ? 'Drop your CSV file here' : 'Drag and drop your CSV file here'}
                </p>
                <p className="text-xs text-muted-foreground">
                  or click to browse
                </p>
              </div>
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={handleNext}
              disabled={!csvFile || isProcessing}
            >
              Next: Map Columns
            </Button>
            
            <Link href="/scheduling" className="block">
              <Button
                className="w-full"
                size="lg"
                variant="outline"
              >
                Schedule Enrichment
              </Button>
            </Link>
          </CardContent>
        </Card>

        <JobsList />
      </div>
    </div>
  );
}
