import { useState, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Upload, Mail, Loader2, CheckCircle2 } from "lucide-react";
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
  const [csvStats, setCsvStats] = useState<{ rows: number; columns: number } | null>(null);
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.endsWith('.csv')) {
        toast.error("Please upload a CSV file");
        return;
      }
      setCsvFile(file);

      // Parse CSV to extract headers
      try {
        const text = await file.text();
        const lines = text.split('\n').filter(line => line.trim());
        if (lines.length < 2) {
          toast.error("CSV must have at least a header row and one data row");
          return;
        }

          const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"/g, ''));
        const rows = lines.slice(1).map(line => 
          line.split(',').map(v => v.trim().replace(/^"|"/g, ''))
        );

        setCsvData({ headers, rows });
        setCsvStats({ rows: rows.length, columns: headers.length });
      } catch (error: any) {
        toast.error(`Failed to parse CSV: ${error.message}`);
      }
    }
  };

  const parseCSVWithMapping = (mapping: {
    firstName: number;
    lastName: number;
    companyWebsite: number;
    companySize?: number;
  }): ParsedLead[] => {
    if (!csvData) return [];

    const leads: ParsedLead[] = [];
    for (const row of csvData.rows) {
      if (row.length > mapping.firstName && row.length > mapping.lastName && row.length > mapping.companyWebsite) {
        leads.push({
          firstName: row[mapping.firstName],
          lastName: row[mapping.lastName],
          companyWebsite: row[mapping.companyWebsite],
          companySize: mapping.companySize !== undefined ? row[mapping.companySize] : undefined,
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
        leads,
      });
    } catch (error: any) {
      toast.error(error.message);
      setIsProcessing(false);
    }
  };

  const handleColumnMappingCancel = () => {
    setShowColumnMapping(false);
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
          <CardContent>
            <Button 
              className="w-full" 
              size="lg"
              onClick={() => window.location.href = getLoginUrl()}
            >
              Sign In to Continue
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
