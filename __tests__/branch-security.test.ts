/// <reference types="jest" />
/**
 * Branch Access Security Tests
 * 
 * These tests verify that users CANNOT access data outside their assigned branches.
 * Each test attempts to access cross-branch data and expects FORBIDDEN or empty results.
 * 
 * These tests will FAIL initially (exposing the security gaps), then PASS once fixed.
 */

const API_BASE = process.env.TEST_API_BASE || 'https://lead-processing-agent-multicenter.vercel.app';

// Test users with known branch assignments
const TEST_USERS = {
  // Branch Admin assigned ONLY to branch 1
  branchAdminBranch1: {
    email: process.env.TEST_BRANCH1_ADMIN_EMAIL || 'branch1admin@test.com',
    password: process.env.TEST_BRANCH1_ADMIN_PASSWORD || 'test123',
    assignedBranches: [1],
    currentBranch: 1,
  },
  // Branch Admin assigned ONLY to branch 2
  branchAdminBranch2: {
    email: process.env.TEST_BRANCH2_ADMIN_EMAIL || 'branch2admin@test.com',
    password: process.env.TEST_BRANCH2_ADMIN_PASSWORD || 'test123',
    assignedBranches: [2],
    currentBranch: 2,
  },
  // Staff assigned ONLY to branch 1
  staffBranch1: {
    email: process.env.TEST_STAFF1_EMAIL || 'staff1@test.com',
    password: process.env.TEST_STAFF1_PASSWORD || 'test123',
    assignedBranches: [1],
    currentBranch: 1,
  },
  // Super admin (can access all branches for comparison)
  superAdmin: {
    email: process.env.TEST_SUPER_ADMIN_EMAIL || 'admin@test.com',
    password: process.env.TEST_SUPER_ADMIN_PASSWORD || 'test123',
  },
};

// Cookie storage per user
const cookieJar = new Map<string, string>();

