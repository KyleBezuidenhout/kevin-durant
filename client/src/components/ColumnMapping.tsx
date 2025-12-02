import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface ColumnMappingProps {
  headers: string[];
  previewRows: string[][];
  totalLeads: number;
  onConfirm: (mapping: {
    firstName: number;
    lastName: number;
    companyWebsite: number;
    companySize?: number;
  }) => void;
  onCancel: () => void;
}

export default function ColumnMapping({ headers, previewRows, totalLeads, onConfirm, onCancel }: ColumnMappingProps) {
  const [firstNameCol, setFirstNameCol] = useState<string>("");
  const [lastNameCol, setLastNameCol] = useState<string>("");
  const [websiteCol, setWebsiteCol] = useState<string>("");
  const [companySizeCol, setCompanySizeCol] = useState<string>("");
  // Always use all 26 permutations

  // Calculate time estimate (always 26 permutations)
  const calculateTimeEstimate = () => {
    const patternsPerLead = 26; // Always use all patterns
    const totalEmails = totalLeads * patternsPerLead;
    const batchSize = 165; // Ultimate plan rate limit with safety buffer
    const batchCount = Math.ceil(totalEmails / batchSize);
    const secondsPerBatch = 30; // Rate limit window
    const totalSeconds = batchCount * secondsPerBatch;
    
    if (totalSeconds < 60) {
      return `~${totalSeconds} seconds`;
    } else {
      const minutes = Math.ceil(totalSeconds / 60);
      return `~${minutes} minute${minutes > 1 ? 's' : ''}`;
    }
  };

  const timeEstimate = calculateTimeEstimate();

  // Auto-detect columns on mount
  useState(() => {
    headers.forEach((header, index) => {
      const lower = header.toLowerCase();
      if (lower.includes("first") && lower.includes("name") && !firstNameCol) {
        setFirstNameCol(index.toString());
      } else if (lower.includes("last") && lower.includes("name") && !lastNameCol) {
        setLastNameCol(index.toString());
      } else if ((lower.includes("website") || lower.includes("domain") || lower.includes("company")) && !websiteCol) {
        setWebsiteCol(index.toString());
      } else if (lower.includes("size") || lower.includes("employees")) {
        setCompanySizeCol(index.toString());
      }
    });
  });

  const isValid = firstNameCol && lastNameCol && websiteCol;

  const handleConfirm = () => {
    if (!isValid) return;

    onConfirm({
      firstName: parseInt(firstNameCol),
      lastName: parseInt(lastNameCol),
      companyWebsite: parseInt(websiteCol),
      companySize: companySizeCol ? parseInt(companySizeCol) : undefined,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Map CSV Columns</CardTitle>
        <CardDescription>
          Select which columns contain your lead data. We've auto-detected some columns for you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="first-name-col">
              First Name Column <span className="text-destructive">*</span>
            </Label>
            <Select value={firstNameCol} onValueChange={setFirstNameCol}>
              <SelectTrigger id="first-name-col">
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                {headers.map((header, index) => (
                  <SelectItem key={index} value={index.toString()}>
                    {header}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="last-name-col">
              Last Name Column <span className="text-destructive">*</span>
            </Label>
            <Select value={lastNameCol} onValueChange={setLastNameCol}>
              <SelectTrigger id="last-name-col">
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                {headers.map((header, index) => (
                  <SelectItem key={index} value={index.toString()}>
                    {header}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="website-col">
              Company Website Column <span className="text-destructive">*</span>
            </Label>
            <Select value={websiteCol} onValueChange={setWebsiteCol}>
              <SelectTrigger id="website-col">
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                {headers.map((header, index) => (
                  <SelectItem key={index} value={index.toString()}>
                    {header}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="company-size-col">Company Size Column (Optional)</Label>
            <Select value={companySizeCol} onValueChange={setCompanySizeCol}>
              <SelectTrigger id="company-size-col">
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {headers.map((header, index) => (
                  <SelectItem key={index} value={index.toString()}>
                    {header}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Verification Mode Selection */}
        {/* Time estimate info */}
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Estimated processing time: <strong>{timeEstimate}</strong> (using all 26 email patterns per lead)
          </AlertDescription>
        </Alert>

        {!isValid && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Please select First Name, Last Name, and Company Website columns to continue.
            </AlertDescription>
          </Alert>
        )}

        {isValid && (
          <Alert className="border-primary/50 bg-primary/5">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <AlertDescription className="text-primary">
              Column mapping looks good! Review the preview below and click Continue.
            </AlertDescription>
          </Alert>
        )}

        <div>
          <h3 className="text-sm font-medium mb-2">Preview (First 5 Rows)</h3>
          <div className="border rounded-lg overflow-auto max-h-64">
            <Table>
              <TableHeader>
                <TableRow>
                  {headers.map((header, index) => (
                    <TableHead key={index} className="whitespace-nowrap">
                      {header}
                      {index.toString() === firstNameCol && (
                        <span className="ml-2 text-xs text-primary">(First Name)</span>
                      )}
                      {index.toString() === lastNameCol && (
                        <span className="ml-2 text-xs text-primary">(Last Name)</span>
                      )}
                      {index.toString() === websiteCol && (
                        <span className="ml-2 text-xs text-primary">(Website)</span>
                      )}
                      {index.toString() === companySizeCol && (
                        <span className="ml-2 text-xs text-muted-foreground">(Size)</span>
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {previewRows.slice(0, 5).map((row, rowIndex) => (
                  <TableRow key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <TableCell key={cellIndex} className="whitespace-nowrap">
                        {cell}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={!isValid}>
            Continue
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
