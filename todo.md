# Lead Enrichment MVP - TODO

## Core Features

### Phase 1: Database Schema & Backend Foundation
- [x] Create jobs table to track enrichment jobs (status, progress, timestamps)
- [x] Create leads table to store input lead data (firstName, lastName, website, companySize)
- [x] Create permutations table to store generated email permutations with scores
- [x] Create results table to store final verified emails per lead
- [x] Add database helper functions for job management
- [x] Add database helper functions for lead and permutation management

### Phase 2: Email Permutation Logic
- [x] Implement 26 email pattern generation logic
- [x] Implement company-size-based dynamic scoring (1-50, 51-500, 501+)
- [x] Create pattern prevalence map with all 26 patterns
- [x] Add name preprocessing (lowercase, trim)
- [x] Add domain preprocessing (extract clean domain from URL)

### Phase 3: Mail Tester Ninja API Integration
- [x] Create API client with dual-key rotation support
- [x] Implement rate limiting (35 emails/30s per Starter key)
- [x] Implement smart verification logic (stop at first valid)
- [x] Handle catch-all detection and scoring
- [x] Add error handling and retry logic
- [x] Create background job processor for verification queue

### Phase 4: Frontend UI
- [x] Design and implement landing page with upload interface
- [x] Create CSV file upload component
- [x] Create job status dashboard with real-time progress
- [x] Implement results display with categorization (valid/catch-all/invalid)
- [x] Add CSV export buttons (Export All, Export Valid, Export Catch-All, Export Invalid)
- [x] Add dark theme UI matching the screenshot style

### Phase 5: Integration & Testing
- [ ] Test end-to-end workflow with sample data
- [ ] Verify dual API key rotation works correctly
- [ ] Test smart verification stops at first valid
- [ ] Test catch-all fallback with highest score selection
- [ ] Verify CSV exports contain correct data
- [ ] Test with 100+ leads to ensure performance

### Phase 6: Final Polish & Deployment
- [ ] Add loading states and error messages
- [ ] Implement job cancellation feature
- [ ] Add API key configuration UI
- [ ] Write user documentation
- [ ] Create checkpoint for deployment


### Phase 7: Column Mapping UI
- [x] Parse CSV and extract headers
- [x] Create column mapping interface with dropdowns
- [x] Show CSV preview (first 5 rows)
- [x] Validate column selections before job creation

### Phase 8: Job History Filtering
- [x] Add date range picker component
- [x] Implement search by job ID or date
- [x] Add status filter (all, completed, processing, failed)
- [x] Update jobs list query with filters

### Phase 9: API Usage Dashboard
- [x] Create dashboard page with usage statistics
- [x] Track daily API call consumption
- [x] Calculate cost estimates per job
- [x] Show usage trends with charts
- [x] Add cost per verification setting

### Phase 10: Batch Job Scheduling
- [x] Add scheduled jobs table to database
- [x] Create scheduling UI with date/time picker
- [x] Implement background scheduler service
- [x] Add scheduled jobs list view
- [x] Allow cancellation of scheduled jobs


### Phase 11: White-Label Configuration
- [x] Add MAIL_TESTER_API_KEY_1 and MAIL_TESTER_API_KEY_2 to environment variables
- [x] Update backend routers to use environment variables instead of user input
- [x] Remove API key input fields from Home page
- [x] Remove API key input fields from Scheduling page
- [x] Update VerificationService to automatically use both keys in round-robin
- [x] Test end-to-end workflow without API key inputs


### Phase 12: UI Refinements
- [x] Remove "API Usage" button from header (keep /dashboard route accessible)
- [x] Move "Schedule Enrichment" button below "Next: Map Columns"
- [x] Style "Schedule Enrichment" button to match "Next: Map Columns" (green, full width)


### Phase 13: CSV Validation Feedback
- [x] Add file validation feedback after CSV upload
- [x] Display row count (total leads detected)
- [x] Display detected column count
- [x] Show success checkmark icon
- [x] Style feedback message with green accent


