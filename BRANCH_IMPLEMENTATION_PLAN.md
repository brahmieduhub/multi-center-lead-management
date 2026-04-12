# Multi-Branch Implementation Plan

## Overview
Implement multi-branch support with URL-based routing (`/[branch]/...`). Support 20-25 branches with cross-branch reporting for super admins.

## User Role Definitions

### 1. Super Admin (`role = 'super_admin'`)
- **Access**: All branches
- **Capabilities**:
  - Switch between branches via URL or branch selector
  - View cross-branch reports (all branches aggregated)
  - Manage users across all branches
  - Access SQL Console with cross-branch queries

### 2. Branch Admin (`role = 'branch_admin'`)
- **Access**: Single branch (their `branch_id`)
- **Capabilities**:
  - Full admin capabilities within their branch
  - Manage users in their branch
  - View branch-specific reports
  - Access SQL Console (branch-filtered queries)

### 3. Staff (`role = 'staff'`)
- **Access**: Single branch (their `branch_id`)
- **Capabilities**:
  - View/edit assigned leads in their branch
  - Add interactions
  - View profile

## URL Structure

### Current Structure:
```
/leads
/leads/123
/users
/reports/eod
```

### New Structure:
```
/                              # Branch selection / login
/[branch]/leads                # Branch-specific leads
/[branch]/leads/123            # Branch-specific lead detail
/[branch]/users                # Branch-specific users
/[branch]/reports/eod          # Branch-specific EOD report
/all-branches/reports/eod      # Cross-branch report (super admin only)
/all-branches/admin/sql        # Cross-branch SQL console (super admin)
```

## Implementation Phases

---

## Phase 1: Database Migration (30 mins)

### Files to Create:
- ✅ `/BRANCH_MIGRATION.sql` (already created)

### Actions:
1. Run `BRANCH_MIGRATION.sql` in SQL Console
2. Verify all tables have `branch_id`
3. Add your actual branch codes and names

---

## Phase 2: Type Definitions (1 hour)

### File: `/lib/types.ts`

**Changes needed:**

1. Add Branch type:
```typescript
export type Branch = {
  id: number;
  code: string;
  name: string;
  createdAt: string;
};
```

2. Update User type:
```typescript
export type User = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branchId: number;
  branchCode?: string;
  branchName?: string;
  createdAt: string;
};
```

3. Update UserRole:
```typescript
export type UserRole = "super_admin" | "branch_admin" | "staff";
```

4. Add to Lead, School types:
```typescript
branchId: number;
branchCode?: string;
branchName?: string;
```

---

## Phase 3: Database Layer (2-3 hours)

### File: `/lib/db.ts`

**Changes needed:**

1. Add branch CRUD functions:
```typescript
export const listBranches = async (): Promise<Branch[]>
export const getBranchByCode = async (code: string): Promise<Branch | null>
export const getBranchById = async (id: number): Promise<Branch | null>
```

2. Update all filter types to include `branchId`:
```typescript
type LeadFilters = {
  branchId?: number;
  branchIds?: number[]; // For super admin cross-branch queries
  // ... existing fields
};
```

3. Update all `list*` functions to filter by branch:
- `listLeads()`
- `listUsers()`
- `listSchools()`
- `countLeads()`
- etc.

4. Add JOIN to include branch info in results:
```sql
LEFT JOIN branches ON branches.id = leads.branch_id
```

5. Update `mapRow` functions to include branch data

---

## Phase 4: Authentication & Authorization (2 hours)

### File: `/lib/auth.ts`

**Changes needed:**

1. Update `getCurrentUser()` to include branch info:
```typescript
export const getCurrentUser = async (): Promise<User | null> => {
  // ... existing session logic
  
  // Join with branches table to get branch_code and branch_name
  const query = `
    SELECT u.*, b.code as branch_code, b.name as branch_name
    FROM users u
    LEFT JOIN branches b ON b.id = u.branch_id
    WHERE u.id = $1
  `;
  // ...
}
```

2. Add authorization helpers:
```typescript
export const canAccessBranch = (user: User, branchCode: string): boolean => {
  if (user.role === 'super_admin') return true;
  return user.branchCode === branchCode;
}

export const canAccessAllBranches = (user: User): boolean => {
  return user.role === 'super_admin';
}
```

