/**
 * Mail Tester Ninja Verification Service
 * Handles email verification with dual API key rotation and rate limiting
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

interface ApiKey {
  key: string;
  requestCount: number;
  windowStart: number;
  maxRequests: number; // 35 for Starter plan
  windowDuration: number; // 30 seconds in milliseconds
}

class VerificationService {
  private apiKeys: ApiKey[] = [];
  private currentKeyIndex = 0;
  private readonly API_ENDPOINT = 'https://happy.mailtester.ninja/ninja';

  constructor(keys: string[]) {
    // Initialize API keys with rate limit tracking
    // Starter plan: 35 emails / 30 seconds
    this.apiKeys = keys.map(key => ({
      key: key.replace(/[{}]/g, ''), // Remove curly braces if present
      requestCount: 0,
      windowStart: Date.now(),
      maxRequests: 35,
      windowDuration: 30000, // 30 seconds
    }));
  }

  /**
   * Gets the next available API key, rotating if necessary
   */
  private getAvailableKey(): ApiKey | null {
    const now = Date.now();

    // Check all keys for availability
    for (let i = 0; i < this.apiKeys.length; i++) {
      const keyIndex = (this.currentKeyIndex + i) % this.apiKeys.length;
      const apiKey = this.apiKeys[keyIndex];

      if (!apiKey) continue;

      // Reset window if 30 seconds have passed
      if (now - apiKey.windowStart >= apiKey.windowDuration) {
        apiKey.requestCount = 0;
        apiKey.windowStart = now;
      }

      // Check if this key has capacity
      if (apiKey.requestCount < apiKey.maxRequests) {
        this.currentKeyIndex = keyIndex;
        return apiKey;
      }
    }

    return null; // All keys exhausted
  }

  /**
   * Waits until an API key becomes available
   */
  private async waitForAvailableKey(): Promise<ApiKey> {
    let apiKey = this.getAvailableKey();

    if (apiKey) {
      return apiKey;
    }

    // Calculate wait time until the oldest window expires
    const now = Date.now();
    const oldestKey = this.apiKeys.reduce((oldest, key) => 
      key.windowStart < oldest.windowStart ? key : oldest
    );

    const waitTime = oldestKey.windowDuration - (now - oldestKey.windowStart);

    if (waitTime > 0) {
      console.log(`[Verification] Rate limit reached, waiting ${waitTime}ms...`);
      await new Promise(resolve => setTimeout(resolve, waitTime + 100)); // Add 100ms buffer
    }

    // Recursively try again
    return this.waitForAvailableKey();
  }

  /**
   * Detects verification status from API response
   */
  private detectStatus(response: any): 'valid' | 'invalid' | 'catch-all' | 'unknown' {
    const code = response.code?.toString().toLowerCase() || '';
    const message = response.message?.toString().toLowerCase() || '';

    // Valid email
    if (
      code === '200' ||
      code === 'ok' ||
      message.includes('valid') ||
      message.includes('deliverable') ||
      message.includes('ok')
    ) {
      return 'valid';
    }

    // Catch-all domain
    if (
      message.includes('catch') ||
      message.includes('accept') ||
      message.includes('all') ||
      message.includes('unknown')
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
   * Verifies a single email address
   */
  async verifyEmail(email: string): Promise<VerificationResult> {
    try {
      // Wait for an available API key
      const apiKey = await this.waitForAvailableKey();

      // Make the API request
      const response = await axios.get(this.API_ENDPOINT, {
        params: {
          email,
          key: apiKey.key,
        },
        timeout: 10000, // 10 second timeout
        family: 4, // Force IPv4
      });

      // Increment request count
      apiKey.requestCount++;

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
      console.error(`[Verification] Error verifying ${email}:`, error.message);

      return {
        email,
        status: 'unknown',
        message: error.message,
      };
    }
  }

  /**
   * Verifies multiple emails with smart logic:
   * - Stops at first valid email
   * - If no valid found, returns highest-scoring catch-all
   * - If no valid or catch-all, returns null
   */
  async verifyPermutations(permutations: Array<{ email: string; score: number; pattern: string }>): Promise<{
    email: string;
    pattern: string;
    score: number;
    status: 'valid' | 'catch-all' | 'invalid';
    code?: string;
    message?: string;
    mx?: string;
    apiCallsUsed: number;
  } | null> {
    let bestCatchAll: {
      email: string;
      pattern: string;
      score: number;
      status: 'catch-all';
      code?: string;
      message?: string;
      mx?: string;
    } | null = null;

    let apiCallsUsed = 0;

    // Verify permutations in order (highest score first)
    for (const perm of permutations) {
      apiCallsUsed++;
      const result = await this.verifyEmail(perm.email);

      if (result.status === 'valid') {
        // Found a valid email! Stop immediately
        return {
          email: perm.email,
          pattern: perm.pattern,
          score: perm.score,
          status: 'valid',
          code: result.code,
          message: result.message,
          mx: result.mx,
          apiCallsUsed,
        };
      }

      if (result.status === 'catch-all') {
        // Track the highest-scoring catch-all
        if (!bestCatchAll || perm.score > bestCatchAll.score) {
          bestCatchAll = {
            email: perm.email,
            pattern: perm.pattern,
            score: perm.score,
            status: 'catch-all',
            code: result.code,
            message: result.message,
            mx: result.mx,
          };
        }
      }

      // Continue to next permutation
    }

    // No valid found, return best catch-all if available
    if (bestCatchAll) {
      return {
        ...bestCatchAll,
        apiCallsUsed,
      };
    }

    // No valid or catch-all found
    return null;
  }

  /**
   * Gets current rate limit status
   */
  getRateLimitStatus() {
    const now = Date.now();
    return this.apiKeys.map((key, index) => ({
      keyIndex: index,
      requestsUsed: key.requestCount,
      maxRequests: key.maxRequests,
      windowTimeRemaining: Math.max(0, key.windowDuration - (now - key.windowStart)),
    }));
  }
}

export default VerificationService;
