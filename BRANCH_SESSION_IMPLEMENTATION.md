# Session-Based Multi-Branch Implementation Guide

## Overview
Users can access one or more branches. Active branch is selected via dropdown and stored in session. No URL changes required.

## Key Features
- ✅ Users can have access to 1-25 branches
- ✅ Super admin has access to all branches automatically
- ✅ Branch selector dropdown in header shows accessible branches
- ✅ Selected branch stored in session
- ✅ All data filtered by currently selected branch
- ✅ "All Branches" option for super admin (cross-branch reporting)

## Data Model

### User-Branch Access (Many-to-Many)
```
users (1) ←→ (many) user_branches (many) ←→ (1) branches
```

### Tables:
1. **branches** - List of all branches
2. **user_branches** - Which users can access which branches
3. **user_sessions** - Extended with `current_branch_id`
4. **leads, schools, etc.** - Each has `branch_id`

---

## Implementation Steps (12-15 hours)

### Phase 1: Database Migration (30 mins)

**Run:** `BRANCH_MIGRATION_V2.sql`

Key changes:
- Creates `branches` table
- Creates `user_branches` junction table
- Adds `branch_id` to data tables
- Adds `current_branch_id` to `user_sessions`
- Migrates existing data to 'main' branch
- Grants existing users access to 'main' branch

---

### Phase 2: Type Definitions (30 mins)

**File: `/lib/types.ts`**

Add new types:

```typescript
export type Branch = {
  id: number;
  code: string;
  name: string;
  createdAt: string;
};

export type UserBranch = {
  id: number;
  userId: number;
  branchId: number;
  createdAt: string;
};

// Update User type to include branches
export type User = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  accessibleBranches?: Branch[]; // Branches user can access
  currentBranch?: Branch | null; // Currently selected branch
};

// Update UserRole
export type UserRole = "super_admin" | "branch_admin" | "staff";
```

---

### Phase 3: Database Layer (3-4 hours)

**File: `/lib/db.ts`**

#### 3.1 Add Branch CRUD Functions

```typescript
export const listBranches = async (): Promise<Branch[]> => {
  if (!hasPostgres()) {
    return []; // For local dev
  }
  
  await ensureTable();
  const pool = getPool();
  if (!pool) return [];
  
  const result = await pool.query(`
    SELECT id, code, name, created_at
    FROM branches
    ORDER BY name
  `);
  
  return result.rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    createdAt: row.created_at
  }));
};

export const getBranchById = async (id: number): Promise<Branch | null> => {
  if (!hasPostgres()) return null;
  
  await ensureTable();
  const pool = getPool();
  if (!pool) return null;
  
  const result = await pool.query(
    `SELECT id, code, name, created_at FROM branches WHERE id = $1`,
    [id]
  );
  
  if (result.rows.length === 0) return null;
  
  const row = result.rows[0];
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    createdAt: row.created_at
  };
};

export const getUserBranches = async (userId: number): Promise<Branch[]> => {
  if (!hasPostgres()) return [];
  
  await ensureTable();
  const pool = getPool();
  if (!pool) return [];
  
  const result = await pool.query(
    `
    SELECT b.id, b.code, b.name, b.created_at
    FROM branches b
    JOIN user_branches ub ON ub.branch_id = b.id
    WHERE ub.user_id = $1
    ORDER BY b.name
    `,
    [userId]
  );
  
  return result.rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    createdAt: row.created_at
  }));
};

export const userHasAccessToBranch = async (
  userId: number, 
  branchId: number
): Promise<boolean> => {
  if (!hasPostgres()) return true;
  
  await ensureTable();
  const pool = getPool();
  if (!pool) return false;
  
  const result = await pool.query(
    `SELECT 1 FROM user_branches WHERE user_id = $1 AND branch_id = $2`,
    [userId, branchId]
  );
  
  return result.rows.length > 0;
};
```

#### 3.2 Update Filter Types

```typescript
type LeadFilters = {
  branchId?: number;
  branchIds?: number[]; // For super admin "all branches" view
  assignedUserId?: number;
  schoolId?: number;
  status?: LeadStatus;
  followupDate?: string;
  callFilter?: string;
  search?: string;
  limit?: number;
  offset?: number;
};

// Same for other filter types
```

#### 3.3 Update Query Functions

For `listLeads()`, `listUsers()`, `listSchools()`, `countLeads()`, etc.:

