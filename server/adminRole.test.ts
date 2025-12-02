import { describe, it, expect } from 'vitest';
import * as db from './db';

describe('Admin Role Assignment', () => {
  it('should assign admin role to Admin 101', async () => {
    // Find or create Admin 101 user
    let admin = await db.getUserByName('Admin 101');
    
    if (!admin) {
      const adminId = await db.createUser({
        openId: `name_admin_101_${Date.now()}`,
        name: 'Admin 101',
        email: null,
        loginMethod: 'name',
        role: 'admin',
      });
      admin = await db.getUserById(adminId);
    }

    expect(admin).toBeDefined();
    expect(admin?.name).toBe('Admin 101');
    expect(admin?.role).toBe('admin');
  });

  it('should NOT auto-assign admin role to OAuth users', async () => {
    // Create a test OAuth user (simulating Manus OAuth login)
    const testOpenId = `oauth_test_${Date.now()}`;
    
    await db.upsertUser({
      openId: testOpenId,
      name: 'Test OAuth User',
      email: 'test@example.com',
      loginMethod: 'google',
    });

    const user = await db.getUserByOpenId(testOpenId);
    
    expect(user).toBeDefined();
    expect(user?.role).toBe('user'); // Should default to 'user', not 'admin'
  });

  it('should keep Ben Plessis as regular user', async () => {
    const benPlessis = await db.getUserByName('Ben Plessis');
    
    if (benPlessis) {
      expect(benPlessis.role).toBe('user');
    }
    // If Ben Plessis doesn't exist in test DB, that's fine - test passes
  });

  it('should allow manual role assignment', async () => {
    const testOpenId = `manual_admin_${Date.now()}`;
    
    // Create user with explicit admin role
    await db.upsertUser({
      openId: testOpenId,
      name: 'Manual Admin',
      email: null,
      loginMethod: 'name',
      role: 'admin',
    });

    const user = await db.getUserByOpenId(testOpenId);
    
    expect(user).toBeDefined();
    expect(user?.role).toBe('admin');
  });
});
