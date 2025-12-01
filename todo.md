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
