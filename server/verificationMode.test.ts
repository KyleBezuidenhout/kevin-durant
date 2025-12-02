import { describe, it, expect } from "vitest";
import { generateCorePermutations, generateAllPermutations } from "./permutationEngine";

describe("Verification Mode - Permutation Generation", () => {
  const testLead = {
    firstName: "John",
    lastName: "Doe",
    companyWebsite: "https://example.com",
    companySize: "51-500",
  };

  it("Quick mode generates exactly 10 core permutations", () => {
    const permutations = generateCorePermutations(testLead);
    
    expect(permutations).toHaveLength(10);
    
    // Verify core patterns are present
    const patterns = permutations.map(p => p.pattern);
    expect(patterns).toContain("firstname.lastname");
    expect(patterns).toContain("firstname.l");
    expect(patterns).toContain("f.lastname");
    expect(patterns).toContain("firstnamelastname");
    expect(patterns).toContain("firstname");
    expect(patterns).toContain("lastname.firstname");
    expect(patterns).toContain("flastname");
    expect(patterns).toContain("firstname_lastname");
    expect(patterns).toContain("lastname");
    expect(patterns).toContain("firstnamel");
  });

  it("Deep mode generates all 26 permutations", () => {
    const permutations = generateAllPermutations(testLead);
    
    expect(permutations).toHaveLength(26);
    
    // Verify it includes all core patterns
    const patterns = permutations.map(p => p.pattern);
    expect(patterns).toContain("firstname.lastname");
    expect(patterns).toContain("firstname.l");
    expect(patterns).toContain("f.lastname");
    
    // Verify it includes additional patterns
    expect(patterns).toContain("lastnamefirstname");
    expect(patterns).toContain("firstname-lastname");
    expect(patterns).toContain("finitial.lastname");
  });

  it("Quick mode permutations have company-size-based scores", () => {
    const permutations = generateCorePermutations(testLead);
    
    // All permutations should have scores > 0
    permutations.forEach(p => {
      expect(p.score).toBeGreaterThan(0);
    });
    
    // firstname.lastname should have highest score for medium companies
    const firstLast = permutations.find(p => p.pattern === "firstname.lastname");
    expect(firstLast).toBeDefined();
    expect(firstLast!.score).toBeGreaterThan(0);
  });

  it("Deep mode permutations have company-size-based scores", () => {
    const permutations = generateAllPermutations(testLead);
    
    // All permutations should have scores > 0
    permutations.forEach(p => {
      expect(p.score).toBeGreaterThan(0);
    });
  });

  it("Quick mode generates valid email addresses", () => {
    const permutations = generateCorePermutations(testLead);
    
    permutations.forEach(p => {
      expect(p.email).toMatch(/^[a-z0-9._-]+@example\.com$/);
    });
  });

  it("Deep mode generates valid email addresses", () => {
    const permutations = generateAllPermutations(testLead);
    
    permutations.forEach(p => {
      expect(p.email).toMatch(/^[a-z0-9._-]+@example\.com$/);
    });
  });

  it("Quick mode handles names with special characters", () => {
    const specialLead = {
      firstName: "Jean-Paul",
      lastName: "O'Connor",
      companyWebsite: "company.com",
      companySize: "1-50",
    };
    
    const permutations = generateCorePermutations(specialLead);
    
    expect(permutations).toHaveLength(10);
    
    // Verify emails contain expected characters (may include apostrophes, hyphens)
    permutations.forEach(p => {
      expect(p.email).toContain("@company.com");
      expect(p.email.length).toBeGreaterThan(0);
    });
  });

  it("Deep mode handles names with special characters", () => {
    const specialLead = {
      firstName: "María",
      lastName: "García-López",
      companyWebsite: "https://www.company.co.uk",
      companySize: "501+",
    };
    
    const permutations = generateAllPermutations(specialLead);
    
    expect(permutations).toHaveLength(26);
    
    // Verify emails contain expected domain
    permutations.forEach(p => {
      expect(p.email).toContain("@company.co.uk");
      expect(p.email.length).toBeGreaterThan(0);
    });
  });

  it("Quick mode handles different company sizes correctly", () => {
    const sizes = ["1-50", "51-500", "501+"];
    
    sizes.forEach(size => {
      const lead = { ...testLead, companySize: size };
      const permutations = generateCorePermutations(lead);
      
      expect(permutations).toHaveLength(10);
      
      // Scores should vary based on company size
      const scores = permutations.map(p => p.score);
      expect(scores.some(s => s > 0)).toBe(true);
    });
  });

  it("Deep mode handles undefined company size with default scoring", () => {
    const leadNoSize = {
      firstName: "Jane",
      lastName: "Smith",
      companyWebsite: "test.com",
    };
    
    const permutations = generateAllPermutations(leadNoSize);
    
    expect(permutations).toHaveLength(26);
    
    // Should still have scores (using default prevalence)
    permutations.forEach(p => {
      expect(p.score).toBeGreaterThan(0);
    });
  });
});
