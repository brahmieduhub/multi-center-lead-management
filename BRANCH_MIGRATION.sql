-- Multi-Branch Database Migration
-- Run this in SQL Console or directly on database

-- Step 1: Create branches table
CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Step 2: Insert initial branches (modify as needed)
INSERT INTO branches (code, name) VALUES
  ('main', 'Main Branch'),
  ('north', 'North Branch'),
  ('south', 'South Branch'),
  ('east', 'East Branch'),
  ('west', 'West Branch')
ON CONFLICT (code) DO NOTHING;

-- Step 3: Add branch_id to existing tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
ALTER TABLE call_lists ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);

-- Step 4: Update user role column to support branch_admin and super_admin
-- (role column already exists, just documenting valid values)
-- Valid roles: 'super_admin', 'branch_admin', 'staff'

-- Step 5: Set default branch for existing data (assign to 'main' branch)
UPDATE users SET branch_id = (SELECT id FROM branches WHERE code = 'main' LIMIT 1) WHERE branch_id IS NULL;
UPDATE leads SET branch_id = (SELECT id FROM branches WHERE code = 'main' LIMIT 1) WHERE branch_id IS NULL;
UPDATE schools SET branch_id = (SELECT id FROM branches WHERE code = 'main' LIMIT 1) WHERE branch_id IS NULL;
UPDATE call_lists SET branch_id = (SELECT id FROM branches WHERE code = 'main' LIMIT 1) WHERE branch_id IS NULL;

-- Step 6: Make branch_id NOT NULL (after setting defaults)
ALTER TABLE users ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE leads ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE schools ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE call_lists ALTER COLUMN branch_id SET NOT NULL;

-- Step 7: Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_branch_id ON users(branch_id);
CREATE INDEX IF NOT EXISTS idx_leads_branch_id ON leads(branch_id);
CREATE INDEX IF NOT EXISTS idx_schools_branch_id ON schools(branch_id);
CREATE INDEX IF NOT EXISTS idx_call_lists_branch_id ON call_lists(branch_id);

-- Step 8: Create a super admin user (update email/password as needed)
-- First, ensure a super_admin exists or update existing admin
UPDATE users 
SET role = 'super_admin' 
WHERE email = 'admin@brahmieduhub.in';

-- Step 9: Verify migration
SELECT 'Branches' as table_name, COUNT(*) as count FROM branches
UNION ALL
SELECT 'Users with branch' as table_name, COUNT(*) as count FROM users WHERE branch_id IS NOT NULL
UNION ALL
SELECT 'Leads with branch' as table_name, COUNT(*) as count FROM leads WHERE branch_id IS NOT NULL
UNION ALL
SELECT 'Schools with branch' as table_name, COUNT(*) as count FROM schools WHERE branch_id IS NOT NULL;
