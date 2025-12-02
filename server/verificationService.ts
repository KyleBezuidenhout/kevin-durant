/**
 * Mail Tester Ninja Verification Service
 * Single API key with rate limiting
 */

import axios from 'axios';

export interface VerificationResult {
  email: string;
  status: 'valid' | 'invalid' | 'catch-all' | 'unknown';
  code?: string;
  message?: string;
  user?: string;
  domain?: string;
  mx?: string;
}

class VerificationService {
  private apiKey: string;
  private requestCount: number = 0;
  private windowStart: number = Date.now();
  private maxRequests: number;
  private windowDuration: number = 30000; // 30 seconds
  private readonly API_ENDPOINT = 'https://happy.mailtester.ninja/ninja';

  constructor(apiKey: string, maxRequestsPerWindow: number = 165) {
    // Ultimate Plan: 170 emails per 30s window
    // SAFETY BUFFER: Use 165 instead of 170 to prevent breaching limit (5-request buffer)
    this.apiKey = apiKey.replace(/[{}]/g, ''); // Remove curly braces if present
    this.maxRequests = maxRequestsPerWindow;
  }

  /**
   * Waits until rate limit window resets if needed
   */
  private async waitForRateLimit(): Promise<void> {
    const now = Date.now();

    // Reset window if 30 seconds have passed
    if (now - this.windowStart >= this.windowDuration) {
      this.requestCount = 0;
      this.windowStart = now;
      return;
    }

    // Check if we've hit the limit
    if (this.requestCount >= this.maxRequests) {
      const waitTime = this.windowDuration - (now - this.windowStart);
      
      if (waitTime > 0) {
        console.log(`[Verification] Rate limit reached (${this.requestCount}/${this.maxRequests}), waiting ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime + 100)); // Add 100ms buffer
        
        // Reset after waiting
        this.requestCount = 0;
        this.windowStart = Date.now();
      }
    }
  }

  /**
   * Detects verification status from API response
   */
  private detectStatus(data: any): 'valid' | 'invalid' | 'catch-all' | 'unknown' {
    const code = data.code?.toString() || '';
    const message = data.message?.toString().toLowerCase() || '';

    // Valid email
    if (
      code === 'ok' ||
      code === '250' ||
      code === '200' ||
      message.includes('accepted') ||
      message.includes('ok') ||
      message.includes('valid')
    ) {
      return 'valid';
    }

    // Catch-all domain
    if (
      code === 'catch_all' ||
      code === 'catch-all' ||
      message.includes('catch') ||
      message.includes('accept all') ||
      message.includes('accept_all')
    ) {
      return 'catch-all';
    }

    // Invalid email
    if (
      code.startsWith('4') ||
      code.startsWith('5') ||
      message.includes('invalid') ||
      message.includes('not found') ||
      message.includes('rejected') ||
      message.includes('does not exist')
    ) {
      return 'invalid';
    }

    // Unknown status
    return 'unknown';
  }

  /**
   * Verifies a single email address with retry logic for rate limits
   */
  async verifyEmail(email: string, retryCount = 0): Promise<VerificationResult> {
    const MAX_RETRIES = 3;
    const BASE_DELAY = 2000; // 2 seconds

    try {
      // Wait for rate limit if needed
      await this.waitForRateLimit();

      // Make the API request
      const response = await axios.get(this.API_ENDPOINT, {
        params: {
          email,
          key: this.apiKey,
        },
        timeout: 30000, // 30 second timeout (some verifications take longer)
        family: 4, // Force IPv4
      });

      // Increment request count
      this.requestCount++;

      // Detect status from response
      const status = this.detectStatus(response.data);

      return {
        email,
        status,
        code: response.data.code?.toString(),
        message: response.data.message?.toString(),
        user: response.data.user?.toString(),
        domain: response.data.domain?.toString(),
        mx: response.data.mx?.toString(),
      };
    } catch (error: any) {
      // Handle 429 (Too Many Requests) with exponential backoff
      if (error.response?.status === 429 && retryCount < MAX_RETRIES) {
        const delay = BASE_DELAY * Math.pow(2, retryCount); // Exponential backoff: 2s, 4s, 8s
        console.warn(`[Verification] Rate limit 429 for ${email}, retrying in ${delay}ms (attempt ${retryCount + 1}/${MAX_RETRIES})`);
        
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.verifyEmail(email, retryCount + 1);
      }

      console.error(`[Verification] Error verifying ${email}:`, error.message);

      return {
        email,
        status: 'unknown',
        message: error.message,
      };
    }
  }

  /**
   * Verifies ALL permutations and returns ALL results
   * Matches Google Sheets workflow: verify everything first, deduplicate later
   */
  async verifyAllPermutations(permutations: Array<{ email: string; score: number; pattern: string }>): Promise<Array<{
    email: string;
    pattern: string;
    score: number;
    status: 'valid' | 'catch-all' | 'invalid' | 'unknown';
    code?: string;
    message?: string;
    mx?: string;
  }>> {
    const results: Array<{
      email: string;
      pattern: string;
      score: number;
      status: 'valid' | 'catch-all' | 'invalid' | 'unknown';
      code?: string;
      message?: string;
      mx?: string;
    }> = [];

    // Verify ALL permutations (no early stopping)
    for (const perm of permutations) {
      const result = await this.verifyEmail(perm.email);

      results.push({
        email: perm.email,
        pattern: perm.pattern,
        score: perm.score,
        status: result.status,
        code: result.code,
        message: result.message,
        mx: result.mx,
      });
    }

    return results;
  }

  /**
   * Gets current rate limit status
   */
  getRateLimitStatus() {
    const now = Date.now();
    const timeRemaining = this.windowDuration - (now - this.windowStart);
    
    return {
      requestCount: this.requestCount,
      maxRequests: this.maxRequests,
      windowDuration: this.windowDuration,
      timeRemaining: Math.max(0, timeRemaining),
      available: this.maxRequests - this.requestCount,
    };
  }
}

export default VerificationService;
