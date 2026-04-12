# Multi-Branch Implementation - Quick Start Guide

## 🎯 Your Configuration

### Branches
1. **Suncity** (`suncity`) - Default branch for all existing data
2. **Shaikpet** (`shaikpet`) - New branch
3. **Madhapur** (`madhapur`) - New branch

### User Roles After Migration
- **All existing admins** → `branch_admin` with access to **Suncity only**
- **All existing staff** → `staff` with access to **Suncity only**
- **Super admin** → Must be manually promoted (see Step 3 below)

---

## 🚀 Step-by-Step Migration

### Step 1: Run Migration Script (5 minutes)

1. Go to `/admin/sql` in your app
2. Copy the entire **BRANCH_MIGRATION_V2.sql** file
3. Paste and click "Run query"
4. You should see success messages

### Step 2: Verify Migration (2 minutes)

Run this query to check everything worked:

```sql
-- Should show 3 branches
SELECT * FROM branches ORDER BY name;

-- Should show all users with Suncity access, all with branch_admin or staff role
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

Expected result: All users have `role = 'branch_admin'` or `'staff'` and `branches = 'Suncity'`

### Step 3: Promote Someone to Super Admin (2 minutes)

Choose who should be super admin (can access all branches):

```sql
-- Example: Promote admin@brahmieduhub.in to super_admin
UPDATE users 
SET role = 'super_admin' 
WHERE email = 'admin@brahmieduhub.in';

-- Grant them access to ALL branches
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'admin@brahmieduhub.in'
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Verify they have all 3 branches:
SELECT 
  u.name,
  u.role,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
WHERE u.email = 'admin@brahmieduhub.in'
GROUP BY u.id, u.name, u.role;
```

### Step 4: Assign Staff to Branches (10 minutes)

Now assign your staff to their respective branches:

```sql
-- Example 1: Ramya works at Shaikpet
-- Remove Suncity, add Shaikpet:
DELETE FROM user_branches 
WHERE user_id = (SELECT id FROM users WHERE email = 'ramya@example.com');

INSERT INTO user_branches (user_id, branch_id)
VALUES (
  (SELECT id FROM users WHERE email = 'ramya@example.com'),
  (SELECT id FROM branches WHERE code = 'shaikpet')
);

-- Example 2: Priya works at both Shaikpet and Madhapur
-- Remove Suncity, add both:
DELETE FROM user_branches 
WHERE user_id = (SELECT id FROM users WHERE email = 'priya@example.com');

INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'priya@example.com'
  AND b.code IN ('shaikpet', 'madhapur')
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Example 3: Manager oversees all 3 branches (but not super_admin)
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'manager@example.com'
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

### Step 5: Verify Final Setup (2 minutes)

```sql
-- View complete access map
SELECT 
  u.name,
  u.email,
  u.role,
  COUNT(ub.branch_id) as accessible_branches,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
GROUP BY u.id, u.name, u.email, u.role
ORDER BY 
  CASE u.role 
    WHEN 'super_admin' THEN 1 
    WHEN 'branch_admin' THEN 2 
    ELSE 3 
  END,
  u.name;
```

---

## 📋 What You'll See After Migration

### Before Code Implementation (Just Database):
- ✅ Data separated into branches in database
- ✅ Users assigned to branches
- ❌ UI still shows all data (no branch filtering yet)
- ❌ No branch selector yet

### After Code Implementation (15-19 hours):
- ✅ Branch selector dropdown appears in header
- ✅ Users only see data from selected branch
- ✅ Super admin can switch between branches or view "All Branches"
- ✅ Branch-isolated data operations

---

## 🎯 Expected Results by User Type

### Super Admin (after promotion)
```
Dropdown Shows:
┌────────────────────────┐
│ 📊 All Branches        │ ← See cross-branch data
│ Madhapur               │
│ Shaikpet               │
│ Suncity                │
└────────────────────────┘

Capabilities:
- Switch to any branch
- View/edit data in that branch
- Select "All Branches" for reports
- Access SQL Console across all branches
```

### Branch Admin (default after migration)
```
Dropdown Shows:
┌────────────────────────┐
│ Suncity                │ ← Only Suncity initially
└────────────────────────┘

Capabilities:
- Full admin features within Suncity
- Can be granted access to more branches
- Cannot see "All Branches" option
```

### Staff (can work at multiple branches)
```
Dropdown Shows (Example):
┌────────────────────────┐
│ Shaikpet               │ ← Their assigned branches
│ Madhapur               │
└────────────────────────┘

Capabilities:
- View assigned leads in selected branch
- Add interactions
- Switch between their accessible branches
```

---

## 🔧 Common Management Tasks

### Promote User to Super Admin
```sql
-- 1. Update role
UPDATE users SET role = 'super_admin' WHERE email = 'user@example.com';

-- 2. Grant all branch access
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id FROM users u CROSS JOIN branches b
WHERE u.email = 'user@example.com'
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

### Demote Super Admin to Branch Admin
```sql
-- 1. Update role
UPDATE users SET role = 'branch_admin' WHERE email = 'user@example.com';

-- 2. Keep only specific branch access (or keep all)
-- Optional: Remove access to branches they shouldn't manage
DELETE FROM user_branches
WHERE user_id = (SELECT id FROM users WHERE email = 'user@example.com')
  AND branch_id NOT IN (SELECT id FROM branches WHERE code = 'suncity');
```

### Move Staff to Different Branch
```sql
-- Move Ramya from Suncity to Madhapur
UPDATE user_branches
SET branch_id = (SELECT id FROM branches WHERE code = 'madhapur')
WHERE user_id = (SELECT id FROM users WHERE email = 'ramya@example.com')
  AND branch_id = (SELECT id FROM branches WHERE code = 'suncity');
```

### Grant Staff Access to Multiple Branches
```sql
-- Staff can work at both Shaikpet and Madhapur
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id FROM users u CROSS JOIN branches b
WHERE u.email = 'staff@example.com'
  AND b.code IN ('shaikpet', 'madhapur')
ON CONFLICT (user_id, branch_id) DO NOTHING;
```

### View User's Branch Access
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

## 📊 Implementation Timeline

### Database Migration (DONE)
- ✅ Migration script ready: `BRANCH_MIGRATION_V2.sql`
- ✅ Configured for: Suncity, Shaikpet, Madhapur
- ✅ All admins → branch_admin for Suncity

### Code Implementation (TODO - 15-19 hours)
Follow `BRANCH_SESSION_IMPLEMENTATION.md`:
1. Phase 2: Update types (30 mins)
2. Phase 3: Database layer functions (3-4 hours)
3. Phase 4: Session management (2-3 hours)
4. Phase 5-6: Branch APIs (1 hour)
5. Phase 7: Update API routes (4-5 hours)
6. Phase 8: Branch selector component (1-2 hours)
7. Phase 9: Update page headers (2-3 hours)
8. Phase 10: Data creation handling (1 hour)

---

## ⚠️ Important Notes

1. **All existing data stays in Suncity** - Safe, no data loss
2. **Branch admins can do everything within their branch** - Same powers as before, just scoped
3. **Super admin must be manually created** - Security by design
4. **Staff can work across multiple branches** - Flexible assignment
5. **No UI changes from migration alone** - Need code implementation

---

## ✅ Ready to Run?

**To start the migration:**
1. Review the branch names (Suncity, Shaikpet, Madhapur)
2. Run `BRANCH_MIGRATION_V2.sql` in SQL Console
3. Promote at least one user to super_admin
4. Assign staff to their branches
5. Proceed with code implementation

**Need help with any step?** Just ask!
