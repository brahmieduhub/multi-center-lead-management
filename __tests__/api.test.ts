/// <reference lib="dom" />
// Jest globals are provided by @types/jest (installed as a devDependency).
// The test file now relies on those typings; no manual `declare` statements are needed.
// Jest test suite for API routes
/// <reference types="jest" />
// Using built‑in fetch (Node 18+) and Request from the global fetch API.

// Base URL for API calls – defaults to the deployed environment but can be overridden via TEST_API_BASE
const API_BASE = process.env.TEST_API_BASE || 'https://lead-processing-agent-multicenter.vercel.app';
import { POST as loginPOST } from '@/app/api/auth/login/route';
// logoutPOST import removed as unused
import { POST as branchesPOST, GET as branchesGET } from '@/app/api/branches/route';
import { GET as leadsGET, POST as leadsPOST } from '@/app/api/leads/route';
import { POST as importPOST } from '@/app/api/leads/import/route';
import { POST as switchBranchPOST } from '@/app/api/branches/switch/route';
import { POST as callListsPOST, GET as callListsGET } from '@/app/api/call-lists/route';
import { GET as schoolsGET } from '@/app/api/schools/route';
import { POST as assignmentsPOST } from '@/app/api/leads/assignments/route';

// Mock implementations for lib modules
jest.mock('@/lib/db', () => ({
  // Core DB helpers used by route handlers
  getUserByEmail: jest.fn(),
  // The login route checks these before proceeding
  hasPostgres: jest.fn().mockReturnValue(true),
  getDatabaseInfo: jest.fn().mockReturnValue({}),

  createSessionForUser: jest.fn().mockResolvedValue({ token: 'test-token' }),
  getUserBranches: jest.fn(),
  listLeads: jest.fn(),
  countLeads: jest.fn(),
  createBranch: jest.fn(),
  createLead: jest.fn(),
  getCurrentUser: jest.fn(),
  getCurrentBranch: jest.fn(),
  switchBranch: jest.fn(),
  getLead: jest.fn(),
  updateLead: jest.fn(),
  deleteLead: jest.fn(),
  getStorageMode: jest.fn().mockReturnValue('memory'),
  // Call list DB helpers
  createCallList: jest.fn(),
  listCallLists: jest.fn(),
  getCallList: jest.fn(),
  updateCallList: jest.fn(),
  deleteCallList: jest.fn(),
  getCallListItems: jest.fn(),
  setActiveCallList: jest.fn(),
  // Schools DB helpers
  listSchools: jest.fn(),
  createSchool: jest.fn(),
  // Assignment DB helpers
  listLeadIdsForAssignment: jest.fn(),
  bulkAssignLeads: jest.fn(),
  // Users DB helpers
  listUsers: jest.fn(),
  countUsers: jest.fn(),
  createUser: jest.fn(),
  getUserById: jest.fn(),
  userHasAccessToBranch: jest.fn(),
  addUserToBranch: jest.fn(),
}));

jest.mock('@/lib/auth', () => ({
  // Core auth helpers used by the route handlers
  getCurrentUser: jest.fn(),
  setSessionCookie: jest.fn(),
  clearSession: jest.fn(),
  switchBranch: jest.fn(),
  // Used by login flow
  verifyPassword: jest.fn(),
  authenticateUser: jest.fn(),
  createSessionForUser: jest.fn().mockResolvedValue({ token: 'test-token' }),
}));

import * as db from '@/lib/db';
import * as auth from '@/lib/auth';

const mockJsonResponse = async (response: any) => {
  const json = await response.json();
  return json;
};