### Phase 14: Error State Feedback & Drag-and-Drop Upload
- [x] Add error state for empty CSV files
- [x] Add error state for missing headers
- [x] Add error state for invalid CSV format
- [x] Display red warning messages with specific fix guidance
- [x] Implement drag-and-drop upload zone below Choose File button
- [x] Add drag-over visual feedback (border highlight)
- [x] Handle file drop events
- [x] Maintain existing Choose File functionality


### Phase 15: Critical Fixes & Verification
- [x] 1. Preserve all original CSV columns in export (add only Email + Verification Status)
- [x] 2. Verify verification stop logic works correctly ✅ CONFIRMED (stops at first valid)
- [x] 3. Confirm unique lead tracking with 26 permutations ✅ CONFIRMED (1 result per lead)
- [x] 4. Change job name in UI to match uploaded CSV filename
- [x] 5. Verify all results are saved to database with CSVs ✅ CONFIRMED (jobs, leads, results, api_usage tables)
- [x] 6. Document how to access API usage data after publish ✅ Access at https://your-domain.com/dashboard
- [x] 7. Analyze and fix scalability/cost/speed issues ✅ FIXED (API call tracking bug - was counting 26 instead of actual calls)


### Phase 16: Real-Time Progress Notifications
- [x] Add notification preferences table to database schema
- [x] Add notification preferences to user settings
- [x] Implement browser push notification permission handling
- [x] Send browser push notification when job completes
- [x] Send email notification to owner when job completes
- [x] Add notification settings UI in user profile/settings
- [x] Add toast notification when user is on the page during job completion
- [x] Test notifications for completed, failed, and cancelled jobs
- [ ] Add notification icon/badge in header showing unread notifications


### Phase 17: MX Record Column in CSV Export
- [x] Add mxRecord field to results table schema
- [x] Update verification service to extract MX record from API response
- [x] Store MX record in results table when creating results
- [x] Add "MX Record" column to CSV export headers
- [x] Include MX record values in CSV export rows
- [x] Test MX record capture with sample verification
- [x] Verify MX column appears in exported CSV files


### Phase 18: Fix Verification Logic to Match Google Sheets Workflow
- [x] Update permutation engine to use exact 10 core patterns from Google Sheets
- [x] Match exact pattern names (firstname.l not firstname.linitial, f.lastname not finitial.lastname)
- [x] Match exact prevalence scores from Google Sheets PATTERN_PREVALENCE_MAP
- [x] Implement hybrid strategy: try 10 core patterns first, then 16 additional if no valid found
- [x] Strengthen rate limit protection to NEVER breach 70 emails/30s (critical)
- [x] Add rate limit buffer and exponential backoff on 429 errors
- [x] Move deduplication logic AFTER all verifications complete
- [x] Verify ALL permutations first, THEN pick highest-scoring valid per lead
- [x] Update job processor to verify all permutations before creating results
- [ ] Test with original CSV file to validate 37 valid emails output
- [x] Write comprehensive tests for new verification flow
- [ ] Iterate and debug until exact match with Google Sheets results


### Phase 19: Remove Dual-Key Rotation System
- [x] Simplify VerificationService to use single API key
- [x] Remove round-robin key rotation logic
- [x] Remove ApiKey interface and array
- [x] Update constructor to accept single key string
- [x] Remove getAvailableKey and waitForAvailableKey methods
- [x] Simplify rate limiting for single key
- [x] Update job processor to pass single MAIL_TESTER_API_KEY
- [x] Remove references to MAIL_TESTER_API_KEY_1 and MAIL_TESTER_API_KEY_2
- [x] Update tests to use single key
- [x] Prepare for Ultimate plan rate limits (to be configured after receiving new key)


### Phase 20: Configure Ultimate Plan API Key
- [x] Search entire codebase for any remaining old API key references
- [x] Verify no MAIL_TESTER_API_KEY_1 or MAIL_TESTER_API_KEY_2 references exist
- [x] Update rate limits to 170 emails per 30 seconds (with 5-request safety buffer: 165)
- [x] Update VerificationService constructor default to 165
- [x] Configure MAIL_TESTER_API_KEY secret with Ultimate plan key
- [x] Test API key validation
- [ ] Run original CSV test to validate 37 valid emails
- [ ] Debug and iterate until exact match with Google Sheets results


