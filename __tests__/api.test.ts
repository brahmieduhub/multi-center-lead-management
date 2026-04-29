/// <reference lib="dom" />
// NOTE: To get proper TypeScript support for Jest globals, install the type definitions:
//   npm i -D @types/jest
// If the package is not installed, the following declarations provide minimal typing to avoid compile errors.
declare const test: any;
declare const expect: any;
declare const describe: any;
declare const beforeEach: any;
declare const jest: any;
// Jest test suite for API routes
/// <reference types="jest" />
// Using built‑in fetch (Node 18+) and Request from the global fetch API.

// Base URL for API calls – defaults to the deployed environment but can be overridden via TEST_API_BASE
const API_BASE = process.env.TEST_API_BASE || 'https://lead-processing-agent-multicenter.vercel.app';
import { POST as loginPOST } from '@/app/api/auth/login/route';
// logoutPOST import removed as unused
import { POST as branchesPOST } from '@/app/api/branches/route';
import { GET as leadsGET, POST as leadsPOST } from '@/app/api/leads/route';
import { POST as switchBranchPOST } from '@/app/api/branches/switch/route';

// Mock implementations for lib modules
jest.mock('@/lib/db', () => ({
  getUserByEmail: jest.fn(),
  // verifyPassword is now mocked via the auth module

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
  getDatabaseInfo: jest.fn().mockReturnValue({}),
}));

jest.mock('@/lib/auth', () => ({
  getCurrentUser: jest.fn(),
  setSessionCookie: jest.fn(),
  clearSession: jest.fn(),
  switchBranch: jest.fn(),
  verifyPassword: jest.fn(),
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
});

describe('Leads API', () => {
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
    (db.createLead as jest.Mock).mockResolvedValue({ id: 200, name: 'John Doe', branchId: 5 });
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
    const req = new Request('http://localhost/api/leads/55', {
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
});

describe('External URL validation', () => {
  test('Fetches JSON from configurable URL', async () => {
    const url = process.env.TEST_EXTERNAL_URL || 'https://jsonplaceholder.typicode.com/todos/1';
    const response = await fetch(url);
    expect(response.ok).toBe(true);
    const data = await response.json();
    expect(data).toHaveProperty('id');
  });
});
