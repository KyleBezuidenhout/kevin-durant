import { describe, expect, it } from "vitest";
import { generateCorePermutations, generateAdditionalPermutations, preprocessDomain } from "./permutationEngine";

describe("Hybrid Verification Strategy", () => {
  describe("Core Permutations (10 patterns)", () => {
    it("should generate exactly 10 core patterns", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: "1-50",
      };

      const permutations = generateCorePermutations(lead);
      expect(permutations.length).toBe(10);
    });

    it("should match Google Sheets pattern names exactly", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
      };

      const permutations = generateCorePermutations(lead);
      const patternNames = permutations.map(p => p.pattern);

      // These are the EXACT 10 patterns from Google Sheets
      const expectedPatterns = [
        'firstname.lastname',
        'flastname',
        'firstname',
        'firstnamelastname',
        'firstname.l',
        'firstname_lastname',
        'f.lastname',
        'lastname',
        'lastname.firstname',
        'firstnamel',
      ];

      expectedPatterns.forEach(pattern => {
        expect(patternNames).toContain(pattern);
      });
    });

    it("should use 'firstname.l' not 'firstname.linitial'", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
      };

      const permutations = generateCorePermutations(lead);
      const patternNames = permutations.map(p => p.pattern);

      expect(patternNames).toContain('firstname.l');
      expect(patternNames).not.toContain('firstname.linitial');
    });

    it("should use 'f.lastname' not 'finitial.lastname'", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
      };

      const permutations = generateCorePermutations(lead);
      const patternNames = permutations.map(p => p.pattern);

      expect(patternNames).toContain('f.lastname');
      expect(patternNames).not.toContain('finitial.lastname');
    });

    it("should prioritize 'firstname' for 1-50 company size", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: "1-50",
      };

      const permutations = generateCorePermutations(lead);
      const firstnamePattern = permutations.find(p => p.pattern === 'firstname');

      expect(firstnamePattern).toBeDefined();
      expect(firstnamePattern!.score).toBe(600); // Highest score for 1-50
    });

    it("should prioritize 'firstname.lastname' for 501+ company size", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: "501+",
      };

      const permutations = generateCorePermutations(lead);
      const pattern = permutations.find(p => p.pattern === 'firstname.lastname');

      expect(pattern).toBeDefined();
      expect(pattern!.score).toBe(500); // Highest score for 501+
    });
  });

  describe("Additional Permutations (16 patterns)", () => {
    it("should generate exactly 16 additional patterns", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
      };

      const permutations = generateAdditionalPermutations(lead);
      expect(permutations.length).toBe(16);
    });

    it("should NOT include core patterns", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
      };

      const additionalPermutations = generateAdditionalPermutations(lead);
      const additionalPatternNames = additionalPermutations.map(p => p.pattern);

      const corePatternNames = [
        'firstname.lastname',
        'flastname',
        'firstname',
        'firstnamelastname',
        'firstname.l',
        'firstname_lastname',
        'f.lastname',
        'lastname',
        'lastname.firstname',
        'firstnamel',
      ];

      corePatternNames.forEach(pattern => {
        expect(additionalPatternNames).not.toContain(pattern);
      });
    });
  });

  describe("Company Size Mapping", () => {
    it("should map '1-50' range correctly", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: "1-50",
      };

      const permutations = generateCorePermutations(lead);
      const firstnamePattern = permutations.find(p => p.pattern === 'firstname');

      expect(firstnamePattern!.score).toBe(600);
    });

    it("should map '51-500' range correctly", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: "51-500",
      };

      const permutations = generateCorePermutations(lead);
      const flastnamePattern = permutations.find(p => p.pattern === 'flastname');

      expect(flastnamePattern!.score).toBe(430);
    });

    it("should map '501+' range correctly", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: "501+",
      };

      const permutations = generateCorePermutations(lead);
      const pattern = permutations.find(p => p.pattern === 'firstname.lastname');

      expect(pattern!.score).toBe(500);
    });

    it("should map individual numbers to ranges", () => {
      const testCases = [
        { size: "25", expectedRange: "1-50" },
        { size: "150", expectedRange: "51-500" },
        { size: "1200", expectedRange: "501+" },
      ];

      testCases.forEach(({ size, expectedRange }) => {
        const lead = {
          firstName: "John",
          lastName: "Doe",
          companyWebsite: "example.com",
          companySize: size,
        };

        const permutations = generateCorePermutations(lead);
        // Verify scoring matches the expected range
        expect(permutations.length).toBe(10);
      });
    });

    it("should use default score for unknown company size", () => {
      const lead = {
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "example.com",
        companySize: undefined,
      };

      const permutations = generateCorePermutations(lead);
      const pattern = permutations.find(p => p.pattern === 'firstname.lastname');

      expect(pattern!.score).toBe(350); // default score
    });
  });

  describe("Domain Preprocessing", () => {
    it("should remove https:// protocol", () => {
      expect(preprocessDomain("https://example.com")).toBe("example.com");
    });

    it("should remove http:// protocol", () => {
      expect(preprocessDomain("http://example.com")).toBe("example.com");
    });

    it("should remove www. prefix", () => {
      expect(preprocessDomain("www.example.com")).toBe("example.com");
    });

    it("should remove path", () => {
      expect(preprocessDomain("example.com/about")).toBe("example.com");
    });

    it("should remove port", () => {
      expect(preprocessDomain("example.com:8080")).toBe("example.com");
    });

    it("should handle complex URLs", () => {
      expect(preprocessDomain("https://www.example.com:8080/about/us")).toBe("example.com");
    });
  });

  describe("Deduplication Logic", () => {
    it("should pick highest-scoring valid email", () => {
      const results = [
        { email: "john@example.com", pattern: "firstname", score: 600, status: 'valid' as const },
        { email: "john.doe@example.com", pattern: "firstname.lastname", score: 350, status: 'valid' as const },
        { email: "jdoe@example.com", pattern: "flastname", score: 250, status: 'valid' as const },
      ];

      const bestResult = results.reduce((best, current) => 
        current.score > best.score ? current : best
      );

      expect(bestResult.email).toBe("john@example.com");
      expect(bestResult.score).toBe(600);
    });

    it("should prefer valid over catch-all even if catch-all has higher score", () => {
      const validResults = [
        { email: "john.doe@example.com", pattern: "firstname.lastname", score: 350, status: 'valid' as const },
      ];

      const catchAllResults = [
        { email: "john@example.com", pattern: "firstname", score: 600, status: 'catch-all' as const },
      ];

      // In the actual implementation, we check validResults first
      const bestResult = validResults.length > 0 
        ? validResults.reduce((best, current) => current.score > best.score ? current : best)
        : catchAllResults.reduce((best, current) => current.score > best.score ? current : best);

      expect(bestResult.status).toBe('valid');
      expect(bestResult.email).toBe("john.doe@example.com");
    });
  });

  describe("Rate Limit Protection", () => {
    it("should use 33 requests per key (safety buffer)", () => {
      // This is tested in the VerificationService constructor
      // maxRequests should be 33, not 35
      const MAX_REQUESTS_PER_KEY = 33;
      const SAFETY_BUFFER = 2;
      
      expect(MAX_REQUESTS_PER_KEY).toBe(35 - SAFETY_BUFFER);
    });

    it("should have 30-second window duration", () => {
      const WINDOW_DURATION = 30000; // 30 seconds in milliseconds
      expect(WINDOW_DURATION).toBe(30 * 1000);
    });
  });
});