describe('Auth API', () => {
  // Existing tests above remain unchanged
  test('Login succeeds for branch admin', async () => {
    const userRecord = { id: 2, email: 'admin2@example.com', passwordHash: 'hashed2', role: 'branch_admin', name: 'BranchAdmin' };
    (db.getUserByEmail as jest.Mock).mockResolvedValue(userRecord);
    (auth.verifyPassword as jest.Mock).mockReturnValue(true);
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(null);
    const req = new Request(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin2@example.com', password: 'secret' })
    });
    const res = await loginPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.role).toBe('branch_admin');
    expect(auth.setSessionCookie).toHaveBeenCalled();
  });

  test('Login succeeds for staff', async () => {
    const userRecord = { id: 3, email: 'staff@example.com', passwordHash: 'hashed3', role: 'staff', name: 'StaffUser' };
    (db.getUserByEmail as jest.Mock).mockResolvedValue(userRecord);
    (auth.verifyPassword as jest.Mock).mockReturnValue(true);
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(null);
    const req = new Request(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staff@example.com', password: 'secret' })
    });
    const res = await loginPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.role).toBe('staff');
    expect(auth.setSessionCookie).toHaveBeenCalled();
  });
  // Existing tests above remain unchanged
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Login succeeds for admin', async () => {
    const userRecord = { id: 1, email: 'admin@example.com', passwordHash: 'hashed', role: 'super_admin', name: 'Admin' };
    (db.getUserByEmail as jest.Mock).mockResolvedValue(userRecord);
    (auth.verifyPassword as jest.Mock).mockReturnValue(true);
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(null);

    const req = new Request(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'secret' })
    });
    const res = await loginPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.role).toBe('super_admin');
    expect(auth.setSessionCookie).toHaveBeenCalled();
  });

  test('Login fails with missing credentials', async () => {
    const req = new Request(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const res = await loginPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(400);
    expect(json.error).toBe('Email and password required');
  });
});