---

## Phase 5: Middleware (1 hour)

### File: `/middleware.ts` (create new)

```typescript
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  
  // Skip API routes, static files
  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/images')
  ) {
    return NextResponse.next();
  }
  
  // Root path - allow (branch selection page)
  if (pathname === '/') {
    return NextResponse.next();
  }
  
  // Extract branch code from URL
  const branchMatch = pathname.match(/^\/([^\/]+)/);
  const segment = branchMatch?.[1];
  
  // Allow 'all-branches' for super admin
  if (segment === 'all-branches') {
    return NextResponse.next();
  }
  
  // Validate branch code exists
  if (segment) {
    // Store branch in header for API routes to access
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-branch-code', segment);
    
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }
  
  // No branch code - redirect to home
  return NextResponse.redirect(new URL('/', request.url));
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
```

---

## Phase 6: Routing Restructure (4-6 hours)

### Current Structure:
```
/app
  /leads
    /[id]
      page.tsx
    page.tsx
  /users
    /[id]
      page.tsx
    page.tsx
  ...
```

### New Structure:
```
/app
  /page.tsx                     # Branch selection / login
  /[branch]                     # Dynamic branch segment
    /leads
      /[id]
        page.tsx
      page.tsx
    /users
      /[id]
        page.tsx
      page.tsx
    /reports
      /eod
        page.tsx
      /delayed-followups
        page.tsx
    /admin
      /sql
        page.tsx
    /assignments
      page.tsx
    /profile
      page.tsx
  /all-branches                 # Super admin cross-branch views
    /reports
      /eod
        page.tsx
    /admin
      /sql
        page.tsx
```

### Actions:
1. Create `/app/[branch]` folder
2. Move all pages into `/app/[branch]/`
3. Keep `/app/page.tsx` as branch selection
4. Create `/app/all-branches/` for super admin cross-branch views

---

## Phase 7: Branch Context Hook (30 mins)

### File: `/app/[branch]/components/use-branch.ts` (create new)

```typescript
'use client';

import { useParams } from 'next/navigation';

export const useBranch = () => {
  const params = useParams();
  return {
    branchCode: params.branch as string,
    isAllBranches: params.branch === 'all-branches'
  };
};
```

---

## Phase 8: Update All Pages (6-8 hours)

### For each page file:

1. **Import branch hook:**
```typescript
import { useBranch } from '../components/use-branch';
```

2. **Use branch in component:**
```typescript
const { branchCode, isAllBranches } = useBranch();
```

3. **Update all `<Link>` components:**
```typescript
// Before:
<Link href="/leads">Leads</Link>

// After:
<Link href={`/${branchCode}/leads`}>Leads</Link>
```

4. **Update API calls to include branch:**
```typescript
// Pass branch in query param or let middleware handle it
const response = await fetch(`/api/leads?branch=${branchCode}`);
```

5. **Add branch authorization check:**
```typescript
useEffect(() => {
  if (!currentUser) return;
  
  // Check if user can access this branch
  if (currentUser.role !== 'super_admin' && currentUser.branchCode !== branchCode) {
    router.push('/'); // Redirect to branch selection
  }
}, [currentUser, branchCode]);
```

### Files to update:
- `/app/[branch]/leads/page.tsx`
- `/app/[branch]/leads/[id]/page.tsx`
- `/app/[branch]/users/page.tsx`
- `/app/[branch]/users/[id]/page.tsx`
- `/app/[branch]/reports/eod/page.tsx`
- `/app/[branch]/reports/delayed-followups/page.tsx`
- `/app/[branch]/admin/sql/page.tsx`
- `/app/[branch]/assignments/page.tsx`
- `/app/[branch]/profile/page.tsx`
- `/app/[branch]/call-lists/page.tsx`
- `/app/[branch]/call-lists/my/page.tsx`

---

## Phase 9: Update API Routes (4-5 hours)

### For each API route:

1. **Extract branch from request:**
```typescript
const branchCode = request.headers.get('x-branch-code') || 
                   new URL(request.url).searchParams.get('branch');
```