```typescript
// Add branch filtering
if (filters.branchId) {
  values.push(filters.branchId);
  conditions.push(`branch_id = $${values.length}`);
}

// For super admin "all branches" view
if (filters.branchIds && filters.branchIds.length > 0) {
  values.push(filters.branchIds);
  conditions.push(`branch_id = ANY($${values.length})`);
}
```

---

### Phase 4: Session Management (2-3 hours)

**File: `/lib/auth.ts`**

#### 4.1 Update Session Table Handling

```typescript
// Update ensureTable to add current_branch_id to sessions
await pool.query(`
  ALTER TABLE user_sessions 
  ADD COLUMN IF NOT EXISTS current_branch_id INTEGER REFERENCES branches(id)
`);
```

#### 4.2 Update getCurrentUser to Include Branches

```typescript
export const getCurrentUser = async (): Promise<User | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  if (!token) {
    return null;
  }

  const tokenHash = hashToken(token);
  
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const session = store.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    
    const now = new Date().toISOString();
    if (session.expiresAt < now) return null;
    
    const userRecord = store.users.find((u) => u.id === session.userId);
    if (!userRecord) return null;
    
    const { passwordHash, ...user } = userRecord;
    return user;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return null;

  const result = await pool.query(
    `
    SELECT 
      u.id, 
      u.name, 
      u.email, 
      u.role, 
      u.created_at,
      s.current_branch_id
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > NOW()
    `,
    [tokenHash]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  const userId = row.id;
  const currentBranchId = row.current_branch_id;
  
  // Get accessible branches
  const accessibleBranches = await getUserBranches(userId);
  
  // Get current branch details
  const currentBranch = currentBranchId 
    ? await getBranchById(currentBranchId)
    : null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    accessibleBranches,
    currentBranch
  };
};
```

#### 4.3 Add Branch Switching Function

```typescript
export const setCurrentBranch = async (
  branchId: number | null
): Promise<boolean> => {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  if (!token) return false;

  const tokenHash = hashToken(token);
  
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const session = store.sessions.find((s) => s.tokenHash === tokenHash);
    if (session) {
      // Note: In-memory store doesn't support current_branch_id yet
      // This is just for local dev - production uses PostgreSQL
      return true;
    }
    return false;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return false;

  // Verify user has access to this branch
  if (branchId !== null) {
    const result = await pool.query(
      `
      SELECT 1 FROM user_sessions s
      JOIN user_branches ub ON ub.user_id = s.user_id
      WHERE s.token_hash = $1 AND ub.branch_id = $2
      `,
      [tokenHash, branchId]
    );
    
    if (result.rows.length === 0) {
      return false; // User doesn't have access to this branch
    }
  }

  await pool.query(
    `UPDATE user_sessions SET current_branch_id = $1 WHERE token_hash = $2`,
    [branchId, tokenHash]
  );

  return true;
};
```

#### 4.4 Update createSession to Set Default Branch

```typescript
export const createSession = async (userId: number): Promise<string> => {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  if (!hasPostgres()) {
    const store = getMemoryStore();
    store.sessions.push({
      id: store.nextSessionId++,
      userId,
      tokenHash,
      expiresAt
    });
    return token;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) throw new Error("Database not available");

  // Get user's first accessible branch as default
  const branches = await getUserBranches(userId);
  const defaultBranchId = branches.length > 0 ? branches[0].id : null;

  await pool.query(
    `INSERT INTO user_sessions (user_id, token_hash, expires_at, current_branch_id) 
     VALUES ($1, $2, $3, $4)`,
    [userId, tokenHash, expiresAt, defaultBranchId]
  );

  return token;
};
```

---

### Phase 5: API Routes - Branch Switch (30 mins)

**File: `/app/api/user/switch-branch/route.ts` (NEW)**

```typescript
import { NextResponse } from "next/server";
import { getCurrentUser, setCurrentBranch } from "@/lib/auth";

export const POST = async (req: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await req.json();
  const branchId = body.branchId === null ? null : Number(body.branchId);
  
  // Validate branchId if not null
  if (branchId !== null) {
    if (isNaN(branchId)) {
      return NextResponse.json({ error: "Invalid branch ID" }, { status: 400 });
    }
    
    // Check if user has access (super_admin bypasses this)
    if (user.role !== 'super_admin') {
      const hasAccess = user.accessibleBranches?.some(b => b.id === branchId);
      if (!hasAccess) {
        return NextResponse.json({ error: "No access to this branch" }, { status: 403 });
      }
    }
  }

  const success = await setCurrentBranch(branchId);
  
  if (!success) {
    return NextResponse.json({ error: "Failed to switch branch" }, { status: 500 });
  }

  return NextResponse.json({ success: true });
};
```

