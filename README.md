# Lead Enrichment Pipeline

**Automated Email Discovery & Verification System**

A production-ready web application that generates and verifies email addresses for B2B leads using intelligent permutation logic and real-time verification through the Mail Tester Ninja API.

---

## Table of Contents

1. [Overview](#overview)
2. [Core Features](#core-features)
3. [Architecture & Data Flow](#architecture--data-flow)
4. [Email Permutation Engine](#email-permutation-engine)
5. [Database Schema](#database-schema)
6. [API Integration](#api-integration)
7. [Authentication System](#authentication-system)
8. [Admin Dashboard](#admin-dashboard)
9. [User Guide](#user-guide)
10. [Developer Setup](#developer-setup)
11. [Environment Variables](#environment-variables)
12. [Troubleshooting](#troubleshooting)

---

## Overview

The Lead Enrichment Pipeline solves a critical B2B sales challenge: finding verified email addresses for potential leads when you only have their name and company website. The system generates up to 26 different email permutations per lead (e.g., john.doe@company.com, j.doe@company.com, johndoe@company.com) and verifies each one using a professional email verification API, ultimately delivering the highest-confidence valid email for each lead.

### The Problem

Sales and marketing teams often have incomplete lead data—typically just a first name, last name, and company website. Manually guessing email formats is time-consuming, error-prone, and risks damaging sender reputation through bounced emails. Existing solutions are either too expensive, too slow, or lack the intelligence to prioritize high-probability email patterns.

### The Solution

This application automates the entire email discovery workflow through four key stages:

**Stage 1: CSV Upload & Column Mapping** — Users upload a CSV file containing lead data (first name, last name, company website, optional company size). The system intelligently parses the CSV, detects headers, and provides a visual column mapping interface to ensure correct field assignment.

**Stage 2: Intelligent Permutation Generation** — For each lead, the system generates 26 email permutations based on industry-standard patterns. Each pattern is assigned a prevalence score (1-10) based on real-world adoption rates, with company size factoring into the scoring algorithm. For example, firstname.lastname@domain.com scores higher for companies with 51-500 employees, while firstnamelastname@domain.com is more common in smaller organizations (1-50 employees).

**Stage 3: Parallel Verification** — The system verifies all 26 permutations concurrently (10 emails at a time) using the Mail Tester Ninja API, which checks SMTP validity, catch-all status, and MX records. Verification respects rate limits (165 emails per 30 seconds for Ultimate plan) and includes automatic retry logic with exponential backoff.

**Stage 4: Deduplication & Export** — After all verifications complete, the system selects the highest-scoring valid email for each lead. If no valid email is found, it falls back to the highest-scoring catch-all email. Results are exported to CSV with all original columns preserved, plus two new columns: **Email** (the verified address) and **Verification Status** (valid/catch-all/invalid).

---

## Core Features

### Multi-User System with Role-Based Access

The application supports unlimited users through a simple name-based authentication system. Users enter their name on the login page and receive a 30-day session cookie. Each user sees only their own job history, ensuring complete data isolation. The system includes a special admin account (**Admin 101**) with elevated privileges to view all users' jobs, monitor API usage, and access system-wide statistics.

### Real-Time Job Processing with Progress Tracking

Jobs are processed in the background using a queue-based system. Users can monitor real-time progress through a visual progress bar that updates as each lead is verified. The job history dashboard displays all completed and in-progress jobs with key metrics: total leads, valid emails found, hit rate percentage, and processing time estimates.

### Smart Rate Limiting & Parallel Processing

The verification engine implements intelligent rate limiting to maximize throughput while respecting API constraints. With an Ultimate plan (165 requests per 30 seconds), the system processes emails in batches of 10 concurrent requests, achieving 10x faster verification compared to sequential processing. Automatic retry logic handles transient failures, and the system gracefully degrades performance during rate limit periods rather than failing entirely.

### Comprehensive Admin Dashboard

Administrators can access a dedicated dashboard showing system-wide metrics: total API calls used today, remaining quota, reset countdown, and usage percentage with color-coded warnings (green <70%, yellow 70-90%, red >90%). The dashboard also displays per-user statistics (total jobs, average hit rate) and allows filtering jobs by user, date range, or status.

### Job Cancellation & Soft Deletion

Users can cancel running jobs at any time through a prominent cancel button on the job card. Cancelled jobs stop immediately and are marked with a "cancelled" status. Completed jobs can be soft-deleted from the UI (hidden from the job list but preserved in the database for audit purposes). This ensures users can clean up their interface without losing historical data.

### CSV Export with Original Columns Preserved

All CSV exports maintain the original structure of the uploaded file, adding only two new columns at the end: **Email** and **Verification Status**. This design ensures compatibility with existing CRM systems and workflows. Users can export results at any time, even while jobs are still processing (partial results are included).

---

## Architecture & Data Flow

### Technology Stack

The application is built on a modern full-stack architecture designed for scalability and maintainability:

**Frontend:** React 19 with TypeScript provides a type-safe, component-based UI. Tailwind CSS 4 handles styling with a dark theme optimized for professional use. tRPC 11 eliminates the need for manual API client code by generating type-safe hooks directly from backend procedures. Wouter provides lightweight client-side routing.

**Backend:** Node.js 22 with Express 4 serves the API and static assets. tRPC handles all client-server communication with end-to-end type safety. Drizzle ORM manages database interactions with a schema-first approach. JWT-based session management (via jose library) provides secure authentication.

**Database:** MySQL (TiDB Serverless) stores all application data across six tables: users, jobs, leads, permutations, results, and api_usage. The schema is designed for efficient querying and supports complex analytics queries for the admin dashboard.

**External Services:** Mail Tester Ninja API (Ultimate plan) performs email verification. Manus OAuth provides optional single sign-on for users who prefer OAuth over name-based login.

### Complete Data Flow

#### 1. CSV Upload & Parsing

When a user uploads a CSV file, the frontend reads it using the browser's File API and parses it with PapaParse. The first row is treated as headers, and the remaining rows become lead records. The system validates that the file contains at least one data row and that headers are present.

```typescript
// Frontend: client/src/pages/Home.tsx
const handleFileUpload = (file: File) => {
  Papa.parse(file, {
    header: true,
    complete: (results) => {
      setHeaders(results.meta.fields);
      setLeads(results.data);
      setStep('mapping');
    }
  });
};
```

#### 2. Column Mapping

The user maps CSV columns to required fields (First Name, Last Name, Company Website) and optional fields (Company Size). The mapping interface shows a preview of the first 5 rows to help users verify correct assignments. Once mapping is complete, the frontend transforms the raw CSV data into a structured format expected by the backend.

```typescript
// Frontend: client/src/components/ColumnMapping.tsx
const transformedLeads = leads.map(row => ({
  firstName: row[columnMapping.firstName],
  lastName: row[columnMapping.lastName],
  companyWebsite: row[columnMapping.companyWebsite],
  companySize: columnMapping.companySize ? row[columnMapping.companySize] : undefined,
  originalData: row // Preserve all original columns
}));
```

#### 3. Job Creation

The frontend sends the transformed leads to the backend via a tRPC mutation. The backend creates a new job record in the database with status "processing" and inserts all leads into the leads table. Each lead is linked to the job via a foreign key relationship.

```typescript
// Backend: server/routers.ts
create: protectedProcedure
  .input(z.object({
    filename: z.string().optional(),
    leads: z.array(z.object({
      firstName: z.string(),
      lastName: z.string(),
      companyWebsite: z.string(),
      companySize: z.string().optional(),
      originalData: z.record(z.string(), z.any()).optional(),
    })),
  }))
  .mutation(async ({ ctx, input }) => {
    const jobId = await db.createJob({
      userId: ctx.user.id,
      filename: input.filename,
      totalLeads: input.leads.length,
      status: 'processing',
    });
    
    await db.createLeads(jobId, input.leads);
    
    // Start background processing
    processJob(jobId).catch(console.error);
    
    return { jobId };
  });
```

#### 4. Permutation Generation

For each lead, the permutation engine generates all 26 email patterns by combining the first name, last name, and company domain. The domain is extracted from the company website URL (e.g., "https://www.example.com" → "example.com"). Each permutation is assigned a prevalence score based on the pattern type and company size.

```typescript
// Backend: server/permutationEngine.ts
export function generateAllPermutations(
  firstName: string,
  lastName: string,
  domain: string,
  companySize?: string
): EmailPermutation[] {
  const f = firstName.toLowerCase().trim();
  const l = lastName.toLowerCase().trim();
  const fInitial = f.charAt(0);
  const lInitial = l.charAt(0);
  
  const patterns: EmailPermutation[] = [
    { email: `${f}.${l}@${domain}`, pattern: 'firstname.lastname', score: getScore('firstname.lastname', companySize) },
    { email: `${f}${l}@${domain}`, pattern: 'firstnamelastname', score: getScore('firstnamelastname', companySize) },
    { email: `${fInitial}.${l}@${domain}`, pattern: 'f.lastname', score: getScore('f.lastname', companySize) },
    // ... 23 more patterns
  ];
  
  return patterns;
}
```

#### 5. Parallel Verification

The job processor verifies all permutations in parallel batches of 10. For each batch, it sends concurrent requests to the Mail Tester Ninja API and waits for all responses before proceeding to the next batch. This approach maximizes throughput while respecting the 165 requests per 30 seconds rate limit.

```typescript
// Backend: server/jobProcessor.ts
async function verifyBatch(permutations: EmailPermutation[]): Promise<VerificationResult[]> {
  const batchSize = 10;
  const results: VerificationResult[] = [];
  
  for (let i = 0; i < permutations.length; i += batchSize) {
    const batch = permutations.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(p => verificationService.verifyEmail(p.email))
    );
    results.push(...batchResults);
    
    // Update progress
    const progress = Math.floor(((i + batch.length) / permutations.length) * 100);
    await db.updateJobProgress(jobId, progress);
  }
  
  return results;
}
```

#### 6. Deduplication

After all permutations are verified, the system selects the best email for each lead. It first looks for any valid emails and picks the one with the highest prevalence score. If no valid emails exist, it falls back to the highest-scoring catch-all email. If no valid or catch-all emails are found, the lead is marked as invalid.

```typescript
// Backend: server/jobProcessor.ts
function deduplicateResults(permutations: VerifiedPermutation[]): Result[] {
  const leadGroups = groupBy(permutations, p => p.leadId);
  
  return Object.entries(leadGroups).map(([leadId, perms]) => {
    const validEmails = perms.filter(p => p.status === 'valid');
    const catchAllEmails = perms.filter(p => p.status === 'catch-all');
    
    if (validEmails.length > 0) {
      const best = maxBy(validEmails, p => p.score);
      return { leadId, email: best.email, status: 'valid', mxRecord: best.mxRecord };
    } else if (catchAllEmails.length > 0) {
      const best = maxBy(catchAllEmails, p => p.score);
      return { leadId, email: best.email, status: 'catch-all', mxRecord: best.mxRecord };
    } else {
      return { leadId, email: null, status: 'invalid', mxRecord: null };
    }
  });
}
```

#### 7. CSV Export

When a user clicks "Export All", the backend retrieves all results for the job, joins them with the original lead data, and constructs a CSV string with all original columns plus the two new columns (Email, Verification Status). The CSV is returned as a downloadable file.

```typescript
// Backend: server/routers.ts
exportCsv: protectedProcedure
  .input(z.object({ jobId: z.number() }))
  .mutation(async ({ ctx, input }) => {
    const job = await db.getJobById(input.jobId);
    const leads = await db.getLeadsByJobId(input.jobId);
    const results = await db.getResultsByJobId(input.jobId);
    
    const rows = leads.map(lead => {
      const result = results.find(r => r.leadId === lead.id);
      return {
        ...lead.originalData,
        Email: result?.email || '',
        'Verification Status': result?.status || 'invalid'
      };
    });
    
    const csv = Papa.unparse(rows);
    return { csv, filename: `${job.filename}_enriched.csv` };
  });
```

---

## Email Permutation Engine

The permutation engine is the core intelligence of the system. It generates 26 distinct email patterns based on industry research and real-world data. Each pattern has a prevalence score (1-10) that reflects how commonly it's used across different company sizes.

### The 26 Email Patterns

The patterns are divided into three categories: **Core Patterns** (10 most common), **Additional Patterns** (16 less common), and **Specialty Patterns** (variations with underscores, hyphens, and middle initials).

| Pattern | Example | Prevalence Score (1-50 employees) | Prevalence Score (51-500 employees) | Prevalence Score (501+ employees) |
|---------|---------|-----------------------------------|-------------------------------------|-----------------------------------|
| firstname.lastname | john.doe@company.com | 8 | 10 | 10 |
| firstnamelastname | johndoe@company.com | 9 | 7 | 5 |
| f.lastname | j.doe@company.com | 7 | 8 | 9 |
| firstname.l | john.d@company.com | 6 | 7 | 8 |
| firstname | john@company.com | 8 | 6 | 4 |
| lastname.firstname | doe.john@company.com | 5 | 6 | 7 |
| lastnamefirstname | doejohn@company.com | 4 | 3 | 2 |
| f.l | j.d@company.com | 3 | 4 | 5 |
| flastname | jdoe@company.com | 7 | 8 | 9 |
| firstnamel | johnd@company.com | 5 | 6 | 7 |
| firstname_lastname | john_doe@company.com | 6 | 5 | 4 |
| firstname-lastname | john-doe@company.com | 5 | 4 | 3 |
| f_lastname | j_doe@company.com | 4 | 3 | 2 |
| f-lastname | j-doe@company.com | 3 | 2 | 1 |
| lastname | doe@company.com | 4 | 3 | 2 |
| lastname.f | doe.j@company.com | 3 | 4 | 5 |
| lastnamef | doej@company.com | 2 | 3 | 4 |
| l.firstname | d.john@company.com | 2 | 2 | 3 |
| lfirstname | djohn@company.com | 2 | 2 | 2 |
| lastname_firstname | doe_john@company.com | 3 | 2 | 1 |
| lastname-firstname | doe-john@company.com | 2 | 1 | 1 |
| l_firstname | d_john@company.com | 1 | 1 | 1 |
| l-firstname | d-john@company.com | 1 | 1 | 1 |
| firstname.m.lastname | john.m.doe@company.com | 2 | 3 | 4 |
| f.m.lastname | j.m.doe@company.com | 1 | 2 | 3 |
| firstnamem.lastname | johnm.doe@company.com | 1 | 1 | 2 |

### Scoring Algorithm

The scoring algorithm adjusts prevalence scores based on company size, reflecting real-world patterns observed in B2B email data:

**Small Companies (1-50 employees)** tend to use simpler, more casual formats like firstnamelastname@domain.com or firstname@domain.com. These companies often lack formal IT policies and choose whatever format feels natural.

**Medium Companies (51-500 employees)** typically standardize on firstname.lastname@domain.com or f.lastname@domain.com as they implement email policies and directory services (e.g., Microsoft Active Directory).

**Large Companies (501+ employees)** almost exclusively use firstname.lastname@domain.com or f.lastname@domain.com to avoid naming collisions and maintain consistency across thousands of employees.

```typescript
// Backend: server/permutationEngine.ts
function getScore(pattern: string, companySize?: string): number {
  const sizeCategory = companySize ? categor izeCompanySize(companySize) : 'unknown';
  const scoreMap = PATTERN_PREVALENCE_MAP[pattern];
  
  if (!scoreMap) return 5; // Default score
  
  if (sizeCategory === 'small') return scoreMap.small;
  if (sizeCategory === 'medium') return scoreMap.medium;
  if (sizeCategory === 'large') return scoreMap.large;
  
  // Unknown size: use average
  return Math.round((scoreMap.small + scoreMap.medium + scoreMap.large) / 3);
}

function categorizeCompanySize(companySize: string): 'small' | 'medium' | 'large' | 'unknown' {
  const size = parseInt(companySize);
  if (isNaN(size)) return 'unknown';
  
  if (size <= 50) return 'small';
  if (size <= 500) return 'medium';
  return 'large';
}
```

### Domain Extraction

The system extracts clean domains from company websites by removing protocols, subdomains (www), and paths:

```typescript
// Backend: server/permutationEngine.ts
function extractDomain(url: string): string {
  let domain = url.toLowerCase().trim();
  
  // Remove protocol
  domain = domain.replace(/^https?:\/\//, '');
  
  // Remove www subdomain
  domain = domain.replace(/^www\./, '');
  
  // Remove path and query string
  domain = domain.split('/')[0].split('?')[0];
  
  return domain;
}
```

---

## Database Schema

The application uses six tables to store all data. The schema is designed for efficient querying and supports complex analytics queries.

### Users Table

Stores user accounts with support for both name-based and OAuth authentication.

```sql
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  openId VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255),
  email VARCHAR(255),
  passwordHash VARCHAR(255),
  loginMethod VARCHAR(50),
  role ENUM('admin', 'user') DEFAULT 'user',
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  lastSignedIn TIMESTAMP
);
```

**Key Fields:**
- `openId`: Unique identifier for the user (either OAuth ID or generated from name)
- `loginMethod`: How the user authenticated (name, google, email, etc.)
- `role`: User role (admin or user) - only "Admin 101" gets admin role

### Jobs Table

Tracks enrichment jobs with progress and status.

```sql
CREATE TABLE jobs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT NOT NULL,
  filename VARCHAR(255),
  totalLeads INT NOT NULL,
  processedLeads INT DEFAULT 0,
  validCount INT DEFAULT 0,
  catchAllCount INT DEFAULT 0,
  invalidCount INT DEFAULT 0,
  status ENUM('processing', 'completed', 'failed', 'cancelled') DEFAULT 'processing',
  progress INT DEFAULT 0,
  parentJobId INT,
  deletedAt TIMESTAMP,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  FOREIGN KEY (parentJobId) REFERENCES jobs(id)
);
```

**Key Fields:**
- `progress`: Percentage complete (0-100)
- `validCount`, `catchAllCount`, `invalidCount`: Result counts for dashboard display
- `parentJobId`: Links re-run jobs to original jobs (currently unused after simplification)
- `deletedAt`: Soft delete timestamp (NULL = visible, non-NULL = hidden)

### Leads Table

Stores input lead data with original CSV columns preserved.

```sql
CREATE TABLE leads (
  id INT PRIMARY KEY AUTO_INCREMENT,
  jobId INT NOT NULL,
  firstName VARCHAR(255) NOT NULL,
  lastName VARCHAR(255) NOT NULL,
  companyWebsite VARCHAR(255) NOT NULL,
  companySize VARCHAR(50),
  originalData JSON,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (jobId) REFERENCES jobs(id) ON DELETE CASCADE
);
```

**Key Fields:**
- `originalData`: JSON object containing all original CSV columns (enables full export)

### Permutations Table

Stores all generated and verified email permutations.

```sql
CREATE TABLE permutations (
  id INT PRIMARY KEY AUTO_INCREMENT,
  leadId INT NOT NULL,
  email VARCHAR(255) NOT NULL,
  pattern VARCHAR(100) NOT NULL,
  score INT NOT NULL,
  status ENUM('valid', 'catch-all', 'invalid', 'unknown') DEFAULT 'unknown',
  mxRecord VARCHAR(255),
  verifiedAt TIMESTAMP,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (leadId) REFERENCES leads(id) ON DELETE CASCADE
);
```

**Key Fields:**
- `status`: Verification result (valid, catch-all, invalid, unknown)
- `mxRecord`: Mail exchange server for the domain
- `verifiedAt`: Timestamp of verification (for debugging)

### Results Table

Stores the final deduplicated email for each lead (one row per lead).

```sql
CREATE TABLE results (
  id INT PRIMARY KEY AUTO_INCREMENT,
  leadId INT UNIQUE NOT NULL,
  email VARCHAR(255),
  status ENUM('valid', 'catch-all', 'invalid') NOT NULL,
  mxRecord VARCHAR(255),
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (leadId) REFERENCES leads(id) ON DELETE CASCADE
);
```

**Key Fields:**
- `leadId`: Unique constraint ensures one result per lead
- `email`: NULL if no valid or catch-all email found

### API Usage Table

Tracks API calls for rate limiting and usage analytics.

```sql
CREATE TABLE api_usage (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT NOT NULL,
  jobId INT NOT NULL,
  apiCallsUsed INT NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  FOREIGN KEY (jobId) REFERENCES jobs(id) ON DELETE CASCADE
);
```

**Key Fields:**
- `apiCallsUsed`: Number of API calls made (incremented for each verification)
- `timestamp`: Used to calculate daily usage (reset at midnight UTC)

---

## API Integration

The system integrates with the Mail Tester Ninja API to perform real-time email verification.

### Mail Tester Ninja API

Mail Tester Ninja is a professional email verification service that checks SMTP validity, catch-all status, and MX records. The service offers multiple plan tiers with different rate limits:

- **Starter Plan**: 35 requests per 30 seconds
- **Professional Plan**: 100 requests per 30 seconds
- **Ultimate Plan**: 170 requests per 30 seconds (this project uses Ultimate)

### API Request Format

```http
GET https://api.mailtester.ninja/v1/verify?email=john.doe@example.com
Authorization: Bearer YOUR_API_KEY
```

### API Response Format

```json
{
  "code": "ok",
  "message": "Valid email",
  "domain": "example.com",
  "mx": "mail.example.com",
  "connections": 1,
  "limit": 500000,
  "rate": 1,
  "email": "john.doe@example.com",
  "user": "john.doe"
}
```

**Response Codes:**
- `ok`: Email is valid and deliverable
- `catch_all`: Domain accepts all emails (cannot verify specific address)
- `ko`: Email is invalid or undeliverable
- `timeout`: Verification timed out (treated as unknown)

### Verification Service Implementation

The verification service handles API communication, rate limiting, and error handling.

```typescript
// Backend: server/verificationService.ts
class VerificationService {
  private apiKey: string;
  private requestQueue: number[] = [];
  private maxRequestsPer30Seconds: number = 165; // Ultimate plan with 5-request buffer
  private timeout: number = 30000; // 30 seconds
  
  async verifyEmail(email: string): Promise<VerificationResult> {
    await this.enforceRateLimit();
    
    try {
      const response = await axios.get(
        `https://api.mailtester.ninja/v1/verify`,
        {
          params: { email },
          headers: { Authorization: `Bearer ${this.apiKey}` },
          timeout: this.timeout
        }
      );
      
      return this.parseResponse(response.data);
    } catch (error) {
      if (error.code === 'ECONNABORTED') {
        return { status: 'unknown', mxRecord: null };
      }
      throw error;
    }
  }
  
  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const thirtySecondsAgo = now - 30000;
    
    // Remove requests older than 30 seconds
    this.requestQueue = this.requestQueue.filter(t => t > thirtySecondsAgo);
    
    // Wait if at capacity
    if (this.requestQueue.length >= this.maxRequestsPer30Seconds) {
      const oldestRequest = this.requestQueue[0];
      const waitTime = 30000 - (now - oldestRequest) + 100; // Add 100ms buffer
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return this.enforceRateLimit(); // Recursive call after waiting
    }
    
    // Track this request
    this.requestQueue.push(now);
  }
  
  private parseResponse(data: any): VerificationResult {
    const status = data.code === 'ok' ? 'valid' :
                   data.code === 'catch_all' ? 'catch-all' : 'invalid';
    const mxRecord = data.mx || null;
    
    return { status, mxRecord };
  }
}
```

### Rate Limiting Strategy

The rate limiting implementation uses a sliding window algorithm to ensure compliance with API limits:

**Step 1: Track Request Timestamps** — Every API call is recorded with its timestamp in a queue.

**Step 2: Prune Old Requests** — Before each new request, the queue is filtered to remove timestamps older than 30 seconds.

**Step 3: Check Capacity** — If the queue length exceeds the limit (165), the system calculates how long to wait until the oldest request falls outside the 30-second window.

**Step 4: Wait and Retry** — The system sleeps for the calculated wait time, then recursively calls the rate limit check.

This approach guarantees that no more than 165 requests occur in any 30-second window, preventing API rejections and account suspensions.

---

## Authentication System

The application supports two authentication methods: **name-based login** (primary) and **Manus OAuth** (optional).

### Name-Based Login

Name-based login provides a frictionless user experience without requiring passwords or email verification. Users simply enter their name and receive a 30-day session cookie.

**Login Flow:**

1. User enters their name on the login page
2. Frontend sends name to `auth.loginByName` endpoint
3. Backend checks if user exists in database (by name)
4. If user doesn't exist, backend creates new user with generated openId
5. Backend generates JWT session token with required fields (openId, appId, name)
6. Backend sets session cookie with 30-day expiry
7. Frontend redirects to main app

**Special Admin Account:**

The name "Admin 101" is hardcoded to receive admin role on login. This provides a simple way to access admin features without complex role management.

```typescript
// Backend: server/routers.ts
loginByName: publicProcedure
  .input(z.object({ name: z.string().min(1).max(100) }))
  .mutation(async ({ ctx, input }) => {
    const { name } = input;
    
    let user = await db.getUserByName(name);
    
    if (!user) {
      const openId = `name_${name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
      const isAdmin = name === 'Admin 101';
      const userId = await db.createUser({
        openId,
        name,
        email: null,
        loginMethod: 'name',
        role: isAdmin ? 'admin' : 'user',
      });
      user = await db.getUserById(userId);
    }
    
    await db.updateUserLastSignedIn(user.id);
    
    const { sdk } = await import('./_core/sdk');
    const token = await sdk.createSessionToken(user.openId, { 
      name: user.name || '',
      expiresInMs: 30 * 24 * 60 * 60 * 1000 // 30 days
    });
    
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.cookie(COOKIE_NAME, token, cookieOptions);
    
    return { user };
  });
```

### Manus OAuth

Manus OAuth provides single sign-on for users who prefer OAuth authentication. The OAuth flow is handled by the Manus platform and integrated via the SDK.

**OAuth Flow:**

1. User clicks "Sign In with Manus OAuth"
2. User is redirected to Manus OAuth portal
3. User authenticates with Google/Microsoft/GitHub/Email
4. Manus redirects back to app with authorization code
5. Backend exchanges code for access token
6. Backend fetches user info from Manus API
7. Backend creates/updates user in database
8. Backend generates session token and sets cookie
9. User is redirected to main app

### Session Management

Sessions are managed using JWT tokens signed with the `JWT_SECRET` environment variable. The token payload includes three required fields:

```typescript
type SessionPayload = {
  openId: string;  // Unique user identifier
  appId: string;   // Application ID (from VITE_APP_ID)
  name: string;    // User's display name
};
```

The session verification logic (in `server/_core/sdk.ts`) validates that all three fields are present and non-empty. This was the root cause of the login bug—the initial implementation only included `userId` in the payload, causing verification to fail with "Session payload missing required fields".

---

## Admin Dashboard

The admin dashboard provides system-wide visibility and management capabilities for users with admin role.

### Accessing the Dashboard

Only users with `role = 'admin'` can access the dashboard. The "Admin Dashboard" button appears in the header for admin users. Regular users do not see this button.

To log in as admin, enter **"Admin 101"** on the login page. This name is hardcoded to receive admin privileges.

### Dashboard Features

#### System-Wide Job Monitoring

The dashboard displays all jobs from all users in a unified table with the following columns:

- Job ID
- User Name
- Filename
- Total Leads
- Valid/Catch-All/Invalid Counts
- Hit Rate %
- Status
- Created At

Users can filter jobs by:
- User name (dropdown)
- Date range (date picker)
- Status (all, processing, completed, failed, cancelled)

#### API Usage Tracking

The dashboard shows real-time API usage statistics:

- **API Calls Used Today**: Total verifications performed since midnight UTC
- **Remaining Calls**: Calls left before hitting daily limit (if applicable)
- **Reset Countdown**: Time until usage resets (midnight UTC)
- **Usage Percentage**: Visual progress bar with color coding:
  - Green: 0-70% (normal)
  - Yellow: 70-90% (warning)
  - Red: 90-100% (critical)

The usage data is calculated by summing `apiCallsUsed` from the `api_usage` table for all records with `timestamp >= today at 00:00 UTC`.

#### User Statistics

The dashboard displays per-user analytics:

- Total jobs created
- Total leads processed
- Average hit rate (% of leads with valid emails)
- Most recent job date

This helps identify power users and monitor system adoption.

### Admin Permissions

Admins can:
- View all jobs from all users
- Export any user's results to CSV
- Monitor API usage across the entire system
- View user statistics

Admins cannot:
- Delete other users' jobs (only users can delete their own jobs)
- Modify other users' data
- Change user roles (roles are assigned at login based on name)

---

## User Guide

This section provides step-by-step instructions for using the application.

### Step 1: Login

Navigate to the application URL. You will see the login page with two options:

**Option A: Name-Based Login**
1. Enter your name in the text field (e.g., "John Smith")
2. Click "Continue"
3. You will be logged in and redirected to the main app

**Option B: Manus OAuth**
1. Click "Sign In with Manus OAuth"
2. Authenticate with your preferred provider (Google, Microsoft, GitHub, or Email)
3. You will be redirected back to the app and logged in automatically

**Note:** To access admin features, enter "Admin 101" as your name.

### Step 2: Upload CSV

On the main page, you will see the "New Enrichment Job" section.

1. Click "Choose File" or drag and drop a CSV file into the upload zone
2. The CSV must contain at least three columns: First Name, Last Name, and Company Website
3. Optional: Include a Company Size column for more accurate scoring
4. After upload, you will see a success message with the number of leads detected

**CSV Format Example:**

```csv
First Name,Last Name,Company Website,Company Size
John,Doe,https://www.example.com,150
Jane,Smith,acme.com,25
Bob,Johnson,www.techcorp.io,500
```

**Important Notes:**
- The first row must contain headers
- Company Website can include or omit protocol (http://, https://) and www subdomain
- Company Size should be a number (employees) or range (e.g., "50-100")
- All other columns will be preserved in the export

### Step 3: Map Columns

After upload, you will be taken to the Column Mapping page.

1. Use the dropdown menus to map your CSV columns to required fields:
   - **First Name** (required)
   - **Last Name** (required)
   - **Company Website** (required)
   - **Company Size** (optional)
2. Review the CSV preview (first 5 rows) to verify correct mapping
3. Check the time estimate displayed below the mode selection
4. Click "Start Enrichment Job"

**Time Estimate:**

The system calculates estimated processing time based on:
- Number of leads × 26 permutations = total verifications
- Rate limit (165 verifications per 30 seconds)
- Parallel processing (10 concurrent requests)

Example: 100 leads = 2,600 verifications ≈ 8 minutes

### Step 4: Monitor Progress

After starting the job, you will see it appear in the "Job History & Filters" section.

1. The job card shows real-time progress with a percentage and progress bar
2. Key metrics are displayed:
   - Total Leads
   - Valid/Catch-All/Invalid counts (updated in real-time)
   - Hit Rate % (color-coded: green ≥50%, yellow ≥25%, red <25%)
   - Status (Processing, Completed, Failed, Cancelled)
3. Click the job card to expand and see additional options

**Cancelling a Job:**

If you need to stop a job, click the "Cancel Job" button (X icon) in the top-right corner of the job card. The job will stop immediately and be marked as "cancelled".

### Step 5: Export Results

Once the job is completed, you can export results to CSV.

1. Click on the completed job card to expand it
2. You will see three export buttons:
   - **Export All**: All leads with their results
   - **Export Valid**: Only leads with valid emails
   - **Export Catch-All**: Only leads with catch-all emails
   - **Export Invalid**: Only leads with no valid email found
3. Click the desired export button
4. The CSV file will download automatically

**Export Format:**

The exported CSV contains all original columns plus two new columns at the end:
- **Email**: The verified email address (or empty if invalid)
- **Verification Status**: valid, catch-all, or invalid

Example:

```csv
First Name,Last Name,Company Website,Company Size,Email,Verification Status
John,Doe,https://www.example.com,150,john.doe@example.com,valid
Jane,Smith,acme.com,25,jane@acme.com,valid
Bob,Johnson,www.techcorp.io,500,bob.johnson@techcorp.io,catch-all
```

### Step 6: Delete Completed Jobs

To clean up your job history:

1. Click on a completed job card to expand it
2. Click the "Delete" button (trash icon) in the top-right corner
3. Confirm the deletion in the dialog
4. The job will be hidden from your job list (but preserved in the database)

**Note:** Deleted jobs can be restored by an administrator if needed (by setting `deletedAt` to NULL in the database).

---

## Developer Setup

Follow these instructions to set up the project locally for development.

### Prerequisites

- **Node.js 22+**: Download from [nodejs.org](https://nodejs.org)
- **pnpm 9+**: Install with `npm install -g pnpm`
- **MySQL Database**: TiDB Serverless (recommended) or local MySQL 8+
- **Mail Tester Ninja API Key**: Sign up at [mailtester.ninja](https://mailtester.ninja) (Ultimate plan recommended)

### Installation Steps

#### 1. Clone the Repository

```bash
git clone https://github.com/yourusername/lead-enrichment-mvp.git
cd lead-enrichment-mvp
```

#### 2. Install Dependencies

```bash
pnpm install
```

#### 3. Configure Environment Variables

Create a `.env` file in the project root with the following variables:

```env
# Database
DATABASE_URL=mysql://user:password@host:port/database

# Authentication
JWT_SECRET=your-random-secret-key-here

# Mail Tester Ninja API
MAIL_TESTER_API_KEY=your-api-key-here

# Manus OAuth (optional)
VITE_APP_ID=your-app-id
OAUTH_SERVER_URL=https://api.manus.im
VITE_OAUTH_PORTAL_URL=https://oauth.manus.im
OWNER_OPEN_ID=your-owner-openid
OWNER_NAME=Your Name

# Manus Built-in APIs (optional)
BUILT_IN_FORGE_API_URL=https://api.manus.im
BUILT_IN_FORGE_API_KEY=your-forge-api-key
VITE_FRONTEND_FORGE_API_KEY=your-frontend-forge-key
VITE_FRONTEND_FORGE_API_URL=https://api.manus.im

# Analytics (optional)
VITE_ANALYTICS_ENDPOINT=https://analytics.manus.im
VITE_ANALYTICS_WEBSITE_ID=your-website-id

# App Branding
VITE_APP_TITLE=Lead Enrichment Pipeline
VITE_APP_LOGO=https://your-logo-url.com/logo.png
```

**Required Variables:**
- `DATABASE_URL`: MySQL connection string
- `JWT_SECRET`: Random string for signing session tokens (generate with `openssl rand -base64 32`)
- `MAIL_TESTER_API_KEY`: Your Mail Tester Ninja API key

**Optional Variables:**
- Manus OAuth variables: Only needed if you want OAuth login
- Built-in APIs: Only needed for Manus platform features (notifications, storage)
- Analytics: Only needed if you want usage tracking

#### 4. Initialize Database

Run database migrations to create all tables:

```bash
pnpm db:push
```

This command uses Drizzle Kit to sync the schema defined in `drizzle/schema.ts` with your database.

#### 5. Start Development Server

```bash
pnpm dev
```

The application will start on `http://localhost:3000`.

### Project Structure

```
lead-enrichment-mvp/
├── client/                 # Frontend React application
│   ├── public/            # Static assets
│   ├── src/
│   │   ├── components/    # Reusable UI components
│   │   ├── pages/         # Page-level components
│   │   ├── lib/           # Utility functions and tRPC client
│   │   ├── App.tsx        # Main app component with routing
│   │   └── main.tsx       # Entry point
│   └── index.html         # HTML template
├── server/                # Backend Node.js application
│   ├── _core/             # Core framework code (auth, context, SDK)
│   ├── db.ts              # Database query functions
│   ├── routers.ts         # tRPC API endpoints
│   ├── jobProcessor.ts    # Background job processing
│   ├── permutationEngine.ts # Email pattern generation
│   ├── verificationService.ts # Mail Tester API client
│   └── *.test.ts          # Test files
├── drizzle/               # Database schema and migrations
│   └── schema.ts          # Table definitions
├── shared/                # Shared types and constants
├── storage/               # S3 storage helpers
├── package.json           # Dependencies and scripts
├── tsconfig.json          # TypeScript configuration
└── README.md              # This file
```

### Development Commands

```bash
# Start development server (frontend + backend)
pnpm dev

# Run tests
pnpm test

# Run tests in watch mode
pnpm test:watch

# Push database schema changes
pnpm db:push

# Generate database migration
pnpm db:generate

# Build for production
pnpm build

# Start production server
pnpm start
```

### Testing

The project includes comprehensive test coverage using Vitest. Tests are located in `server/*.test.ts` files.

**Test Categories:**

- **Unit Tests**: Test individual functions (permutation engine, scoring algorithm)
- **Integration Tests**: Test API endpoints and database interactions
- **End-to-End Tests**: Test complete workflows (job creation, verification, export)

**Running Specific Tests:**

```bash
# Run all tests
pnpm test

# Run tests matching a pattern
pnpm test permutation

# Run tests in a specific file
pnpm test server/permutation.test.ts
```

**Writing New Tests:**

Follow the pattern in existing test files:

```typescript
import { describe, it, expect } from 'vitest';

describe('Feature Name', () => {
  it('should do something', () => {
    const result = myFunction();
    expect(result).toBe(expectedValue);
  });
});
```

---

## Environment Variables

Complete reference of all environment variables used by the application.

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | MySQL connection string | `mysql://user:pass@host:3306/db` |
| `JWT_SECRET` | Secret key for signing JWT tokens | `your-random-secret-key` |
| `MAIL_TESTER_API_KEY` | Mail Tester Ninja API key | `mtn_live_abc123...` |

### Optional Variables (Authentication)

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_APP_ID` | Manus OAuth application ID | `app_abc123` |
| `OAUTH_SERVER_URL` | Manus OAuth server URL | `https://api.manus.im` |
| `VITE_OAUTH_PORTAL_URL` | Manus OAuth login portal URL | `https://oauth.manus.im` |
| `OWNER_OPEN_ID` | Owner's Manus OAuth ID | `user_xyz789` |
| `OWNER_NAME` | Owner's display name | `John Doe` |

### Optional Variables (Built-in APIs)

| Variable | Description | Example |
|----------|-------------|---------|
| `BUILT_IN_FORGE_API_URL` | Manus Forge API base URL | `https://api.manus.im` |
| `BUILT_IN_FORGE_API_KEY` | Server-side Forge API key | `forge_abc123...` |
| `VITE_FRONTEND_FORGE_API_KEY` | Client-side Forge API key | `forge_xyz789...` |
| `VITE_FRONTEND_FORGE_API_URL` | Frontend Forge API URL | `https://api.manus.im` |

### Optional Variables (Analytics)

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_ANALYTICS_ENDPOINT` | Analytics API endpoint | `https://analytics.manus.im` |
| `VITE_ANALYTICS_WEBSITE_ID` | Website tracking ID | `site_abc123` |

### Optional Variables (Branding)

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_APP_TITLE` | Application title (shown in header) | `Lead Enrichment Pipeline` |
| `VITE_APP_LOGO` | Logo URL (shown in header) | `https://example.com/logo.png` |

### Variable Naming Conventions

- Variables prefixed with `VITE_` are exposed to the frontend and can be accessed via `import.meta.env.VITE_*`
- Variables without `VITE_` prefix are server-side only and accessed via `process.env.*`
- Never commit `.env` files to version control (they are gitignored)

---

## Troubleshooting

Common issues and their solutions.

### Issue: "Session payload missing required fields"

**Symptom:** Login page refreshes but user is not logged in. Console shows authentication errors.

**Cause:** The session token is missing required fields (openId, appId, name).

**Solution:** This was fixed in the latest version. If you're still seeing this error, ensure you're using the `sdk.createSessionToken` method instead of manually creating JWT tokens with `jwt.sign`.

### Issue: Job stuck at X% progress

**Symptom:** Job progress bar stops updating and remains at a specific percentage for several minutes.

**Cause:** The Mail Tester API is timing out for some emails, or rate limiting is causing delays.

**Solution:** 
1. Check the server console for timeout errors
2. Verify your API key is valid and has remaining quota
3. The job will eventually complete—timeouts are handled gracefully and marked as "unknown"
4. If the job is truly stuck, click "Cancel Job" and try again with a smaller batch

### Issue: "Invalid API key" error

**Symptom:** All verifications fail with "Invalid API key" or "Unauthorized" errors.

**Cause:** The `MAIL_TESTER_API_KEY` environment variable is incorrect or expired.

**Solution:**
1. Log in to your Mail Tester Ninja account
2. Navigate to API Keys section
3. Copy your active API key
4. Update the `MAIL_TESTER_API_KEY` in your `.env` file
5. Restart the development server

### Issue: Database connection errors

**Symptom:** Application crashes on startup with "Cannot connect to database" or similar errors.

**Cause:** The `DATABASE_URL` is incorrect or the database server is unreachable.

**Solution:**
1. Verify your database credentials are correct
2. Check that the database server is running
3. For TiDB Serverless, ensure your IP is whitelisted (or use the public endpoint)
4. Test the connection manually using a MySQL client
5. Ensure the database exists (create it if needed)

### Issue: CSV export is empty or missing columns

**Symptom:** Exported CSV has no data or is missing original columns.

**Cause:** The `originalData` field was not populated during lead creation.

**Solution:** This should not happen in the current version. If you encounter this, check that the `originalData` field in the leads table contains the full row data as JSON.

### Issue: Hit rate is 0% for all jobs

**Symptom:** All jobs complete but show 0% hit rate with all leads marked as invalid.

**Cause:** Either the API key is invalid, the domains are unreachable, or there's a bug in the verification logic.

**Solution:**
1. Test a single email manually using the Mail Tester Ninja API
2. Check server logs for verification errors
3. Verify that the domains in your CSV are valid and have MX records
4. Try with a known-good email (e.g., john.doe@gmail.com) to rule out API issues

### Issue: Admin dashboard not visible

**Symptom:** Logged in as "Admin 101" but the "Admin Dashboard" button doesn't appear.

**Cause:** The user was not assigned admin role, or the frontend is caching old user data.

**Solution:**
1. Log out and log back in as "Admin 101"
2. Check the database: `SELECT * FROM users WHERE name = 'Admin 101'` should show `role = 'admin'`
3. If role is not admin, update it manually: `UPDATE users SET role = 'admin' WHERE name = 'Admin 101'`
4. Clear browser cache and cookies

### Issue: Tests failing after making changes

**Symptom:** `pnpm test` shows failing tests after modifying code.

**Cause:** Tests may be outdated or your changes broke existing functionality.

**Solution:**
1. Read the test failure messages carefully to understand what broke
2. Update tests if you intentionally changed behavior
3. Fix your code if tests are revealing a bug
4. Run tests in watch mode (`pnpm test:watch`) to get immediate feedback

---

## Deployment

### Deploying to Production

The application can be deployed to any Node.js hosting platform. Recommended options:

**Option 1: Manus Platform** (Easiest)
1. Click "Publish" in the Manus UI
2. Configure custom domain (optional)
3. Application is live instantly

**Option 2: Vercel/Netlify**
1. Connect your GitHub repository
2. Set environment variables in the platform dashboard
3. Deploy with one click

**Option 3: VPS/Cloud Server**
1. SSH into your server
2. Clone the repository
3. Install dependencies: `pnpm install`
4. Build the application: `pnpm build`
5. Start with PM2: `pm2 start server/_core/index.ts --name lead-enrichment`
6. Configure nginx as reverse proxy

### Environment Variables in Production

Ensure all required environment variables are set in your production environment. Never commit `.env` files to version control.

### Database Migrations

Before deploying, run database migrations:

```bash
pnpm db:push
```

This ensures your production database schema matches the application code.

### Monitoring

Monitor the following metrics in production:

- API usage (via admin dashboard)
- Job completion rates
- Error rates (check server logs)
- Database performance
- Response times

---

## License

This project is proprietary and confidential. All rights reserved.

---

## Support

For questions or issues, please contact the development team or open an issue on GitHub.

---

**Built with ❤️ by Manus AI**