2. **Get branch ID:**
```typescript
const branch = branchCode ? await getBranchByCode(branchCode) : null;
if (!branch && branchCode !== 'all-branches') {
  return NextResponse.json({ error: 'Invalid branch' }, { status: 400 });
}
```

3. **Add branch filtering to queries:**
```typescript
// For specific branch
const filters = {
  branchId: branch?.id,
  // ... other filters
};

// For super admin cross-branch (all-branches)
const filters = user.role === 'super_admin' && branchCode === 'all-branches'
  ? { /* no branch filter */ }
  : { branchId: branch?.id, /* ... */ };
```

4. **Enforce authorization:**
```typescript
// Check if user can access this branch
if (user.role !== 'super_admin' && user.branchId !== branch?.id) {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}
```

### API Routes to update:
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
- `/app/api/admin/sql/route.ts` (allow cross-branch for super admin)
- `/app/api/leads/assignments/route.ts`
- `/app/api/call-lists/route.ts`

---

## Phase 10: Branch Selection Page (2 hours)

### File: `/app/page.tsx`

Replace with branch selection interface:

```typescript
'use client';

import { useAuth } from './components/use-auth';
import { AuthCard } from './components/auth-card';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Branch = {
  id: number;
  code: string;
  name: string;
};

export default function HomePage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const router = useRouter();
  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    if (!currentUser) return;

    // Auto-redirect if user has a single branch
    if (currentUser.role !== 'super_admin' && currentUser.branchCode) {
      router.push(`/${currentUser.branchCode}/leads`);
      return;
    }

    // Load branches for super admin
    if (currentUser.role === 'super_admin') {
      loadBranches();
    }
  }, [currentUser]);

  const loadBranches = async () => {
    const response = await fetch('/api/branches');
    if (response.ok) {
      const payload = await response.json();
      setBranches(payload.data || []);
    }
  };

  if (!currentUser) {
    return (
      <div className="portal-page">
        <main>
          <h1>Lead Management System</h1>
          <AuthCard auth={auth} />
        </main>
      </div>
    );
  }

  if (currentUser.role === 'super_admin') {
    return (
      <div className="portal-page">
        <div className="portal-topbar">
          <div className="portal-logo">
            <div className="portal-title">Select Branch</div>
          </div>
          <button className="secondary" onClick={auth.handleLogout}>
            Logout
          </button>
        </div>
        <main>
          <div className="card">
            <h2>Welcome, {currentUser.name}</h2>
            <p className="muted">Select a branch to manage:</p>
            
            <div className="grid grid-2" style={{ marginTop: 24, gap: 16 }}>
              {branches.map((branch) => (
                <Link
                  key={branch.id}
                  href={`/${branch.code}/leads`}
                  className="card soft"
                  style={{ textDecoration: 'none', padding: 20 }}
                >
                  <h3 style={{ margin: 0 }}>{branch.name}</h3>
                  <p className="muted" style={{ marginTop: 4 }}>
                    {branch.code}
                  </p>
                </Link>
              ))}
              
              <Link
                href="/all-branches/reports/eod"
                className="card soft"
                style={{ 
                  textDecoration: 'none', 
                  padding: 20,
                  background: '#f0f9ff',
                  border: '2px solid #3b82f6'
                }}
              >
                <h3 style={{ margin: 0, color: '#3b82f6' }}>
                  📊 All Branches
                </h3>
                <p className="muted" style={{ marginTop: 4 }}>
                  Cross-branch reporting
                </p>
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return <div>Redirecting...</div>;
}
```

---

## Phase 11: Branch Indicator & Switcher (1-2 hours)

### Add to all page headers:

```typescript
{currentUser && (
  <div className="portal-topbar">
    <div className="portal-logo">
      <div className="portal-title">
        {branchName || 'All Branches'}
      </div>
      <div className="portal-subtitle">
        {currentUser.role === 'super_admin' ? (
          <Link href="/" style={{ color: 'inherit', textDecoration: 'underline' }}>
            Switch Branch
          </Link>
        ) : (
          branchCode
        )}
      </div>
    </div>
    {/* ... rest of nav */}
  </div>
)}
```

---

## Phase 12: API to List Branches (30 mins)

### File: `/app/api/branches/route.ts` (create new)

```typescript
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listBranches } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Only super_admin can list all branches
  if (user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const branches = await listBranches();
  return NextResponse.json({ data: branches });
};
```

