/// <reference types="jest" />
/**
 * Integration Tests
 * 
 * These tests run against the deployed API and real database.
 * Set TEST_API_BASE env var to target different environments.
 * 
 * Test cases are defined in JSON format for easy maintenance.
 */

const API_BASE = process.env.TEST_API_BASE || 'https://lead-processing-agent-multicenter.vercel.app';

// Test credentials (should be test-only users)
const TEST_USERS = {
  superAdmin: { email: process.env.TEST_SUPER_ADMIN_EMAIL || 'admin@test.com', password: process.env.TEST_SUPER_ADMIN_PASSWORD || 'test123' },
  branchAdmin: { email: process.env.TEST_BRANCH_ADMIN_EMAIL || 'branchadmin@test.com', password: process.env.TEST_BRANCH_ADMIN_PASSWORD || 'test123' },
  staff: { email: process.env.TEST_STAFF_EMAIL || 'staff@test.com', password: process.env.TEST_STAFF_PASSWORD || 'test123' },
};

// Cookie jar to maintain sessions across requests
const cookieJar = new Map<string, string>();

async function makeRequest(path: string, options: RequestInit & { user?: 'superAdmin' | 'branchAdmin' | 'staff' } = {}) {
  const url = `${API_BASE}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  // Add session cookie if user specified
  const userKey = options.user || 'default';
  const cookie = cookieJar.get(userKey);
  if (cookie) {
    headers['Cookie'] = cookie;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  // Store session cookie from response
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) {
    cookieJar.set(userKey, setCookie.split(';')[0]);
  }

  const contentType = response.headers.get('content-type');
  const body = contentType?.includes('application/json') 
    ? await response.json() 
    : await response.text();

  return {
    status: response.status,
    headers: response.headers,
    body,
  };
}

async function login(user: 'superAdmin' | 'branchAdmin' | 'staff') {
  const credentials = TEST_USERS[user];
  const response = await makeRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
  
  if (response.status !== 200) {
    throw new Error(`Failed to login as ${user}: ${JSON.stringify(response.body)}`);
  }
  
  // Store cookie under user key
  const cookie = response.headers.get('set-cookie');
  if (cookie) {
    cookieJar.set(user, cookie.split(';')[0]);
  }
  
  return response.body;
}

// ═══════════════════════════════════════════════════════════════════════════════
// JSON TEST CASE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════════

interface BranchFilterTestCase {
  name: string;
  user: 'superAdmin' | 'branchAdmin' | 'staff';
  currentBranchId: number | null;
  expectedBranchIds: number[];
  apis: ('leads' | 'schools' | 'users' | 'assignments')[];
}

const BRANCH_FILTER_TEST_CASES: BranchFilterTestCase[] = [
  {
    name: "Branch admin with current branch sees only that branch's data",
    user: 'branchAdmin',
    currentBranchId: 1,
    expectedBranchIds: [1],
    apis: ['leads', 'schools', 'assignments'],
  },
  {
    name: "Branch admin without current branch sees all accessible branches",
    user: 'branchAdmin',
    currentBranchId: null,
    expectedBranchIds: [1, 2], // Assuming branch admin has access to 1, 2
    apis: ['leads', 'schools'],
  },
  {
    name: "Staff sees only their assigned branch data",
    user: 'staff',
    currentBranchId: 2,
    expectedBranchIds: [2],
    apis: ['leads', 'schools'],
  },
  {
    name: "Super admin with current branch filters to that branch",
    user: 'superAdmin',
    currentBranchId: 1,
    expectedBranchIds: [1],
    apis: ['leads', 'schools', 'users'],
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// TEST HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

async function switchBranch(user: 'superAdmin' | 'branchAdmin' | 'staff', branchId: number | null) {
  return makeRequest('/api/branches/switch', {
    method: 'POST',
    user,
    body: JSON.stringify({ branchId }),
  });
}

async function fetchLeads(user: 'superAdmin' | 'branchAdmin' | 'staff') {
  return makeRequest('/api/leads', { user });
}

async function fetchSchools(user: 'superAdmin' | 'branchAdmin' | 'staff') {
  return makeRequest('/api/schools', { user });
}

async function fetchUsers(user: 'superAdmin' | 'branchAdmin' | 'staff') {
  return makeRequest('/api/users', { user });
}

async function fetchAssignmentPreview(user: 'superAdmin' | 'branchAdmin' | 'staff', filters: any) {
  return makeRequest('/api/leads/assignments/preview', {
    method: 'POST',
    user,
    body: JSON.stringify(filters),
  });
}

function extractBranchIds(data: any[]): number[] {
  const ids = new Set<number>();
  data.forEach(item => {
    if (item.branchId) ids.add(item.branchId);
    if (item.branch_id) ids.add(item.branch_id);
  });
  return Array.from(ids).sort();
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATION TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Integration Tests - Branch Filtering', () => {
  beforeAll(async () => {
    // Login all test users
    await login('superAdmin');
    await login('branchAdmin');
    await login('staff');
  });

  // Run tests from JSON test cases
  BRANCH_FILTER_TEST_CASES.forEach((testCase) => {
    test(testCase.name, async () => {
      // Switch to specified branch if provided
      if (testCase.currentBranchId !== undefined) {
        const switchRes = await switchBranch(testCase.user, testCase.currentBranchId);
        expect(switchRes.status).toBe(200);
      }

      // Test each API
      for (const api of testCase.apis) {
        let response;
        let data: any[];

        switch (api) {
          case 'leads':
            response = await fetchLeads(testCase.user);
            expect(response.status).toBe(200);
            data = response.body.data || [];
            
            // All returned leads should be from expected branches
            const leadBranchIds = extractBranchIds(data);
            for (const branchId of leadBranchIds) {
              expect(testCase.expectedBranchIds).toContain(branchId);
            }
            break;

          case 'schools':
            response = await fetchSchools(testCase.user);
            expect(response.status).toBe(200);
            data = response.body.data || [];
            
            const schoolBranchIds = extractBranchIds(data);
            for (const branchId of schoolBranchIds) {
              expect(testCase.expectedBranchIds).toContain(branchId);
            }
            break;

          case 'users':
            response = await fetchUsers(testCase.user);
            expect(response.status).toBe(200);
            data = response.body.data || [];
            
            const userBranchIds = extractBranchIds(data);
            for (const branchId of userBranchIds) {
              expect(testCase.expectedBranchIds).toContain(branchId);
            }
            break;

          case 'assignments':
            // Assignment preview should respect branch filter
            response = await fetchAssignmentPreview(testCase.user, {
              schoolId: null,
              status: null,
              assignmentStatus: 'all',
              counselorIds: [1],
            });
            expect(response.status).toBe(200);
            // Assignment should return results only from expected branches
            break;
        }
      }
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// JSON-BASED DATA DRIVEN TESTS
// ═══════════════════════════════════════════════════════════════════════════════

interface DataDrivenTest {
  description: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  user: 'superAdmin' | 'branchAdmin' | 'staff';
  payload?: any;
  expectedStatus: number;
  expectedResponse?: any;
  responseValidator?: (response: any) => boolean;
}

const API_TEST_CASES: DataDrivenTest[] = [
  // Load from environment variable or file for flexibility
  ...(process.env.TEST_CASES_JSON 
    ? JSON.parse(process.env.TEST_CASES_JSON) 
    : [
        {
          description: "Super admin can list all leads",
          endpoint: "/api/leads",
          method: "GET",
          user: "superAdmin",
          expectedStatus: 200,
          responseValidator: (res: { data: any[] }) => Array.isArray(res.data),
        },
        {
          description: "Branch admin can list leads in their accessible branches",
          endpoint: "/api/leads",
          method: "GET",
          user: "branchAdmin",
          expectedStatus: 200,
          responseValidator: (res: { data: any[] }) => Array.isArray(res.data),
        },
        {
          description: "Staff can only see their assigned leads",
          endpoint: "/api/leads",
          method: "GET",
          user: "staff",
          expectedStatus: 200,
          responseValidator: (res: { data?: any[] }) => {
            const leads = res.data || [];
            // All leads should be assigned to staff user
            return leads.every((lead: { assignedUserId?: number }) => lead.assignedUserId === 3);
          },
        },
        {
          description: "Branch admin can list schools in their branch",
          endpoint: "/api/schools",
          method: "GET",
          user: "branchAdmin",
          expectedStatus: 200,
          responseValidator: (res: { data: any[] }) => Array.isArray(res.data),
        },
        {
          description: "Staff cannot create schools",
          endpoint: "/api/schools",
          method: "POST",
          user: "staff",
          payload: { name: "Test School" },
          expectedStatus: 403,
        },
      ]
  ),
];

describe('Integration Tests - JSON Data Driven', () => {
  beforeAll(async () => {
    // Ensure all users are logged in
    for (const user of ['superAdmin', 'branchAdmin', 'staff'] as const) {
      if (!cookieJar.has(user)) {
        await login(user);
      }
    }
  });

  API_TEST_CASES.forEach((testCase) => {
    test(testCase.description, async () => {
      const response = await makeRequest(testCase.endpoint, {
        method: testCase.method,
        user: testCase.user,
        body: testCase.payload ? JSON.stringify(testCase.payload) : undefined,
      });

      expect(response.status).toBe(testCase.expectedStatus);

      if (testCase.expectedResponse) {
        expect(response.body).toMatchObject(testCase.expectedResponse);
      }

      if (testCase.responseValidator) {
        expect(testCase.responseValidator(response.body)).toBe(true);
      }
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// EXTERNAL JSON FILE LOADING
// ═══════════════════════════════════════════════════════════════════════════════

describe('Integration Tests - External JSON File', () => {
  let externalTestCases: DataDrivenTest[] = [];

  beforeAll(async () => {
    // Try to load test cases from external file if TEST_CASES_FILE is set
    const testCasesFile = process.env.TEST_CASES_FILE;
    if (testCasesFile) {
      try {
        const fs = await import('fs');
        const content = fs.readFileSync(testCasesFile, 'utf-8');
        externalTestCases = JSON.parse(content);
        console.log(`Loaded ${externalTestCases.length} test cases from ${testCasesFile}`);
      } catch (err) {
        console.warn(`Could not load test cases from ${testCasesFile}:`, err);
      }
    }

    // Login all users
    for (const user of ['superAdmin', 'branchAdmin', 'staff'] as const) {
      await login(user);
    }
  });

  // Only run if external test cases were loaded
  (externalTestCases.length > 0 ? test : test.skip)(
    'External JSON test cases',
    async () => {
      for (const testCase of externalTestCases) {
        const response = await makeRequest(testCase.endpoint, {
          method: testCase.method,
          user: testCase.user,
          body: testCase.payload ? JSON.stringify(testCase.payload) : undefined,
        });

        expect(response.status).toBe(testCase.expectedStatus);
        
        if (testCase.responseValidator) {
          expect(testCase.responseValidator(response.body)).toBe(true);
        }
      }
    }
  );
});
