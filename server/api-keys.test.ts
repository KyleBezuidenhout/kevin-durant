import { describe, expect, it } from "vitest";
import axios from "axios";

describe("Mail Tester Ninja API Keys", () => {
  it("should validate MAIL_TESTER_API_KEY_1", async () => {
    const apiKey1 = process.env.MAIL_TESTER_API_KEY_1;
    expect(apiKey1).toBeDefined();
    expect(apiKey1).not.toBe("");

    // Test with a simple email verification
    const testEmail = "test@example.com";
    const url = `https://happy.mailtester.ninja/ninja?email=${encodeURIComponent(testEmail)}&key=${apiKey1}`;
    
    const response = await axios.get(url);
    
    // Should get a valid response (not a 401/403 auth error)
    expect(response.status).toBe(200);
    expect(response.data).toBeDefined();
  }, 30000); // 30 second timeout

  it("should validate MAIL_TESTER_API_KEY_2", async () => {
    const apiKey2 = process.env.MAIL_TESTER_API_KEY_2;
    expect(apiKey2).toBeDefined();
    expect(apiKey2).not.toBe("");

    // Test with a simple email verification
    const testEmail = "test@example.com";
    const url = `https://happy.mailtester.ninja/ninja?email=${encodeURIComponent(testEmail)}&key=${apiKey2}`;
    
    const response = await axios.get(url);
    
    // Should get a valid response (not a 401/403 auth error)
    expect(response.status).toBe(200);
    expect(response.data).toBeDefined();
  }, 30000); // 30 second timeout
});
