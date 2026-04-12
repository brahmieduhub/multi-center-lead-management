# Branch Migration Summary

## Your Configuration

### Branches
1. **Suncity** (code: `suncity`) - Default branch
2. **Shaikpet** (code: `shaikpet`)
3. **Madhapur** (code: `madhapur`)

### Migration Actions

#### 1. Database Structure
- ✅ Creates `branches` table with 3 branches
- ✅ Creates `user_branches` junction table (many-to-many)
- ✅ Adds `branch_id` to: leads, schools, call_lists
- ✅ Adds `current_branch_id` to user_sessions

#### 2. Existing Data Migration
- ✅ All existing leads → assigned to **Suncity**
- ✅ All existing schools → assigned to **Suncity**
- ✅ All existing call_lists → assigned to **Suncity**
- ✅ All existing users → granted access to **Suncity**

#### 3. User Role Updates
- ✅ All users with `role = 'admin'` → converted to `role = 'branch_admin'`
- ✅ All branch_admins → granted access to **Suncity** (default branch only)
- ✅ Can manually promote branch_admins to super_admin later (see utility queries)

## After Migration

### Branch Admins (formerly admin role) Will See:
```
Branch Selector Dropdown:
┌────────────────────────┐
│ Suncity                │ ← Only Suncity by default
└────────────────────────┘

Can be granted access to more branches later.
```

### Super Admins (after manual promotion) Will See:
```
Branch Selector Dropdown:
┌────────────────────────┐
│ 📊 All Branches        │ ← Cross-branch reporting
│ Suncity                │
│ Shaikpet               │
│ Madhapur               │
└────────────────────────┘
```

### Regular Staff Will See:
```
Branch Selector Dropdown:
┌────────────────────────┐
│ Suncity                │ ← Only their assigned branch(es)
└────────────────────────┘
```

## How to Promote User to Super Admin

After migration, all admins become **branch_admin** for Suncity. To promote someone to **super_admin**:

```sql
-- Step 1: Update role to super_admin
UPDATE users 
SET role = 'super_admin' 
WHERE email = 'admin@brahmieduhub.in';

-- Step 2: Grant access to all branches
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'admin@brahmieduhub.in'
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Verify:
SELECT 
  u.name,
  u.role,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as accessible_branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
WHERE u.email = 'admin@brahmieduhub.in'
GROUP BY u.id, u.name, u.role;
```

## Quick Start Commands

### 1. Run Migration
```bash
# Copy the entire BRANCH_MIGRATION_V2.sql file
# Go to /admin/sql in your app
# Paste and run the SQL
```

### 2. Verify Migration
```sql
-- Check branches created (should show 3: Madhapur, Shaikpet, Suncity)
SELECT * FROM branches ORDER BY name;

-- Check who has access to what (all users should have Suncity only)
SELECT 
  u.name,
  u.email,
  u.role,
  COUNT(ub.branch_id) as branch_count,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
GROUP BY u.id, u.name, u.email, u.role
ORDER BY u.role DESC, u.name;
```

### 3. Promote User to Super Admin (IMPORTANT)
```sql
-- Promote admin@brahmieduhub.in to super_admin with all branch access
UPDATE users 
SET role = 'super_admin' 
WHERE email = 'admin@brahmieduhub.in';

INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'admin@brahmieduhub.in'
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Verify super_admin has all branches:
SELECT 
  u.name,
  u.role,
  STRING_AGG(b.name, ', ') as branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
WHERE u.email = 'admin@brahmieduhub.in'
GROUP BY u.id, u.name, u.role;
```

### 4. Grant Staff Access to Specific Branches
```sql
-- Example: Give Ramya access to Shaikpet branch only
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'ramya@example.com'
  AND b.code = 'shaikpet'
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Example: Give Priya access to both Shaikpet and Madhapur
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'priya@example.com'
  AND b.code IN ('shaikpet', 'madhapur')
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

### 5. Add More Branches Later (Optional)
```sql
-- Add new branch (e.g., Kukatpally)
INSERT INTO branches (code, name) VALUES ('kukatpally', 'Kukatpally');

-- Grant super_admins access to new branch automatically
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.role = 'super_admin'
  AND b.code = 'kukatpally'
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Grant specific branch_admins or staff access as needed
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email IN ('manager@example.com', 'staff@example.com')
  AND b.code = 'kukatpally'
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

## What Happens After Code Implementation

