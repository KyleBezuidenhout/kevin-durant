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

    // Test with a simple email verification
    const testEmail = "test@example.com";
    const url = `https://happy.mailtester.ninja/ninja?email=${encodeURIComponent(testEmail)}&key=${apiKey}`;
    
    const response = await axios.get(url);
    
    // Should get a valid response (not a 401/403 auth error)
    expect(response.status).toBe(200);
    expect(response.data).toBeDefined();
    
    console.log("API Key validation result:", response.data);
  }, 30000); // 30 second timeout
});