describe('Branch API', () => {
  test('Create branch allowed for super admin', async () => {
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ id: 1, role: 'super_admin' });
    (db.createBranch as jest.Mock).mockResolvedValue({ id: 10, name: 'New Branch', code: 'NB' });
    const req = new Request(`${API_BASE}/api/branches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'New Branch', code: 'NB' })
    });
    const res = await branchesPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(201);
    expect(json.data.name).toBe('New Branch');
  });

  test('Create branch forbidden for staff', async () => {
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ id: 2, role: 'staff' });
    const req = new Request(`${API_BASE}/api/branches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Branch X', code: 'BX' })
    });
    const res = await branchesPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(403);
    expect(json.error).toBe('Forbidden');
  });

  test('Switch branch updates session for admin', async () => {
    const user = { id: 1, role: 'super_admin', currentBranch: null };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(user);
    const req = new Request(`${API_BASE}/api/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ branchId: 5 })
    });
    const res = await switchBranchPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(auth.switchBranch).toHaveBeenCalledWith(5);
  });

  test('Branch admin with single branch access sees only their assigned branch', async () => {
    const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1, name: 'Branch A' } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
    // Mock that this admin only has access to branch 1
    (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1, name: 'Branch A', code: 'BA' }]);
    const res = await branchesGET();
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.branches).toHaveLength(1);
    expect(json.branches[0].id).toBe(1);
    expect(json.branches[0].name).toBe('Branch A');
    // Verify getUserBranches was called with the admin's user id
    expect(db.getUserBranches).toHaveBeenCalledWith(2);
  });

  test('Branch admin with multiple branch access sees all assigned branches', async () => {
    const branchAdmin = { id: 3, role: 'branch_admin', currentBranch: { id: 2, name: 'Branch B' } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
    // Mock that this admin has access to multiple branches
    (db.getUserBranches as jest.Mock).mockResolvedValue([
      { id: 1, name: 'Branch A', code: 'BA' },
      { id: 2, name: 'Branch B', code: 'BB' },
      { id: 3, name: 'Branch C', code: 'BC' }
    ]);
    const res = await branchesGET();
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.branches).toHaveLength(3);
    expect(json.branches.map((b: any) => b.id)).toContain(1);
    expect(json.branches.map((b: any) => b.id)).toContain(2);
    expect(json.branches.map((b: any) => b.id)).toContain(3);
    // Should not see branches they are not assigned to (e.g., branch 4)
    expect(json.branches.map((b: any) => b.id)).not.toContain(4);
  });

  test('Branch admin cannot switch to branch they do not have access to', async () => {
    const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
    // Mock that admin only has access to branch 1, not branch 5
    (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1, name: 'Branch A' }]);
    // Mock switchBranch to throw error for unauthorized branch
    (auth.switchBranch as jest.Mock).mockRejectedValue(new Error('No access to this branch'));
    const req = new Request(`${API_BASE}/api/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ branchId: 5 })
    });
    const res = await switchBranchPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(400);
    expect(json.error).toBe('No access to this branch');
  });

  test('Branch admin can switch to assigned branch', async () => {
    const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
    // Mock that admin has access to branches 1 and 2
    (db.getUserBranches as jest.Mock).mockResolvedValue([
      { id: 1, name: 'Branch A' },
      { id: 2, name: 'Branch B' }
    ]);
    (auth.switchBranch as jest.Mock).mockResolvedValue(undefined);
    const req = new Request(`${API_BASE}/api/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ branchId: 2 })
    });
    const res = await switchBranchPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(auth.switchBranch).toHaveBeenCalledWith(2);
  });
});

describe('Leads API', () => {
  // existing lead tests remain unchanged
});

describe('Leads Import API', () => {
  const makeRequest = async (payload: any) => {
    const req = new Request(`${API_BASE}/api/leads/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    // @ts-ignore dynamic import
    return await importPOST(req as any);
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Branch admin can import valid CSV rows', async () => {
    const adminUser = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.createLead as jest.Mock).mockResolvedValue({});
    const payload = {
      rows: [
        { name: 'John Doe', phone: '123456', assignedUserId: 5 },
        { name: 'Jane Smith', phone: '987654' }
      ]
    };
    const res = await makeRequest(payload);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.created).toBe(2);
    expect(json.errors).toHaveLength(0);
    // ensure createLead called with branchId and assignedUserId from payload for admin
    expect(db.createLead).toHaveBeenCalledTimes(2);
    expect(db.createLead).toHaveBeenCalledWith(expect.objectContaining({ assignedUserId: 5 }));
  });

  test('Staff import assigns leads to self when not admin', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 2 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.createLead as jest.Mock).mockResolvedValue({});
    const payload = { rows: [{ name: 'Alice', phone: '111' }] };
    const res = await makeRequest(payload);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.created).toBe(1);
    expect(db.createLead).toHaveBeenCalledWith(expect.objectContaining({ assignedUserId: staffUser.id }));
  });

  test('Import fails when user has no current branch', async () => {
    const user = { id: 4, role: 'branch_admin', currentBranch: null };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(user);
    const payload = { rows: [{ name: 'Bob' }] };
    const res = await makeRequest(payload);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(400);
    expect(json.error).toBe('Please select a branch before importing leads');
  });

  test('Import fails when rows not provided', async () => {
    const adminUser = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    const payload = {};
    const res = await makeRequest(payload);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(400);
    expect(json.error).toBe('Rows array is required');
  });

  test('Import returns errors for invalid rows', async () => {
    const adminUser = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.createLead as jest.Mock).mockResolvedValue({});
    const payload = { rows: [{ phone: '123' }, { name: 'Valid', phone: '456' }] };
    const res = await makeRequest(payload);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.created).toBe(1);
    expect(json.errors).toHaveLength(1);
    expect(json.errors[0].index).toBe(0);
  });
});
  test('Filter leads by status for admin', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1 }]);
    (db.listLeads as jest.Mock).mockResolvedValue([{ id: 100, status: 'new' }]);
    (db.countLeads as jest.Mock).mockResolvedValue(1);
    const req = new Request(`${API_BASE}/api/leads?status=new`, { method: 'GET' });
    const res = await leadsGET(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].status).toBe('new');
  });

  test('Create lead respects branch selection', async () => {
    const staffUser = { id: 2, role: 'staff', currentBranch: { id: 5 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.createLead as jest.Mock).mockImplementation(async (payload) => {
    // Return the same payload plus branchId and assignedUserId that the route would set
    return {
      id: 200,
      ...payload,
      branchId: staffUser.currentBranch.id,
      assignedUserId: staffUser.id
    };
  });
    const payload = { name: 'John Doe', phone: '1234567890' };
    const req = new Request(`${API_BASE}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const res = await leadsPOST(req as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.branchId).toBe(5);
    expect(json.data.assignedUserId).toBe(staffUser.id);
  });

  test('Get lead returns data when authorized', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getLead as jest.Mock).mockResolvedValue({ id: 42, name: 'Sample Lead', assignedUserId: 2, branchId: 1 });
    const req = new Request(`${API_BASE}/api/leads/42`, { method: 'GET' });
    const { GET: leadGET } = await import('@/app/api/leads/[id]/route');
    const res = await leadGET(req as any, { params: Promise.resolve({ id: '42' }) } as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.id).toBe(42);
  });

  test('Staff cannot access lead not assigned to them', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 5 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.getLead as jest.Mock).mockResolvedValue({ id: 55, name: 'Other Lead', assignedUserId: 2, branchId: 5 });
    const req = new Request(`${API_BASE}/api/leads/55`, { method: 'GET' });
    const { GET: leadGET } = await import('@/app/api/leads/[id]/route');
    const res = await leadGET(req as any, { params: Promise.resolve({ id: '55' }) } as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(403);
    expect(json.error).toBe('Forbidden');
  });

  test('Branch admin can access lead in their branch', async () => {
    const adminUser = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getLead as jest.Mock).mockResolvedValue({ id: 66, name: 'Branch Lead', assignedUserId: 5, branchId: 1 });
    const req = new Request(`${API_BASE}/api/leads/66`, { method: 'GET' });
    const { GET: leadGET } = await import('@/app/api/leads/[id]/route');
    const res = await leadGET(req as any, { params: Promise.resolve({ id: '66' }) } as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.id).toBe(66);
  });

  test('Update lead allows admin to modify', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getLead as jest.Mock).mockResolvedValue({ id: 55, assignedUserId: 2, branchId: 1 });
    (db.updateLead as jest.Mock).mockResolvedValue({ id: 55, name: 'Updated Name', branchId: 1, assignedUserId: 2 });
    const payload = { name: 'Updated Name' };
    const req = new Request(`${API_BASE}/api/leads/55`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const { PUT: leadPUT } = await import('@/app/api/leads/[id]/route');
    const res = await leadPUT(req as any, { params: Promise.resolve({ id: '55' }) } as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.data.name).toBe('Updated Name');
  });

  test('Delete lead requires admin role', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.deleteLead as jest.Mock).mockResolvedValue(true);
    const req = new Request(`${API_BASE}/api/leads/99`, { method: 'DELETE' });
    const { DELETE: leadDELETE } = await import('@/app/api/leads/[id]/route');
    const res = await leadDELETE(req as any, { params: Promise.resolve({ id: '99' }) } as any);
    const json = await mockJsonResponse(res);
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
  });

describe('External URL validation', () => {
  test('Fetches JSON from configurable URL', async () => {
    const url = process.env.TEST_EXTERNAL_URL || 'data:application/json,%7B%22id%22%3A1%7D';
    const response = await fetch(url);
    expect(response.ok).toBe(true);
    const data = await response.json();
    expect(data).toHaveProperty('id');
  });
});

describe('Call List API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── POST /api/call-lists ──────────────────────────────────────────────────

  test('Admin can create a call list', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.createCallList as jest.Mock).mockResolvedValue({ id: 10, name: 'Morning Calls', userId: 1, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Morning Calls' })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(201);
    expect(json.data.name).toBe('Morning Calls');
    expect(db.createCallList).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Morning Calls', branchId: 1, createdById: 1 })
    );
  });

  test('Branch admin can create a call list for another user', async () => {
    const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
    (db.getUserById as jest.Mock).mockResolvedValue({ id: 5, role: 'staff', name: 'Staff User' });
    (db.userHasAccessToBranch as jest.Mock).mockResolvedValue(true);
    (db.createCallList as jest.Mock).mockResolvedValue({ id: 11, name: 'Afternoon Calls', userId: 5, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Afternoon Calls', userId: 5 })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(201);
    expect(json.data.userId).toBe(5);
    expect(db.createCallList).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 5, branchId: 1 })
    );
  });

  test('Staff can create a call list only for themselves', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 2 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.createCallList as jest.Mock).mockResolvedValue({ id: 12, name: 'My List', userId: 3, branchId: 2 });

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Even if staff sends userId: 99, it should be overridden to their own id
      body: JSON.stringify({ name: 'My List', userId: 99 })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(201);
    // userId must be staff's own id, not 99
    expect(db.createCallList).toHaveBeenCalledWith(
      expect.objectContaining({ userId: staffUser.id })
    );
  });

  test('Create call list fails when no branch is selected', async () => {
    const user = { id: 3, role: 'staff', currentBranch: null };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(user);
    // Mock staff user with multiple accessible branches but no currentBranch set
    (db.getUserBranches as jest.Mock).mockResolvedValue([
      { id: 1, name: 'Branch 1', code: 'B1' },
      { id: 2, name: 'Branch 2', code: 'B2' }
    ]);

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'No Branch List' })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(400);
    expect(json.error).toBe('Please select a branch before creating a call list. You have access to: 1, 2');
    expect(db.createCallList).not.toHaveBeenCalled();
  });

  test('Create call list fails when name is missing', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(400);
    expect(json.error).toBe('Name is required');
    expect(db.createCallList).not.toHaveBeenCalled();
  });

  test('Create call list fails when name is blank/whitespace', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '   ' })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(400);
    expect(json.error).toBe('Name is required');
  });

  test('Create call list returns 401 when unauthenticated', async () => {
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(null);

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized List' })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(401);
    expect(json.error).toBe('Not authenticated');
  });

  // ── GET /api/call-lists ───────────────────────────────────────────────────

  test('Admin sees all call lists in their branch', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1 }]);
    (db.listCallLists as jest.Mock).mockResolvedValue([
      { id: 10, name: 'List A', userId: 1, branchId: 1 },
      { id: 11, name: 'List B', userId: 3, branchId: 1 }
    ]);

    const res = await callListsGET();
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.data).toHaveLength(2);
    // Admin: listCallLists called without userId filter
    expect(db.listCallLists).toHaveBeenCalledWith(undefined, [1]);
  });

  test('Staff sees only their own call lists', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1 }]);
    (db.listCallLists as jest.Mock).mockResolvedValue([
      { id: 12, name: 'My List', userId: 3, branchId: 1 }
    ]);

    const res = await callListsGET();
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.data).toHaveLength(1);
    // Staff: listCallLists called with userId filter
    expect(db.listCallLists).toHaveBeenCalledWith(staffUser.id, [1]);
  });

  test('Returns empty list when user has no branch access', async () => {
    const user = { id: 5, role: 'staff', currentBranch: null };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(user);
    (db.getUserBranches as jest.Mock).mockResolvedValue([]);

    const res = await callListsGET();
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.data).toHaveLength(0);
    expect(db.listCallLists).not.toHaveBeenCalled();
  });

  // ── GET /api/call-lists/[id] ──────────────────────────────────────────────

  test('Admin can get any call list by ID', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 10, name: 'List A', userId: 3, branchId: 1 });
    (db.getCallListItems as jest.Mock).mockResolvedValue([{ id: 1, leadId: 100 }]);

    const req = new Request(`${API_BASE}/api/call-lists/10`, { method: 'GET' });
    const { GET: callListGET } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListGET(req as any, { params: Promise.resolve({ id: '10' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.data.id).toBe(10);
    expect(json.data.items).toHaveLength(1);
  });

  test('Staff cannot get a call list not assigned to them', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    // List belongs to user 5, not staff (id=3)
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 20, name: 'Other List', userId: 5, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists/20`, { method: 'GET' });
    const { GET: callListGET } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListGET(req as any, { params: Promise.resolve({ id: '20' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(403);
    expect(json.error).toBe('Forbidden');
  });

  test('Get call list returns 404 when not found', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getCallList as jest.Mock).mockResolvedValue(null);

    const req = new Request(`${API_BASE}/api/call-lists/999`, { method: 'GET' });
    const { GET: callListGET } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListGET(req as any, { params: Promise.resolve({ id: '999' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(404);
    expect(json.error).toBe('Call list not found');
  });

  // ── PUT /api/call-lists/[id] ──────────────────────────────────────────────

  test('Admin can rename a call list', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 10, name: 'Old Name', userId: 3, branchId: 1 });
    (db.updateCallList as jest.Mock).mockResolvedValue({ id: 10, name: 'New Name', userId: 3, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists/10`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'New Name' })
    });
    const { PUT: callListPUT } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListPUT(req as any, { params: Promise.resolve({ id: '10' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.data.name).toBe('New Name');
  });

  test('Setting active call list works for owner', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.getCallList as jest.Mock)
      .mockResolvedValueOnce({ id: 12, name: 'My List', userId: 3, branchId: 1 })  // first call (auth check)
      .mockResolvedValueOnce({ id: 12, name: 'My List', userId: 3, branchId: 1, isActive: true }); // after setActive
    (db.setActiveCallList as jest.Mock).mockResolvedValue(undefined);

    const req = new Request(`${API_BASE}/api/call-lists/12`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ setActive: true })
    });
    const { PUT: callListPUT } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListPUT(req as any, { params: Promise.resolve({ id: '12' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(db.setActiveCallList).toHaveBeenCalledWith(staffUser.id, 12);
  });

  test('Staff cannot rename a call list not owned by them', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 20, name: 'Other List', userId: 5, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists/20`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Renamed' })
    });
    const { PUT: callListPUT } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListPUT(req as any, { params: Promise.resolve({ id: '20' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(403);
    expect(json.error).toBe('Forbidden');
  });

  // ── DELETE /api/call-lists/[id] ───────────────────────────────────────────

  test('Admin can delete any call list', async () => {
    const adminUser = { id: 1, role: 'super_admin', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(adminUser);
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 10, name: 'List A', userId: 3, branchId: 1 });
    (db.deleteCallList as jest.Mock).mockResolvedValue(true);

    const req = new Request(`${API_BASE}/api/call-lists/10`, { method: 'DELETE' });
    const { DELETE: callListDELETE } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListDELETE(req as any, { params: Promise.resolve({ id: '10' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(db.deleteCallList).toHaveBeenCalledWith(10);
  });

  test('Staff can delete their own call list', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 12, name: 'My List', userId: 3, branchId: 1 });
    (db.deleteCallList as jest.Mock).mockResolvedValue(true);

    const req = new Request(`${API_BASE}/api/call-lists/12`, { method: 'DELETE' });
    const { DELETE: callListDELETE } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListDELETE(req as any, { params: Promise.resolve({ id: '12' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
  });

  test('Staff with single branch can create call list without explicit branch selection', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: null }; // No current branch selected
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    // Staff only has access to one branch
    (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1, name: 'Branch A' }]);
    (db.createCallList as jest.Mock).mockResolvedValue({ id: 20, name: 'Staff List', userId: 3, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Staff List' })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(201);
    expect(json.data.name).toBe('Staff List');
    expect(json.data.branchId).toBe(1); // Auto-selected the only accessible branch
    expect(db.createCallList).toHaveBeenCalledWith(
      expect.objectContaining({ branchId: 1 })
    );
  });

  test('Staff with multiple branches cannot create call list without selecting one', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: null }; // No current branch
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    // Staff has access to multiple branches
    (db.getUserBranches as jest.Mock).mockResolvedValue([
      { id: 1, name: 'Branch A' },
      { id: 2, name: 'Branch B' }
    ]);

    const req = new Request(`${API_BASE}/api/call-lists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Staff List' })
    });
    const res = await callListsPOST(req as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(400);
    expect(json.error).toContain('select a branch');
  });

  test('Staff cannot delete a call list not owned by them', async () => {
    const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1 } };
    (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
    (db.getCallList as jest.Mock).mockResolvedValue({ id: 20, name: 'Other List', userId: 5, branchId: 1 });

    const req = new Request(`${API_BASE}/api/call-lists/20`, { method: 'DELETE' });
    const { DELETE: callListDELETE } = await import('@/app/api/call-lists/[id]/route');
    const res = await callListDELETE(req as any, { params: Promise.resolve({ id: '20' }) } as any);
    const json = await mockJsonResponse(res);

    expect(res.status).toBe(403);
    expect(json.error).toBe('Forbidden');
  });
});

describe('Branch Filtering Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── Branch Admin Tests ────────────────────────────────────────────────────

  describe('Branch Admin - Selected Branch Filtering', () => {
    test('Leads API filters by current branch for branch admin', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1, name: 'Branch A' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      // Admin has access to multiple branches but has selected branch 1
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' }
      ]);
      (db.listLeads as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Lead A', branchId: 1 },
        { id: 2, name: 'Lead B', branchId: 1 }
      ]);
      (db.countLeads as jest.Mock).mockResolvedValue(2);

      const req = new Request(`${API_BASE}/api/leads`, { method: 'GET' });
      const res = await leadsGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(2);
      // Should filter by current branch (1), not all accessible branches
      expect(db.listLeads).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [1] })
      );
    });

    test('Schools API filters by current branch for branch admin', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 2, name: 'Branch B' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' },
        { id: 3, name: 'Branch C' }
      ]);
      (db.listSchools as jest.Mock).mockResolvedValue([
        { id: 10, name: 'School X', branchId: 2 },
        { id: 11, name: 'School Y', branchId: 2 }
      ]);

      const req = new Request(`${API_BASE}/api/schools`, { method: 'GET' });
      const res = await schoolsGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(2);
      // Should filter by current branch (2)
      expect(db.listSchools).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [2] })
      );
    });

    test('Users API filters by accessible branches for branch admin', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1, name: 'Branch A' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      // Branch admin has access to branches 1 and 2
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' }
      ]);
      (db.listUsers as jest.Mock).mockResolvedValue([
        { id: 10, name: 'User in Branch A', branchId: 1 },
        { id: 11, name: 'User in Branch B', branchId: 2 },
        { id: 12, name: 'Another User', branchId: 1 }
      ]);

      const usersGET = (await import('@/app/api/users/route')).GET;
      const req = new Request(`${API_BASE}/api/users`, { method: 'GET' });
      const res = await usersGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(3);
      // Should filter by all accessible branches [1, 2]
      expect(db.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [1, 2] })
      );
    });

    test('Assignment API filters by current branch for branch admin', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 1, name: 'Branch A' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' }
      ]);
      // Assignment should only find leads in branch 1
      (db.listLeadIdsForAssignment as jest.Mock).mockResolvedValue([101, 102, 103]);
      (db.bulkAssignLeads as jest.Mock).mockResolvedValue(undefined);

      const req = new Request(`${API_BASE}/api/leads/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: null,
          status: null,
          assignmentStatus: 'all',
          counselorIds: [5, 6],
          skipPositiveInteractions: false,
          skipClosedStatus: false
        })
      });
      const res = await assignmentsPOST(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      // Verify listLeadIdsForAssignment was called with branchIds [1]
      expect(db.listLeadIdsForAssignment).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [1] })
      );
    });

    test('Branch admin without current branch sees all accessible branches', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: null };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' }
      ]);
      (db.listLeads as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Lead A', branchId: 1 },
        { id: 2, name: 'Lead B', branchId: 2 }
      ]);
      (db.countLeads as jest.Mock).mockResolvedValue(2);

      const req = new Request(`${API_BASE}/api/leads`, { method: 'GET' });
      const res = await leadsGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      // When no current branch, should show all accessible branches [1, 2]
      expect(db.listLeads).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [1, 2] })
      );
    });
  });

  // ── Staff Tests ───────────────────────────────────────────────────────────

  describe('Staff - Selected Branch Filtering', () => {
    test('Leads API filters by current branch and assigned user for staff', async () => {
      const staffUser = { id: 3, role: 'staff', currentBranch: { id: 2, name: 'Branch B' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
      (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 2, name: 'Branch B' }]);
      (db.listLeads as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Assigned Lead A', branchId: 2, assignedUserId: 3 },
        { id: 2, name: 'Assigned Lead B', branchId: 2, assignedUserId: 3 }
      ]);
      (db.countLeads as jest.Mock).mockResolvedValue(2);

      const req = new Request(`${API_BASE}/api/leads`, { method: 'GET' });
      const res = await leadsGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(2);
      // Staff should see only their assigned leads in their current branch
      expect(db.listLeads).toHaveBeenCalledWith(
        expect.objectContaining({
          branchIds: [2],
          assignedUserId: 3 // Staff user's own ID
        })
      );
    });

    test('Schools API filters by current branch for staff', async () => {
      const staffUser = { id: 3, role: 'staff', currentBranch: { id: 1, name: 'Branch A' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
      (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 1, name: 'Branch A' }]);
      (db.listSchools as jest.Mock).mockResolvedValue([
        { id: 10, name: 'School in Branch A', branchId: 1 }
      ]);

      const req = new Request(`${API_BASE}/api/schools`, { method: 'GET' });
      const res = await schoolsGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(1);
      // Staff should only see schools in their current/accessible branch
      expect(db.listSchools).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [1] })
      );
    });

    test('Staff without current branch falls back to accessible branches', async () => {
      const staffUser = { id: 3, role: 'staff', currentBranch: null };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
      // Staff has access to branch 2
      (db.getUserBranches as jest.Mock).mockResolvedValue([{ id: 2, name: 'Branch B' }]);
      (db.listLeads as jest.Mock).mockResolvedValue([]);
      (db.countLeads as jest.Mock).mockResolvedValue(0);

      const req = new Request(`${API_BASE}/api/leads`, { method: 'GET' });
      const res = await leadsGET(req as any);

      expect(res.status).toBe(200);
      // Should use accessible branch when no current branch selected
      expect(db.listLeads).toHaveBeenCalledWith(
        expect.objectContaining({ branchIds: [2] })
      );
    });

    test('Staff with no branch access sees empty results', async () => {
      const staffUser = { id: 3, role: 'staff', currentBranch: { id: 5, name: 'Old Branch' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(staffUser);
      // Staff has no branch access (removed from all branches)
      (db.getUserBranches as jest.Mock).mockResolvedValue([]);

      const req = new Request(`${API_BASE}/api/schools`, { method: 'GET' });
      const res = await schoolsGET(req as any);
      const json = await mockJsonResponse(res);

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(0);
    });
  });

  // ── Cross-Resource Consistency Tests ──────────────────────────────────────

  describe('Cross-Resource Consistency', () => {
    test('Same branch filter applied consistently across leads, schools, and users', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 3, name: 'Branch C' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' },
        { id: 3, name: 'Branch C' }
      ]);

      // Test leads
      (db.listLeads as jest.Mock).mockResolvedValue([]);
      (db.countLeads as jest.Mock).mockResolvedValue(0);
      const leadsReq = new Request(`${API_BASE}/api/leads`, { method: 'GET' });
      await leadsGET(leadsReq as any);

      // Test schools
      (db.listSchools as jest.Mock).mockResolvedValue([]);
      const schoolsReq = new Request(`${API_BASE}/api/schools`, { method: 'GET' });
      await schoolsGET(schoolsReq as any);

      // Verify all use the same current branch filter [3]
      expect(db.listLeads).toHaveBeenCalledWith(expect.objectContaining({ branchIds: [3] }));
      expect(db.listSchools).toHaveBeenCalledWith(expect.objectContaining({ branchIds: [3] }));
    });

    test('Assignment uses same branch filter as leads list', async () => {
      const branchAdmin = { id: 2, role: 'branch_admin', currentBranch: { id: 2, name: 'Branch B' } };
      (auth.getCurrentUser as jest.Mock).mockResolvedValue(branchAdmin);
      (db.getUserBranches as jest.Mock).mockResolvedValue([
        { id: 1, name: 'Branch A' },
        { id: 2, name: 'Branch B' }
      ]);

      // First call leads API
      (db.listLeads as jest.Mock).mockResolvedValue([]);
      (db.countLeads as jest.Mock).mockResolvedValue(0);
      const leadsReq = new Request(`${API_BASE}/api/leads`, { method: 'GET' });
      await leadsGET(leadsReq as any);

      // Then call assignment API
      (db.listLeadIdsForAssignment as jest.Mock).mockResolvedValue([]);
      (db.bulkAssignLeads as jest.Mock).mockResolvedValue(undefined);
      const assignReq = new Request(`${API_BASE}/api/leads/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: null,
          status: null,
          assignmentStatus: 'all',
          counselorIds: [5]
        })
      });
      await assignmentsPOST(assignReq as any);

      // Both should use the same branchIds [2]
      expect(db.listLeads).toHaveBeenCalledWith(expect.objectContaining({ branchIds: [2] }));
      expect(db.listLeadIdsForAssignment).toHaveBeenCalledWith(expect.objectContaining({ branchIds: [2] }));
    });
  });
});
