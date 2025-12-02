import { describe, it, expect, beforeAll } from 'vitest';
import * as db from './db';

describe('Admin Features', () => {
  let adminUserId: number;
  let regularUserId: number;
  let testJobId: number;

  beforeAll(async () => {
    // Create admin user (Admin 101)
    const existingAdmin = await db.getUserByName('Admin 101');
    if (existingAdmin) {
      adminUserId = existingAdmin.id;
    } else {
      adminUserId = await db.createUser({
        openId: `name_admin_101_${Date.now()}`,
        name: 'Admin 101',
        email: null,
        loginMethod: 'name',
        role: 'admin',
      });
    }

    // Create regular user
    const existingRegular = await db.getUserByName('Test Regular User');
    if (existingRegular) {
      regularUserId = existingRegular.id;
    } else {
      regularUserId = await db.createUser({
        openId: `name_regular_${Date.now()}`,
        name: 'Test Regular User',
        email: null,
        loginMethod: 'name',
        role: 'user',
      });
    }

    // Create test job for regular user
    testJobId = await db.createJob(regularUserId, 50, 'admin-test.csv', 'quick');
  });

  it('should create Admin 101 user with admin role', async () => {
    const admin = await db.getUserById(adminUserId);
    expect(admin).toBeDefined();
    expect(admin?.name).toBe('Admin 101');
    expect(admin?.role).toBe('admin');
  });

  it('should create regular user with user role', async () => {
    const user = await db.getUserById(regularUserId);
    expect(user).toBeDefined();
    expect(user?.role).toBe('user');
  });

  it('should fetch all jobs from all users', async () => {
    const allJobs = await db.getAllJobs();
    expect(allJobs).toBeDefined();
    expect(Array.isArray(allJobs)).toBe(true);
    expect(allJobs.length).toBeGreaterThan(0);
    
    // Should include jobs from different users
    const userIds = new Set(allJobs.map(job => job.userId));
    expect(userIds.size).toBeGreaterThan(0);
  });

  it('should get API usage stats', async () => {
    const stats = await db.getApiUsageStats();
    expect(stats).toBeDefined();
    expect(stats.callsUsed).toBeGreaterThanOrEqual(0);
    expect(stats.dailyLimit).toBe(500000);
    expect(stats.remaining).toBeLessThanOrEqual(500000);
    expect(stats.resetTime).toBeInstanceOf(Date);
  });

  it('should calculate remaining API calls correctly', async () => {
    const stats = await db.getApiUsageStats();
    expect(stats.remaining).toBe(stats.dailyLimit - stats.callsUsed);
  });

  it('should set reset time to tomorrow midnight', async () => {
    const stats = await db.getApiUsageStats();
    const now = new Date();
    const resetTime = stats.resetTime;
    
    // Reset time should be in the future
    expect(resetTime.getTime()).toBeGreaterThan(now.getTime());
    
    // Reset time should be within 24 hours
    const hoursDiff = (resetTime.getTime() - now.getTime()) / (1000 * 60 * 60);
    expect(hoursDiff).toBeLessThanOrEqual(24);
    expect(hoursDiff).toBeGreaterThan(0);
  });
});