### Phase 21: Refactor to Match Google Sheets Workflow Exactly
- [x] Update permutations table to store ALL verified emails (not just pending)
- [x] Refactor job processor to verify ALL permutations for ALL leads first
- [x] Store all verified permutations in permutations table with verification results
- [x] Run deduplication as separate final step after all verifications complete
- [x] Update results table to only contain deduplicated best email per lead
- [x] Ensure CSV export only shows deduplicated results
- [x] Test with original 68-lead CSV to achieve 37 valid emails ✅ SUCCESS!


### Phase 22: Optimize Verification Speed with Batching
- [x] Implement batched verification (165 emails per batch)
- [x] Store DB results during rate limit wait periods
- [x] Reduce total verification time from 5-10 minutes to 2-3 minutes


### Phase 23: Generate All 26 Permutations Per Lead
- [x] Update permutation engine to generate all 26 patterns (10 core + 16 additional)
- [x] Remove hybrid approach (no longer try 10 first, then 16 if needed)
- [x] Update job processor to verify all 26 permutations per lead
- [ ] Expected: Increase hit rate from 50% to higher


### Phase 24: Add Verification Mode Selection (Quick vs Deep)
- [x] Add verificationMode field to jobs table schema ('quick' | 'deep')
- [x] Update job creation UI with mode selection radio buttons
- [x] Add mode descriptions: Quick (10 patterns, faster, ~50% hit rate) vs Deep (26 patterns, thorough, higher hit rate)
- [x] Update job processor to use generateCorePermutations for 'quick' mode
- [x] Update job processor to use generateAllPermutations for 'deep' mode
- [x] Write unit tests for verification mode functionality (10 tests passing)
- [ ] Test Quick Mode with sample CSV (10 patterns)
- [ ] Test Deep Mode with sample CSV (26 patterns)
- [ ] Verify Quick Mode is faster and cheaper
- [ ] Verify Deep Mode has higher hit rate


### Phase 25: Add Time Estimates
- [x] Calculate estimated API calls based on lead count and mode (10 or 26 patterns)
- [x] Calculate estimated processing time based on rate limits and batching
- [x] Display time estimate in ColumnMapping component before job creation
- [x] Show estimate in minutes/seconds format
- [x] Update estimate when mode selection changes
- [x] Update estimate when lead count changes

### Phase 26: Add Smart Mode Switching for Failed Leads
- [x] Add "Re-run in Deep Mode" button for Quick mode jobs
- [x] Extract failed/invalid leads from completed Quick mode jobs
- [x] Create new Deep mode job with only the failed leads
- [x] Link original and re-run jobs with parentJobId tracking
- [x] When re-running, only verify the 16 additional patterns (not the 10 already checked)
- [x] Update jobProcessor to detect re-runs and use generateAdditionalPermutations
- [x] Show re-run button only for Quick mode jobs with invalid leads
- [x] Prevent re-running Deep mode jobs (button only shows for Quick mode)

