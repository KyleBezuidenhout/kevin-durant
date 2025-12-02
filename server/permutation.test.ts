import { describe, expect, it } from "vitest";
import { generatePermutations, generateCorePermutations } from "./permutationEngine";

describe("Permutation Engine", () => {
  it("generates 26 permutations for a valid lead", () => {
    const lead = {
      firstName: "John",
      lastName: "Doe",
      companyWebsite: "https://example.com",
      companySize: "51-500",
    };

    const permutations = generatePermutations(lead);

    expect(permutations).toHaveLength(26);
    expect(permutations[0]).toHaveProperty("email");
    expect(permutations[0]).toHaveProperty("pattern");
    expect(permutations[0]).toHaveProperty("score");
  });

  it("generates correct email formats", () => {
    const lead = {
      firstName: "John",
      lastName: "Doe",
      companyWebsite: "example.com",
    };

    const permutations = generatePermutations(lead);

    const emails = permutations.map(p => p.email);

    // Check for expected patterns
    expect(emails).toContain("john.doe@example.com");
    expect(emails).toContain("doe.john@example.com");
    expect(emails).toContain("johndoe@example.com");
    expect(emails).toContain("doejohn@example.com");
    expect(emails).toContain("john@example.com");
    expect(emails).toContain("doe@example.com");
    expect(emails).toContain("j.doe@example.com");
    expect(emails).toContain("john.d@example.com");
  });

  it("preprocesses names correctly (lowercase, trim)", () => {
    const lead = {
      firstName: "  JOHN  ",
      lastName: "  DOE  ",
      companyWebsite: "example.com",
    };

    const permutations = generatePermutations(lead);

    expect(permutations[0].email).toMatch(/@example\.com$/);
    expect(permutations[0].email).not.toMatch(/[A-Z]/);
    expect(permutations[0].email).not.toMatch(/\s/);
  });

  it("preprocesses domain correctly (removes protocol, www)", () => {
    const lead = {
      firstName: "John",
      lastName: "Doe",
      companyWebsite: "https://www.example.com/path",
    };

    const permutations = generatePermutations(lead);

    expect(permutations[0].email).toMatch(/@example\.com$/);
  });

  it("applies company-size-based scoring", () => {
    const smallCompanyLead = {
      firstName: "John",
      lastName: "Doe",
      companyWebsite: "example.com",
      companySize: "1-50",
    };

    const largeCompanyLead = {
      firstName: "John",
      lastName: "Doe",
      companyWebsite: "example.com",
      companySize: "501+",
    };

    const smallPermutations = generatePermutations(smallCompanyLead);
    const largePermutations = generatePermutations(largeCompanyLead);

    // For small companies, "firstname@" should have higher score
    const smallFirstnameOnly = smallPermutations.find(p => p.pattern === "firstname");
    expect(smallFirstnameOnly).toBeDefined();
    expect(smallFirstnameOnly!.score).toBeGreaterThan(0);

    // For large companies, "firstname.lastname@" should have higher score
    const largeFullName = largePermutations.find(p => p.pattern === "firstname.lastname");
    expect(largeFullName).toBeDefined();
    expect(largeFullName!.score).toBeGreaterThan(0);
  });

  it("sorts core permutations by score descending", () => {
    const lead = {
      firstName: "John",
      lastName: "Doe",
      companyWebsite: "example.com",
      companySize: "51-500",
    };

    // Use generateCorePermutations instead of generatePermutations
    // Core permutations are sorted, additional permutations are separate
    const permutations = generateCorePermutations(lead);

    for (let i = 0; i < permutations.length - 1; i++) {
      expect(permutations[i].score).toBeGreaterThanOrEqual(permutations[i + 1].score);
    }
  });

  it("throws error for invalid lead data", () => {
    expect(() => {
      generatePermutations({
        firstName: "",
        lastName: "Doe",
        companyWebsite: "example.com",
      });
    }).toThrow();

    expect(() => {
      generatePermutations({
        firstName: "John",
        lastName: "",
        companyWebsite: "example.com",
      });
    }).toThrow();

    expect(() => {
      generatePermutations({
        firstName: "John",
        lastName: "Doe",
        companyWebsite: "",
      });
    }).toThrow();
  });
});
