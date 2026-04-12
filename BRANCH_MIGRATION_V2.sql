-- Multi-Branch Database Migration (Many-to-Many Model)
-- Users can access multiple branches, select active branch via UI

-- Step 1: Create branches table
CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Step 2: Create user_branches junction table (many-to-many)
CREATE TABLE IF NOT EXISTS user_branches (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, branch_id)
);

-- Step 3: Insert initial branches
INSERT INTO branches (code, name) VALUES
  ('suncity', 'Suncity'),
  ('shaikpet', 'Shaikpet'),
  ('madhapur', 'Madhapur')
ON CONFLICT (code) DO NOTHING;

-- Step 4: Add branch_id to data tables
ALTER TABLE leads ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
ALTER TABLE call_lists ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);

-- Step 5: Update user roles
-- Valid roles: 'super_admin' (all branches), 'branch_admin' (multiple branches), 'staff' (one or more branches)

-- Step 6: Set default branch for existing data (assign to 'suncity')
UPDATE leads SET branch_id = (SELECT id FROM branches WHERE code = 'suncity' LIMIT 1) WHERE branch_id IS NULL;
UPDATE schools SET branch_id = (SELECT id FROM branches WHERE code = 'suncity' LIMIT 1) WHERE branch_id IS NULL;
UPDATE call_lists SET branch_id = (SELECT id FROM branches WHERE code = 'suncity' LIMIT 1) WHERE branch_id IS NULL;

-- Step 7: Assign existing users to 'suncity' branch (default branch)
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE b.code = 'suncity'
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- Step 8: Make branch_id NOT NULL in data tables
ALTER TABLE leads ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE schools ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE call_lists ALTER COLUMN branch_id SET NOT NULL;

-- Step 9: Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_branches_user_id ON user_branches(user_id);
CREATE INDEX IF NOT EXISTS idx_user_branches_branch_id ON user_branches(branch_id);
CREATE INDEX IF NOT EXISTS idx_leads_branch_id ON leads(branch_id);
CREATE INDEX IF NOT EXISTS idx_schools_branch_id ON schools(branch_id);
CREATE INDEX IF NOT EXISTS idx_call_lists_branch_id ON call_lists(branch_id);

-- Step 10: Add current_branch_id to user_sessions for session management
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS current_branch_id INTEGER REFERENCES branches(id);

-- Step 11: Convert all existing admins to branch_admin for Suncity
UPDATE users 
SET role = 'branch_admin' 
WHERE role = 'admin';

-- Step 12: All branch_admins already have Suncity access from Step 7
-- (No additional grants needed since Step 7 gave all users Suncity access)

-- Step 13: Verification queries
SELECT 'Branches' as table_name, COUNT(*) as count FROM branches
UNION ALL
SELECT 'User-Branch Mappings' as table_name, COUNT(*) as count FROM user_branches
UNION ALL
SELECT 'Leads with branch' as table_name, COUNT(*) as count FROM leads WHERE branch_id IS NOT NULL
UNION ALL
SELECT 'Schools with branch' as table_name, COUNT(*) as count FROM schools WHERE branch_id IS NOT NULL;

-- Step 14: View user branch access
SELECT 
  u.name as user_name,
  u.email,
  u.role,
  COUNT(ub.branch_id) as accessible_branches,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
GROUP BY u.id, u.name, u.email, u.role
ORDER BY u.role, u.name;

-- ============================================================
-- UTILITY QUERIES - Use these to manage users and access
-- ============================================================

-- Utility 1: Promote user to super_admin (full system access)
/*
UPDATE users 
SET role = 'super_admin' 
WHERE email = 'admin@brahmieduhub.in';

-- Then grant access to all branches:
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'admin@brahmieduhub.in'
ON CONFLICT (user_id, branch_id) DO NOTHING;
*/

-- Utility 2: Grant branch_admin access to additional branches
/*
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'admin@example.com'
  AND b.code IN ('shaikpet', 'madhapur')
ON CONFLICT (user_id, branch_id) DO NOTHING;
*/

-- Utility 3: Grant staff access to specific branches
/*
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'staff@example.com'
  AND b.code IN ('shaikpet', 'madhapur')
ON CONFLICT (user_id, branch_id) DO NOTHING;
*/

-- Utility 4: Revoke user access to a branch
/*
DELETE FROM user_branches
WHERE user_id = (SELECT id FROM users WHERE email = 'staff@example.com')
  AND branch_id = (SELECT id FROM branches WHERE code = 'shaikpet');
*/

-- Utility 5: Grant user access to all branches (without changing role)
/*
INSERT INTO user_branches (user_id, branch_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN branches b
WHERE u.email = 'manager@example.com'
ON CONFLICT (user_id, branch_id) DO NOTHING;
*/

-- Utility 6: View all users and their branch access
/*
SELECT 
  u.id,
  u.name,
  u.email,
  u.role,
  COUNT(ub.branch_id) as branch_count,
  STRING_AGG(b.name, ', ' ORDER BY b.name) as accessible_branches
FROM users u
LEFT JOIN user_branches ub ON u.id = ub.user_id
LEFT JOIN branches b ON b.id = ub.branch_id
GROUP BY u.id, u.name, u.email, u.role
ORDER BY u.role, u.name;
*/