### Phase 27: UI Job Deletion Feature
- [x] Add deletedAt timestamp field to jobs table schema
- [x] Add "Delete" button to job cards in UI
- [x] Implement soft delete (set deletedAt, don't remove from database)
- [x] Filter out deleted jobs from job list queries
- [x] Keep all database records (jobs, leads, permutations, results) intact
- [x] Add confirmation dialog before deletion
- [x] Test deletion doesn't affect database integrity - 3 tests passing

### Phase 28: Simple Name-Based Profile System
- [x] Create simple name entry page (no password required)
- [x] Add auth endpoint to find or create user by name
- [x] Store user name in session cookie (30 day expiry)
- [x] Update Home page to show name entry for unauthenticated users
- [x] Ensure job isolation - users only see jobs created under their name (via userId)
- [x] Test multi-user isolation (Name A can't see Name B's jobs) - 9 tests passing
- [x] Keep Manus OAuth as alternative login method
- [x] Add logout button to header
- [x] Test name-based login flow - all tests passing


### Phase 29: Unique Lead Hit Rate Display
- [x] Calculate unique lead hit rate % (valid emails / total leads)
- [x] Display hit rate percentage on job cards
- [x] Show hit rate in job details/stats section
- [x] Add visual indicator (color coding) for high/medium/low hit rates (green ≥50%, yellow ≥25%, red <25%)

### Phase 30: Admin Dashboard
- [x] Auto-assign admin role when user logs in as "Admin 101"
- [x] Create admin-only route /admin
- [x] Add backend endpoint to fetch all jobs from all users
- [x] Display all users' jobs in admin dashboard
- [x] Add user filter to view specific user's jobs
- [x] Show user statistics (total jobs, average hit rate per user)
- [x] Allow admin to view any user's results
- [x] Add navigation link to admin dashboard (visible only to admins)
- [x] Show API usage stats (calls used today, remaining, reset time)
- [x] Display daily API limit and usage percentage with color coding
- [x] Test admin access and permissions - 6 tests passing


### Phase 31: Fix Admin Role Assignment
- [x] Remove auto-admin from Manus OAuth users
- [x] Ensure only "Admin 101" gets admin role
- [x] Update Ben Plessis to regular user role in database
- [x] Test admin access (Admin 101 should see admin dashboard, Ben Plessis should not) - 4 tests passing


### Phase 32: Fix Re-run Button Visibility
- [x] Update JobsList to show re-run button for ALL completed jobs with invalid leads
- [x] Remove backend restriction (allow re-run for all modes)
- [x] Keep smart re-run logic (quick→deep uses 16 additional patterns, deep→deep uses all 26)
- [x] Make button text dynamic based on current mode
- [x] Test re-run button appears and works correctly


### Phase 33: Implement Parallel Email Verification
- [x] Identified issue: Sequential verification is too slow (10-30s per email)
- [x] Increased timeout from 10s to 30s for better reliability
- [ ] Implement concurrent batch processing (verify 5-10 emails at once)
- [ ] Add concurrency control to respect API rate limits
- [ ] Update job processor to use parallel verification
- [ ] Test parallel processing speeds up verification significantly


### Phase 34: Simplify to Single 26-Permutation Mode
- [x] Remove Quick/Deep mode selection from ColumnMapping UI
- [x] Remove verificationMode field from jobs table schema
- [x] Remove re-run endpoint from backend
- [x] Remove re-run button from JobsList UI
- [x] Update job processor to always use all 26 permutations
- [x] Keep verify-then-deduplicate workflow
- [x] Implement parallel processing (10 concurrent verifications for 10x speed)
- [x] Increased API timeout from 10s to 30s for reliability
- [x] Add cancel job endpoint and UI button
- [x] Test simplified system works correctly - 78 tests passing


### Phase 35: Fix Name-Based Login Issue
- [x] Investigate why login page just refreshes instead of logging in
- [x] Check browser console and server logs for errors
- [x] Fix session payload to include required fields (openId, appId, name)
- [x] Update loginByName to use sdk.createSessionToken instead of jwt.sign
- [x] Test Admin 101 login (should have admin access) - Working ✓
- [x] Test regular user login (should not have admin access) - Working ✓


### Phase 36: Create Comprehensive README & Push to GitHub
- [ ] Create detailed README.md covering:
  - Project overview and purpose
  - Complete architecture and data flow
  - All 26 email permutation patterns with prevalence scores
  - Database schema (all tables and relationships)
  - API integration details (Mail Tester Ninja)
  - Rate limiting and parallel processing logic
  - Authentication system (name-based + Manus OAuth)
  - Admin dashboard features
  - Step-by-step user guide with screenshots
  - Developer setup instructions
  - Environment variables reference
  - Troubleshooting guide
- [ ] Initialize git repository
- [ ] Create .gitignore file
- [ ] Push to GitHub repository
- [ ] Verify repository is accessible
