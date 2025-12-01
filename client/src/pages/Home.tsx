import { useState, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Upload, Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getLoginUrl } from "@/const";
import JobsList from "./JobsList";

interface ParsedLead {
  firstName: string;
  lastName: string;
  companyWebsite: string;
  companySize?: string;
}

export default function Home() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [apiKey1, setApiKey1] = useState("");
  const [apiKey2, setApiKey2] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createJobMutation = trpc.jobs.create.useMutation({
    onSuccess: (data) => {
      toast.success(`Job created! Processing ${data.jobId}...`);
      setCsvFile(null);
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

  const parseCSV = (text: string): ParsedLead[] => {
    const lines = text.split('\n').filter(line => line.trim());
    if (lines.length < 2) {
      throw new Error("CSV must have at least a header row and one data row");
    }

    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const firstNameIdx = headers.findIndex(h => h.includes('first') && h.includes('name'));
    const lastNameIdx = headers.findIndex(h => h.includes('last') && h.includes('name'));
    const websiteIdx = headers.findIndex(h => h.includes('website') || h.includes('domain'));
    const companySizeIdx = headers.findIndex(h => h.includes('company') && h.includes('size'));

    if (firstNameIdx === -1 || lastNameIdx === -1 || websiteIdx === -1) {
      throw new Error("CSV must have 'First Name', 'Last Name', and 'Company Website' columns");
    }

    const leads: ParsedLead[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
      if (values.length > firstNameIdx && values.length > lastNameIdx && values.length > websiteIdx) {
        leads.push({
          firstName: values[firstNameIdx],
          lastName: values[lastNameIdx],
          companyWebsite: values[websiteIdx],
          companySize: companySizeIdx !== -1 ? values[companySizeIdx] : undefined,
        });
      }
    }

    return leads;
  };

  const handleSubmit = async () => {
    if (!csvFile) {
      toast.error("Please upload a CSV file");
      return;
    }

    if (!apiKey1) {
      toast.error("Please provide at least one API key");
      return;
    }

    setIsProcessing(true);

    try {
      const text = await csvFile.text();
      const leads = parseCSV(text);

      if (leads.length === 0) {
        toast.error("No valid leads found in CSV");
        setIsProcessing(false);
        return;
      }

      createJobMutation.mutate({
        leads,
        apiKey1,
        apiKey2: apiKey2 || undefined,
      });
    } catch (error: any) {
      toast.error(error.message);
      setIsProcessing(false);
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
            Upload your leads and verify emails with intelligent permutation generation
          </p>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle>New Enrichment Job</CardTitle>
            <CardDescription>
              Upload a CSV file with your leads. Required columns: First Name, Last Name, Company Website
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
              {csvFile && (
                <p className="text-sm text-muted-foreground">
                  Selected: {csvFile.name} ({(csvFile.size / 1024).toFixed(2)} KB)
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="api-key-1">Mail Tester Ninja API Key 1 *</Label>
              <Input
                id="api-key-1"
                type="password"
                placeholder="sub_1SYb0gAJu6gy4fiYgzbuups6"
                value={apiKey1}
                onChange={(e) => setApiKey1(e.target.value)}
                disabled={isProcessing}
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
                disabled={isProcessing}
              />
              <p className="text-xs text-muted-foreground">
                Provide a second key to double your rate limit (70 emails/30s)
              </p>
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={handleSubmit}
              disabled={!csvFile || !apiKey1 || isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                "Start Enrichment"
              )}
            </Button>
          </CardContent>
        </Card>

        <JobsList />
      </div>
    </div>
  );
}