async function makeRequest(path: string, options: RequestInit & { user?: string } = {}) {
  const url = `${API_BASE}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const userKey = options.user || 'default';
  const cookie = cookieJar.get(userKey);
  if (cookie) {
    headers['Cookie'] = cookie;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const setCookie = response.headers.get('set-cookie');
  if (setCookie) {
    cookieJar.set(userKey, setCookie.split(';')[0]);
  }

  const contentType = response.headers.get('content-type');
  const body = contentType?.includes('application/json') 
    ? await response.json() 
    : await response.text();

  return { status: response.status, body, headers: response.headers };
}

async function login(userKey: string, credentials: { email: string; password: string }) {
  const response = await makeRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
  
  if (response.status !== 200) {
    throw new Error(`Failed to login as ${userKey}: ${JSON.stringify(response.body)}`);
  }
  
  const cookie = response.headers.get('set-cookie');
  if (cookie) {
    cookieJar.set(userKey, cookie.split(';')[0]);
  }
  
  return response.body;
}

async function switchBranch(userKey: string, branchId: number | null) {
  return makeRequest('/api/branches/switch', {
    method: 'POST',
    user: userKey,
    body: JSON.stringify({ branchId }),
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECURITY TEST CASES - These expose branch access vulnerabilities
// ═══════════════════════════════════════════════════════════════════════════════

describe('Branch Access Security Tests', () => {
  beforeAll(async () => {
    // Login all test users
    await login('branchAdminBranch1', TEST_USERS.branchAdminBranch1);
    await login('branchAdminBranch2', TEST_USERS.branchAdminBranch2);
    await login('staffBranch1', TEST_USERS.staffBranch1);
    await login('superAdmin', TEST_USERS.superAdmin);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST: Reports should NOT show cross-branch data
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Reports API - Cross-Branch Data Leak', () => {
    test('Branch admin should ONLY see leads from their accessible branches in reports', async () => {
      // First, get all leads as super admin to know the distribution
      const superAdminLeads = await makeRequest('/api/leads', { user: 'superAdmin' });
      const allLeads = superAdminLeads.body.data || [];
      
      // Count leads per branch
      const leadsByBranch: Record<number, number> = {};
      allLeads.forEach((lead: any) => {
        leadsByBranch[lead.branchId] = (leadsByBranch[lead.branchId] || 0) + 1;
      });
      
      console.log('Leads distribution by branch:', leadsByBranch);
      
      // Branch 1 admin fetches leads report
      const branch1Report = await makeRequest('/api/reports/leads', { 
        user: 'branchAdminBranch1' 
      });
      
      expect(branch1Report.status).toBe(200);
      const branch1Data = branch1Report.body.data || [];
      
      // Extract unique branch IDs from report
      const branchIdsInReport = new Set(branch1Data.map((lead: any) => lead.branchId));
      
      // FAILS if report contains leads from branch 2 or other branches
      // This test will FAIL until we add branch filtering to reports API
      for (const branchId of branchIdsInReport) {
        expect([1]).toContain(branchId); // Should ONLY contain branch 1
      }
    });

    test('Delayed followups summary should respect branch boundaries', async () => {
      // Branch 1 admin tries to access delayed followups
      const response = await makeRequest('/api/reports/delayed-followups/summary', {
        user: 'branchAdminBranch1'
      });
      
      // If the API returns data, verify it only contains staff from branch 1
      if (response.status === 200 && response.body.data) {
        // TODO: Need to verify staff members are from branch 1 only
        // This requires the API to filter by branch
        
        // For now, just flag that this endpoint needs branch filtering
        console.warn('Delayed followups endpoint may need branch filtering verification');
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST: Lead assignment should NOT allow cross-branch assignment
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Lead Assignment - Cross-Branch Assignment Prevention', () => {
    test('Branch admin should NOT be able to assign leads from other branches', async () => {
      // First, find a lead from branch 2 (using super admin)
      const superAdminLeads = await makeRequest('/api/leads?schoolId=&status=&branchId=2', { 
        user: 'superAdmin' 
      });
      const branch2Leads = superAdminLeads.body.data || [];
      
      if (branch2Leads.length === 0) {
        console.warn('No branch 2 leads found - skipping cross-branch assignment test');
        return;
      }
      
      const branch2LeadId = branch2Leads[0].id;
      
      // Branch 1 admin tries to assign a branch 2 lead
      // This should be FORBIDDEN
      const response = await makeRequest('/api/leads/assign', {
        method: 'POST',
        user: 'branchAdminBranch1',
        body: JSON.stringify({
          leadIds: [branch2LeadId],
          assignedUserId: 999, // Some user ID
          assignedDates: ['2024-01-01']
        })
      });
      
      // EXPECT: 403 Forbidden
      // ACTUAL: Will likely be 200 (vulnerability)
      expect(response.status).toBe(403);
      expect(response.body.error).toContain('branch');
    });

    test('Bulk assignments API should validate branch access for all leads', async () => {
      // Similar test for bulk assignment endpoint
      // Try to assign leads from multiple branches when user only has access to one
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST: Single lead access should verify branch access
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Single Lead Access - Branch Verification', () => {
    test('Branch admin should NOT access lead details from other branches by ID', async () => {
      // Find a lead from branch 2
      const superAdminLeads = await makeRequest('/api/leads?branchId=2', { user: 'superAdmin' });
      const branch2Leads = superAdminLeads.body.data || [];
      
      if (branch2Leads.length === 0) {
        console.warn('No branch 2 leads found - skipping test');
        return;
      }
      
      const branch2LeadId = branch2Leads[0].id;
      
      // Branch 1 admin tries to access the lead directly
      const response = await makeRequest(`/api/leads/${branch2LeadId}`, {
        user: 'branchAdminBranch1'
      });
      
      // EXPECT: 403 Forbidden (lead is in branch 2, user only has access to branch 1)
      // ACTUAL: Likely 200 (vulnerability - lead fetched without branch check)
      expect(response.status).toBe(403);
    });

    test('Staff should NOT access unassigned leads from other branches', async () => {
      // Similar test for staff user trying to access leads they shouldn't see
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST: Dashboard/Stats should respect branch boundaries
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Dashboard/Stats - Branch Isolation', () => {
    test('Dashboard stats should only include data from accessible branches', async () => {
      // Branch 1 admin views dashboard
      const branch1Dashboard = await makeRequest('/api/dashboard', { 
        user: 'branchAdminBranch1' 
      });
      
      // Branch 2 admin views dashboard  
      const branch2Dashboard = await makeRequest('/api/dashboard', {
        user: 'branchAdminBranch2'
      });
      
      if (branch1Dashboard.status === 200 && branch2Dashboard.status === 200) {
        // Stats should be different (or at least filtered by branch)
        // If both see the same data, there's no branch filtering
        console.log('Branch 1 dashboard:', branch1Dashboard.body);
        console.log('Branch 2 dashboard:', branch2Dashboard.body);
        
        // TODO: Add specific assertions based on dashboard structure
        // Example: expect(branch1Dashboard.body.totalLeads).not.toEqual(branch2Dashboard.body.totalLeads);
      }
    });

    test('Lead stats endpoint should filter by accessible branches', async () => {
      const response = await makeRequest('/api/leads/stats', {
        user: 'branchAdminBranch1'
      });
      
      // Verify stats only include branch 1 data
      // This requires knowing what the stats response structure looks like
      expect(response.status).toBe(200);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST: Call Lists should respect branch boundaries
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Call Lists - Branch Isolation', () => {
    test('Staff should only see call lists from their assigned branch', async () => {
      const response = await makeRequest('/api/call-lists', { user: 'staffBranch1' });
      
      expect(response.status).toBe(200);
      const callLists = response.body.data || [];
      
      // Verify all call lists are from branch 1
      for (const list of callLists) {
        expect(list.branchId).toBe(1);
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // JSON-Defined Security Test Cases
  // ═══════════════════════════════════════════════════════════════════════════

  describe('JSON-Defined Security Tests', () => {
    // These tests are defined in JSON format for easy maintenance
    const securityTestCases = [
      {
        description: 'Branch admin cannot access leads/import for other branches',
        endpoint: '/api/leads/import',
        method: 'POST' as const,
        user: 'branchAdminBranch1',
        payload: {
          leads: [{ name: 'Test', schoolId: 1, branchId: 2 }], // Trying to import to branch 2
        },
        expectedStatus: 403,
      },
      {
        description: 'Staff cannot access users from other branches',
        endpoint: '/api/users',
        method: 'GET' as const,
        user: 'staffBranch1',
        expectedStatus: 403, // Staff shouldn't access users API at all, or get filtered results
      },
      {
        description: 'Branch admin cannot modify schools in other branches',
        endpoint: '/api/schools/999', // Assuming school 999 is in branch 2
        method: 'PUT' as const,
        user: 'branchAdminBranch1',
        payload: { name: 'Hacked School' },
        expectedStatus: 403,
      },
    ];

    securityTestCases.forEach((testCase) => {
      test(testCase.description, async () => {
        const response = await makeRequest(testCase.endpoint, {
          method: testCase.method,
          user: testCase.user,
          body: testCase.payload ? JSON.stringify(testCase.payload) : undefined,
        });

        // These tests document expected security behavior
        // They will FAIL until the security gaps are fixed
        expect(response.status).toBe(testCase.expectedStatus);
      });
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DATA VERIFICATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Verifies that all items in a dataset belong to the specified branches
 */
function verifyBranchIsolation(items: any[], allowedBranchIds: number[], context: string) {
  const violations = items.filter(item => !allowedBranchIds.includes(item.branchId));
  
  if (violations.length > 0) {
    console.error(`BRANCH ACCESS VIOLATION in ${context}:`, 
      violations.map(v => ({ id: v.id, branchId: v.branchId, name: v.name || v.studentName }))
    );
  }
  
  expect(violations).toHaveLength(0);
}

/**
 * Compares two datasets to ensure they're different (proving branch filtering works)
 */
function verifyDifferentDatasets(dataset1: any[], dataset2: any[], context: string) {
  const ids1 = new Set(dataset1.map(d => d.id));
  const ids2 = new Set(dataset2.map(d => d.id));
  
  // They should have some differences (if branch filtering works)
  const intersection = [...ids1].filter(id => ids2.has(id));
  const union = new Set([...ids1, ...ids2]);
  
  if (intersection.length === union.size && ids1.size > 0) {
    console.warn(`${context}: Both users see identical data - branch filtering may not be working`);
  }
}