### 1. Login Experience
- **Branch Admin** (default): Logs in → Sees Suncity selected → Full admin capabilities within Suncity → Can be granted access to more branches
- **Super Admin** (after promotion): Logs in → Sees Suncity selected by default → Can switch to any branch or "All Branches" for cross-branch reporting
- **Staff**: Logs in → Sees their assigned branch selected → Can only switch between branches they have access to

### 2. Data Visibility
- Each user only sees data from their currently selected branch
- Super admins can select "All Branches" to see aggregated cross-branch data

### 3. Creating New Data
- Leads created in Suncity → saved to Suncity branch
- Leads created in Shaikpet → saved to Shaikpet branch
- Each branch's data is completely isolated

## User Management Examples

### Scenario 1: Telecaller for Single Branch
```sql
-- Ramya works only at Shaikpet
-- Already has Suncity access (from migration), add Shaikpet:
INSERT INTO user_branches (user_id, branch_id)
VALUES (
  (SELECT id FROM users WHERE email = 'ramya@example.com'),
  (SELECT id FROM branches WHERE code = 'shaikpet')
);

-- Or remove Suncity access if not needed:
DELETE FROM user_branches
WHERE user_id = (SELECT id FROM users WHERE email = 'ramya@example.com')
  AND branch_id = (SELECT id FROM branches WHERE code = 'suncity');
```

### Scenario 2: Branch Manager (Multiple Branches)
```sql
-- Manager oversees Shaikpet and Madhapur
UPDATE users SET role = 'branch_admin' WHERE email = 'manager@example.com';

INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'manager@example.com'
  AND b.code IN ('shaikpet', 'madhapur')
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

### Scenario 3: Regional Manager (All Branches)
```sql
-- Regional manager needs all branches but not super_admin role
UPDATE users SET role = 'branch_admin' WHERE email = 'regional@example.com';

INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'regional@example.com'
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

## Data Distribution Strategy

### Option A: Keep All Existing Data in Suncity (Default)
✅ Already done by migration script
- All current leads stay in Suncity
- New leads distributed to branches as they come in

### Option B: Distribute Existing Leads by School
```sql
-- Example: Move specific schools to different branches
UPDATE leads 
SET branch_id = (SELECT id FROM branches WHERE code = 'shaikpet')
WHERE school_id IN (
  SELECT id FROM schools WHERE name IN ('School A', 'School B')
);

UPDATE leads 
SET branch_id = (SELECT id FROM branches WHERE code = 'madhapur')
WHERE school_id IN (
  SELECT id FROM schools WHERE name IN ('School C', 'School D')
);

-- Don't forget to update the schools themselves:
UPDATE schools
SET branch_id = (SELECT id FROM branches WHERE code = 'shaikpet')
WHERE name IN ('School A', 'School B');

UPDATE schools
SET branch_id = (SELECT id FROM branches WHERE code = 'madhapur')
WHERE name IN ('School C', 'School D');
```

### Option C: Distribute Leads by Date
```sql
-- Example: Recent leads to new branches, old leads stay in Suncity
UPDATE leads 
SET branch_id = (SELECT id FROM branches WHERE code = 'shaikpet')
WHERE created_at >= '2025-01-01' AND created_at < '2025-06-01';

UPDATE leads 
SET branch_id = (SELECT id FROM branches WHERE code = 'madhapur')
WHERE created_at >= '2025-06-01';
```

## Rollback Plan

If something goes wrong, here's how to rollback:

```sql
-- 1. Remove branch references
ALTER TABLE leads DROP COLUMN IF EXISTS branch_id;
ALTER TABLE schools DROP COLUMN IF EXISTS branch_id;
ALTER TABLE call_lists DROP COLUMN IF EXISTS branch_id;
ALTER TABLE user_sessions DROP COLUMN IF EXISTS current_branch_id;

-- 2. Remove junction table
DROP TABLE IF EXISTS user_branches CASCADE;

-- 3. Remove branches table
DROP TABLE IF EXISTS branches CASCADE;

-- 4. Revert user roles (if needed)
UPDATE users SET role = 'admin' WHERE role = 'super_admin';
```

## Next Steps

1. ✅ Review this summary
2. ✅ Run BRANCH_MIGRATION_V2.sql
3. ✅ Verify with the verification queries
4. ✅ Assign staff to appropriate branches
5. 🔄 Proceed with code implementation (15-19 hours)

Ready to run the migration!
