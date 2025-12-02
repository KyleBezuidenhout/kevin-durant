import { describe, it, expect, beforeAll } from 'vitest';
import * as db from './db';

describe('Name-Based Authentication', () => {
  it('should create user by name', async () => {
    const user = await db.getUserByName('Test User Auth');
    
    if (!user) {
      const userId = await db.createUser({
        openId: `name_test_user_${Date.now()}`,
        name: 'Test User Auth',
        email: null,
        loginMethod: 'name',
      });
      
      expect(userId).toBeGreaterThan(0);
      
      const createdUser = await db.getUserById(userId);
      expect(createdUser).toBeDefined();
      expect(createdUser?.name).toBe('Test User Auth');
      expect(createdUser?.loginMethod).toBe('name');
    } else {
      expect(user.name).toBe('Test User Auth');
      expect(user.loginMethod).toBe('name');
    }
  });

  it('should find existing user by name', async () => {
    const user = await db.getUserByName('Test User Auth');
    expect(user).toBeDefined();
    expect(user?.name).toBe('Test User Auth');
  });

  it('should update last signed in timestamp', async () => {
    const user = await db.getUserByName('Test User Auth');
    if (!user) throw new Error('User not found');
    
    const beforeUpdate = user.lastSignedIn;
    await new Promise(resolve => setTimeout(resolve, 100)); // Wait 100ms
    
    await db.updateUserLastSignedIn(user.id);
    
    const updatedUser = await db.getUserById(user.id);
    expect(updatedUser?.lastSignedIn.getTime()).toBeGreaterThan(beforeUpdate.getTime());
  });
});

describe('Job Soft Deletion', () => {
  let testUserId: number;
  let testJobId: number;

  beforeAll(async () => {
    // Create test user
    const existingUser = await db.getUserByName('Test User Deletion');
    if (existingUser) {
      testUserId = existingUser.id;
    } else {
      testUserId = await db.createUser({
        openId: `name_test_deletion_${Date.now()}`,
        name: 'Test User Deletion',
        email: null,
        loginMethod: 'name',
      });
    }

    // Create test job
    testJobId = await db.createJob(testUserId, 10, 'test-deletion.csv', 'quick');
  });

  it('should soft delete a job', async () => {
    await db.deleteJob(testJobId);
    
    const job = await db.getJobById(testJobId);
    expect(job).toBeDefined();
    expect(job?.deletedAt).toBeDefined();
    expect(job?.deletedAt).toBeInstanceOf(Date);
  });

  it('should filter out deleted jobs from user job list', async () => {
    const jobs = await db.getUserJobs(testUserId);
    const deletedJob = jobs.find(j => j.id === testJobId);
    expect(deletedJob).toBeUndefined();
  });

  it('should still allow getJobById to retrieve deleted jobs', async () => {
    const job = await db.getJobById(testJobId);
    expect(job).toBeDefined();
    expect(job?.id).toBe(testJobId);
  });
});

// Re-run feature removed - all jobs now use 26 permutations