---

### Phase 6: API Routes - List Branches (30 mins)

**File: `/app/api/branches/route.ts` (NEW)**

```typescript
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listBranches } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Super admin sees all branches
  if (user.role === 'super_admin') {
    const allBranches = await listBranches();
    return NextResponse.json({ data: allBranches });
  }

  // Other users see their accessible branches
  return NextResponse.json({ data: user.accessibleBranches || [] });
};
```

---

### Phase 7: Update All API Routes (4-5 hours)

For **each API route** that queries data (leads, users, schools, etc.):

#### Pattern:

```typescript
import { getCurrentUser } from "@/lib/auth";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Get current branch from user session
  const currentBranchId = user.currentBranch?.id;
  
  // For super admin with no branch selected = "All Branches" mode
  const isAllBranchesMode = user.role === 'super_admin' && !currentBranchId;
  
  // Build filters
  const filters = {
    // Add branch filtering unless in "all branches" mode
    branchId: isAllBranchesMode ? undefined : currentBranchId,
    // ... other filters
  };
  
  const data = await listLeads(filters);
  return NextResponse.json({ data });
};
```

#### Files to Update:
- `/app/api/leads/route.ts`
- `/app/api/leads/[id]/route.ts`
- `/app/api/leads/[id]/interactions/route.ts`
- `/app/api/users/route.ts`
- `/app/api/users/[id]/route.ts`
- `/app/api/schools/route.ts`
- `/app/api/reports/eod/route.ts`
- `/app/api/reports/eod/raw/route.ts`
- `/app/api/reports/delayed-followups/summary/route.ts`
- `/app/api/reports/delayed-followups/detail/route.ts`
- `/app/api/leads/assignments/route.ts`
- `/app/api/call-lists/route.ts`
- `/app/api/call-lists/[id]/route.ts`
- `/app/api/leads/import/route.ts`
- `/app/api/leads/stats/route.ts`

---

### Phase 8: Branch Selector Component (1-2 hours)

**File: `/app/components/branch-selector.tsx` (NEW)**

```typescript
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Branch } from '@/lib/types';

type BranchSelectorProps = {
  branches: Branch[];
  currentBranch: Branch | null;
  isSuperAdmin: boolean;
};

export const BranchSelector = ({ 
  branches, 
  currentBranch,
  isSuperAdmin 
}: BranchSelectorProps) => {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  const handleBranchChange = async (branchId: number | null) => {
    setSwitching(true);
    
    try {
      const response = await fetch('/api/user/switch-branch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId })
      });
      
      if (response.ok) {
        // Refresh the page to reload data with new branch
        router.refresh();
      } else {
        alert('Failed to switch branch');
      }
    } catch (error) {
      alert('Error switching branch');
    } finally {
      setSwitching(false);
    }
  };

  if (branches.length === 0) {
    return null;
  }

  return (
    <div style={{ minWidth: 200 }}>
      <select
        value={currentBranch?.id || ''}
        onChange={(e) => {
          const value = e.target.value;
          handleBranchChange(value === '' ? null : Number(value));
        }}
        disabled={switching}
        style={{
          padding: '8px 12px',
          borderRadius: 8,
          border: '1px solid #e5e7eb',
          background: '#fff',
          fontSize: 14,
          fontWeight: 500,
          cursor: 'pointer',
          width: '100%'
        }}
      >
        {isSuperAdmin && (
          <option value="">📊 All Branches</option>
        )}
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
    </div>
  );
};
```

---

### Phase 9: Update Page Headers (2-3 hours)

For **each page**, update the header to include branch selector:

#### Pattern:

```typescript
import { BranchSelector } from '@/app/components/branch-selector';

// In component:
{currentUser && (
  <div className="portal-topbar">
    <div className="portal-logo">
      <div className="portal-title">Lead Management</div>
      <div className="portal-subtitle">
        {currentUser.currentBranch?.name || 'All Branches'}
      </div>
    </div>
    
    <div className="portal-topnav">
      {/* Branch Selector */}
      <BranchSelector
        branches={currentUser.accessibleBranches || []}
        currentBranch={currentUser.currentBranch || null}
        isSuperAdmin={currentUser.role === 'super_admin'}
      />
      
      {/* Rest of navigation */}
      <Link href="/leads">Leads</Link>
      {/* ... */}
    </div>
  </div>
)}
```