---

## Phase 13: Cross-Branch Reports (2-3 hours)

### Super Admin Cross-Branch Views:

1. **EOD Report** - `/app/all-branches/reports/eod/page.tsx`
   - Show aggregated data across all branches
   - Add branch filter dropdown
   - Show branch column in results

2. **SQL Console** - `/app/all-branches/admin/sql/page.tsx`
   - No branch filtering in queries
   - User can query across all branches
   - Results show branch_id/branch_name

3. **Delayed Follow-ups** - `/app/all-branches/reports/delayed-followups/page.tsx`
   - Show all branches' delayed leads
   - Add branch column

---

## Testing Checklist

### Test as Super Admin:
- [ ] Can select any branch from branch selection page
- [ ] Can access `/all-branches/` routes
- [ ] Can view cross-branch reports
- [ ] Can switch branches via "Switch Branch" link
- [ ] SQL Console queries work across all branches

### Test as Branch Admin:
- [ ] Auto-redirects to their branch after login
- [ ] Cannot access other branch URLs (403 or redirect)
- [ ] Can manage users in their branch only
- [ ] Can view branch-specific reports
- [ ] SQL Console queries are branch-filtered

### Test as Staff:
- [ ] Auto-redirects to their branch after login
- [ ] Cannot access other branch URLs
- [ ] Can only see leads in their branch
- [ ] All interactions saved to correct branch

### Test Lead Duplication:
- [ ] Same lead name can exist in multiple branches
- [ ] Each branch sees only their own leads
- [ ] Cross-branch reports show duplicates with branch indicators

---

## Migration Strategy for Existing Data

### Option 1: Keep All Data in Main Branch
```sql
-- All existing data assigned to 'main' branch
-- Already done in BRANCH_MIGRATION.sql
```

### Option 2: Distribute Existing Leads Across Branches
```sql
-- Example: Distribute by school
UPDATE leads 
SET branch_id = (SELECT id FROM branches WHERE code = 'north') 
WHERE school_id IN (1, 2, 3);

UPDATE leads 
SET branch_id = (SELECT id FROM branches WHERE code = 'south') 
WHERE school_id IN (4, 5, 6);
```

---

## Rollback Plan

If something goes wrong:

1. **Database Rollback:**
```sql
-- Remove branch columns
ALTER TABLE users DROP COLUMN IF EXISTS branch_id;
ALTER TABLE leads DROP COLUMN IF EXISTS branch_id;
ALTER TABLE schools DROP COLUMN IF EXISTS branch_id;
DROP TABLE IF EXISTS branches CASCADE;
```

2. **Code Rollback:**
```bash
git revert <commit-hash>
git push origin main
```

---

## Performance Considerations

### Indexes Added (already in migration):
```sql
CREATE INDEX idx_users_branch_id ON users(branch_id);
CREATE INDEX idx_leads_branch_id ON leads(branch_id);
CREATE INDEX idx_schools_branch_id ON schools(branch_id);
```

### Query Performance:
- Branch filtering adds one more WHERE clause
- With indexes, performance impact is minimal
- For 20-25 branches with balanced data: negligible impact

---

## Estimated Total Time

- **Phase 1**: Database Migration - 30 mins
- **Phase 2**: Type Definitions - 1 hour
- **Phase 3**: Database Layer - 2-3 hours
- **Phase 4**: Auth & Authorization - 2 hours
- **Phase 5**: Middleware - 1 hour
- **Phase 6**: Routing Restructure - 4-6 hours
- **Phase 7**: Branch Context Hook - 30 mins
- **Phase 8**: Update All Pages - 6-8 hours
- **Phase 9**: Update API Routes - 4-5 hours
- **Phase 10**: Branch Selection Page - 2 hours
- **Phase 11**: Branch Indicator - 1-2 hours
- **Phase 12**: Branches API - 30 mins
- **Phase 13**: Cross-Branch Reports - 2-3 hours

**Total: 27-34 hours** (3-4 full work days)

---

## Next Steps

1. Review this plan
2. Decide on branch codes and names
3. Run database migration
4. Start with Phase 2 (types) and work sequentially

Ready to begin implementation when you confirm!
