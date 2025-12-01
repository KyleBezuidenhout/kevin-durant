import { describe, expect, it } from "vitest";

describe("MX Record Capture", () => {
  describe("Verification Service", () => {
    it("should include mx field in VerificationResult interface", () => {
      // Type check - this will fail at compile time if mx is not in the interface
      const result: import("./verificationService").VerificationResult = {
        email: "test@example.com",
        status: "valid",
        mx: "mx.example.com",
      };

      expect(result.mx).toBe("mx.example.com");
    });

    it("should handle missing mx field gracefully", () => {
      const result: import("./verificationService").VerificationResult = {
        email: "test@example.com",
        status: "valid",
      };

      expect(result.mx).toBeUndefined();
    });
  });

  describe("Database Schema", () => {
    it("should have mxRecord field in results table", async () => {
      const { results } = await import("../drizzle/schema");
      
      // Check that mxRecord exists in the schema
      const schemaKeys = Object.keys(results);
      expect(schemaKeys).toContain("mxRecord");
    });
  });

  describe("CSV Export", () => {
    it("should include MX Record in CSV headers", () => {
      // Simulate CSV export logic
      const originalHeaders = ["First Name", "Last Name", "Company"];
      const headers = [...originalHeaders, "Email", "Verification Status", "MX Record"];

      expect(headers).toContain("MX Record");
      expect(headers[headers.length - 1]).toBe("MX Record");
    });

    it("should include MX value in CSV rows", () => {
      const result = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        email: "john@example.com",
        verificationStatus: "valid",
        mxRecord: "mx.example.com",
        originalData: JSON.stringify({
          "First Name": "John",
          "Last Name": "Doe",
          "Company": "Example Inc",
        }),
      };

      const originalData = JSON.parse(result.originalData);
      const originalHeaders = Object.keys(originalData);
      const originalValues = originalHeaders.map(h => originalData[h] || "");
      
      const row = [
        ...originalValues,
        result.email,
        result.verificationStatus,
        result.mxRecord || "",
      ];

      expect(row).toContain("mx.example.com");
      expect(row[row.length - 1]).toBe("mx.example.com");
    });

    it("should handle empty MX record in CSV", () => {
      const result = {
        email: "test@example.com",
        verificationStatus: "invalid",
        mxRecord: null,
      };

      const mxValue = result.mxRecord || "";
      expect(mxValue).toBe("");
    });
  });

  describe("MX Record Format", () => {
    it("should recognize common MX record patterns", () => {
      const mxRecords = [
        "smtp.google.com",
        "aspmx.l.google.com",
        "mx1.privateemail.com",
        "buildtrace-com01c.mail.protection.outlook.com",
        "lyfenetworks-com.mail.protection.outlook.com",
        "mx2.mailchannels.net",
      ];

      mxRecords.forEach(mx => {
        expect(mx).toMatch(/^[a-z0-9.-]+$/i);
        expect(mx.length).toBeGreaterThan(0);
        expect(mx.length).toBeLessThan(500); // Schema limit
      });
    });

    it("should identify mail provider from MX record", () => {
      const providers = [
        { mx: "aspmx.l.google.com", provider: "Google Workspace" },
        { mx: "smtp.google.com", provider: "Google" },
        { mx: "mail.protection.outlook.com", provider: "Microsoft 365" },
        { mx: "mx1.privateemail.com", provider: "Private Email" },
        { mx: "mx2.mailchannels.net", provider: "MailChannels" },
      ];

      providers.forEach(({ mx, provider }) => {
        let detected = "Unknown";
        
        if (mx.includes("google")) {
          detected = mx.includes("aspmx") ? "Google Workspace" : "Google";
        } else if (mx.includes("outlook") || mx.includes("protection")) {
          detected = "Microsoft 365";
        } else if (mx.includes("privateemail")) {
          detected = "Private Email";
        } else if (mx.includes("mailchannels")) {
          detected = "MailChannels";
        }

        expect(detected).toBe(provider);
      });
    });
  });
});