#### Pages to Update:
- `/app/leads/page.tsx`
- `/app/leads/[id]/page.tsx`
- `/app/users/page.tsx`
- `/app/users/[id]/page.tsx`
- `/app/reports/eod/page.tsx`
- `/app/reports/delayed-followups/page.tsx`
- `/app/admin/sql/page.tsx`
- `/app/assignments/page.tsx`
- All other pages with navigation

---

### Phase 10: Handle Branch Creation (1 hour)

**When creating new data (leads, schools, users):**

```typescript
// Assign to current branch
const user = await getCurrentUser();
const branchId = user.currentBranch?.id;

if (!branchId) {
  return NextResponse.json(
    { error: "No branch selected" }, 
    { status: 400 }
  );
}

await createLead({
  ...leadData,
  branchId
});
```

---

## Testing Checklist

### Test User with Single Branch Access
- [ ] User logs in
- [ ] Sees only their assigned branch in dropdown
- [ ] Cannot switch to "All Branches"
- [ ] Only sees data from their branch
- [ ] Cannot create data without branch selected

### Test User with Multiple Branch Access
- [ ] User logs in
- [ ] Sees all their accessible branches in dropdown
- [ ] Can switch between branches
- [ ] Data updates when switching branches
- [ ] Cannot see data from branches they don't have access to

### Test Super Admin
- [ ] User logs in
- [ ] Sees all branches in dropdown
- [ ] Has "All Branches" option
- [ ] Selecting "All Branches" shows cross-branch data
- [ ] Can switch to specific branch
- [ ] Can create data in any branch

### Test Branch Isolation
- [ ] Lead in Branch A not visible in Branch B
- [ ] Users in Branch A not visible in Branch B
- [ ] Schools in Branch A not visible in Branch B
- [ ] Reports show only current branch data

---

## Managing User-Branch Access

### Grant Access to Branch
```sql
INSERT INTO user_branches (user_id, branch_id)
VALUES (
  (SELECT id FROM users WHERE email = 'user@example.com'),
  (SELECT id FROM branches WHERE code = 'north')
);
```

### Revoke Access to Branch
```sql
DELETE FROM user_branches
WHERE user_id = (SELECT id FROM users WHERE email = 'user@example.com')
  AND branch_id = (SELECT id FROM branches WHERE code = 'north');
```

### Grant Access to Multiple Branches
```sql
INSERT INTO user_branches (user_id, branch_id)
SELECT 
  (SELECT id FROM users WHERE email = 'user@example.com'),
  b.id
FROM branches b
WHERE b.code IN ('north', 'south', 'east')
ON CONFLICT DO NOTHING;
```

### View User Access
```sql
SELECT 
  u.name,
  u.email,
  u.role,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
WHERE u.email = 'user@example.com'
GROUP BY u.id, u.name, u.email, u.role;
```

---

## Advantages of This Approach

✅ **Minimal Code Changes** - No routing restructure needed
✅ **Flexible Access** - Users can access 1-25 branches
✅ **Clear UI** - Dropdown shows available branches
✅ **Session-Based** - Persists across page loads
✅ **Authorization** - Enforced at database/API level
✅ **Super Admin** - Can view all branches or specific branch
✅ **Clean URLs** - No branch codes in URL

---

## Estimated Timeline

- **Phase 1**: Database Migration - 30 mins
- **Phase 2**: Type Definitions - 30 mins
- **Phase 3**: Database Layer - 3-4 hours
- **Phase 4**: Session Management - 2-3 hours
- **Phase 5**: Branch Switch API - 30 mins
- **Phase 6**: Branches API - 30 mins
- **Phase 7**: Update API Routes - 4-5 hours
- **Phase 8**: Branch Selector Component - 1-2 hours
- **Phase 9**: Update Page Headers - 2-3 hours
- **Phase 10**: Handle Data Creation - 1 hour

**Total: 15-19 hours** (2-3 work days)

---

## Next Steps

1. Review branch codes and names
2. Run `BRANCH_MIGRATION_V2.sql`
3. Start with Phase 2 (types)
4. Work through phases sequentially
5. Test after each phase

Ready to begin when you confirm!
