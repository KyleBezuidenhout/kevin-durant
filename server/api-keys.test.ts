import { describe, expect, it } from "vitest";
import axios from "axios";

describe("Mail Tester Ninja API Key", () => {
  it("should validate MAIL_TESTER_API_KEY", async () => {
    const apiKey = process.env.MAIL_TESTER_API_KEY;
    
    if (!apiKey) {
      console.warn("MAIL_TESTER_API_KEY not set, skipping test");
      return;
    }

    expect(apiKey).toBeDefined();
    expect(apiKey).not.toBe("");

    // Strip curly braces from key (API requires key without {})
    const strippedKey = apiKey.replace(/[{}]/g, '');

    // Test with a real email domain (example.com returns disabled key error)
    const testEmail = "test@gmail.com";
    const url = `https://happy.mailtester.ninja/ninja?email=${encodeURIComponent(testEmail)}&key=${strippedKey}`;
    
    const response = await axios.get(url);
    
    // Should get a valid response (not a 401/403 auth error)
    expect(response.status).toBe(200);
    expect(response.data).toBeDefined();
    
    console.log("API Key validation result:", response.data);
  }, 30000); // 30 second timeout
});
