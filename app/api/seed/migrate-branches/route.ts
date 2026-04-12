import { NextResponse } from "next/server";
import { Pool } from "@neondatabase/serverless";

const getDatabaseUrl = () => {
  // Check for project-specific Supabase URL first (pooled connection)
  if (process.env.leadmulticenter_POSTGRES_URL) {
    return process.env.leadmulticenter_POSTGRES_URL;
  }
  
  // Fallback to standard DATABASE_URL
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  
  // Fallback: Check for any Supabase/Vercel Postgres pooling URL
  const prefix = Object.keys(process.env).find(key => key.endsWith('_POSTGRES_URL'));
  if (prefix) {
    return process.env[prefix];
  }
  
  return null;
};

export const POST = async () => {
  const databaseUrl = getDatabaseUrl();
  
  if (!databaseUrl) {
    return NextResponse.json(
      { 
        error: "DATABASE_URL not configured",
        detail: "No DATABASE_URL or *_POSTGRES_URL environment variable found",
        env: process.env.NODE_ENV,
        availableKeys: Object.keys(process.env).filter(k => k.includes('POSTGRES')).join(', ')
      },
      { status: 400 }
    );
  }

  let pool: Pool | null = null;
  
  try {
    pool = new Pool({ connectionString: databaseUrl });
    const results: string[] = [];

    // Step 1: Create branches table
    results.push("Creating branches table...");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS branches (
        id SERIAL PRIMARY KEY,
        code VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // Step 2: Create user_branches junction table
    results.push("Creating user_branches table...");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_branches (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(user_id, branch_id)
      );
    `);

    // Step 3: Insert default branches
    results.push("Inserting default branches...");
    await pool.query(`
      INSERT INTO branches (code, name)
      VALUES 
        ('SUNCITY', 'Suncity'),
        ('SHAIKPET', 'Shaikpet'),
        ('MADHAPUR', 'Madhapur')
      ON CONFLICT (code) DO NOTHING;
    `);

    // Step 4: Add branch_id to leads table
    results.push("Adding branch_id to leads table...");
    await pool.query(`
      ALTER TABLE leads 
      ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
    `);

    // Step 5: Set default branch for existing leads
    results.push("Setting default branch for existing leads...");
    await pool.query(`
      UPDATE leads 
      SET branch_id = (SELECT id FROM branches WHERE code = 'SUNCITY' LIMIT 1)
      WHERE branch_id IS NULL;
    `);

    // Step 6: Make branch_id NOT NULL on leads
    await pool.query(`
      ALTER TABLE leads 
      ALTER COLUMN branch_id SET NOT NULL;
    `);

    // Step 7: Add branch_id to schools table
    results.push("Adding branch_id to schools table...");
    await pool.query(`
      ALTER TABLE schools 
      ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
    `);

    // Step 8: Set default branch for existing schools
    results.push("Setting default branch for existing schools...");
    await pool.query(`
      UPDATE schools 
      SET branch_id = (SELECT id FROM branches WHERE code = 'SUNCITY' LIMIT 1)
      WHERE branch_id IS NULL;
    `);

    // Step 9: Add branch_id to call_lists table
    results.push("Adding branch_id to call_lists table...");
    await pool.query(`
      ALTER TABLE call_lists 
      ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
    `);

    // Step 10: Set default branch for existing call_lists
    results.push("Setting default branch for existing call_lists...");
    await pool.query(`
      UPDATE call_lists 
      SET branch_id = (SELECT id FROM branches WHERE code = 'SUNCITY' LIMIT 1)
      WHERE branch_id IS NULL;
    `);

    // Step 11: Add current_branch_id to user_sessions
    results.push("Adding current_branch_id to user_sessions...");
    await pool.query(`
      ALTER TABLE user_sessions 
      ADD COLUMN IF NOT EXISTS current_branch_id INTEGER REFERENCES branches(id);
    `);

    // Step 12: Update user roles from 'admin' to 'branch_admin'
    results.push("Updating user roles...");
    await pool.query(`
      UPDATE users 
      SET role = 'branch_admin' 
      WHERE role = 'admin';
    `);

    // Step 13: Assign all existing users to Suncity branch
    results.push("Assigning all users to Suncity branch...");
    await pool.query(`
      INSERT INTO user_branches (user_id, branch_id)
      SELECT u.id, b.id 
      FROM users u
      CROSS JOIN branches b
      WHERE b.code = 'SUNCITY'
      ON CONFLICT (user_id, branch_id) DO NOTHING;
    `);

    // Step 14: Create indexes
    results.push("Creating indexes...");
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_leads_branch_id ON leads(branch_id);
      CREATE INDEX IF NOT EXISTS idx_schools_branch_id ON schools(branch_id);
      CREATE INDEX IF NOT EXISTS idx_call_lists_branch_id ON call_lists(branch_id);
      CREATE INDEX IF NOT EXISTS idx_user_branches_user_id ON user_branches(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_branches_branch_id ON user_branches(branch_id);
      CREATE INDEX IF NOT EXISTS idx_user_sessions_current_branch ON user_sessions(current_branch_id);
    `);

    results.push("✅ Branch migration completed successfully!");

    // Get summary stats
    const branchCount = await pool.query(`SELECT COUNT(*) FROM branches`);
    const userBranchCount = await pool.query(`SELECT COUNT(*) FROM user_branches`);
    
    results.push(`\nSummary:`);
    results.push(`- Branches created: ${branchCount.rows[0].count}`);
    results.push(`- User-branch assignments: ${userBranchCount.rows[0].count}`);

    if (pool) await pool.end();

    return NextResponse.json({ 
      success: true, 
      results,
      message: results.join('\n')
    });

  } catch (error: any) {
    console.error("Migration error:", error);
    
    if (pool) {
      try {
        await pool.end();
      } catch (e) {
        // Ignore pool close errors
      }
    }
    
    return NextResponse.json(
      { 
        error: error.message || "Migration failed",
        detail: error.detail || error.toString()
      },
      { status: 500 }
    );
  }
};
