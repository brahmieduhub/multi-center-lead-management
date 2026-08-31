import { parse as parseDatabaseUrl, toClientConfig } from "pg-connection-string";
import { Pool, type PoolConfig } from "pg";
import { getDatabaseUrl } from "./database-url";
import {
  getDefaultStatus,
  type Branch,
  type CallList,
  type CallListItem,
  type Interaction,
  type InteractionInput,
  type Lead,
  type LeadInput,
  type LeadStatus,
  type School,
  type User,
  type UserRole
} from "./types";
import {
  computeLeadPriorityScore,
  getResolvedLeadScoring,
  sqlPriorityScoreExpression,
  type LeadSortMode
} from "./lead-scoring";

export type { LeadSortMode };

type StorageMode = "postgres" | "memory";

type MemoryCallList = {
  id: number;
  name: string;
  userId: number;
  createdById: number;
  branchId: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type MemoryCallListItem = {
  id: number;
  callListId: number;
  leadId: number;
  sequence: number;
  status: "pending" | "done";
  completedAt: string | null;
  createdAt: string;
};

type MemoryStore = {
  leads: Lead[];
  deletedLeads: (Lead & { deletedAt: string; deletedBy: number | null })[];
  interactions: Interaction[];
  schools: School[];
  users: UserRecord[];
  sessions: SessionRecord[];
  callLists: MemoryCallList[];
  callListItems: MemoryCallListItem[];
  branches: Branch[];
  userBranches: { userId: number; branchId: number }[];
  nextId: number;
  nextInteractionId: number;
  nextSchoolId: number;
  nextUserId: number;
  nextSessionId: number;
  nextCallListId: number;
  nextCallListItemId: number;
  nextBranchId: number;
};

type UserRecord = User & { passwordHash: string };
type SessionRecord = {
  id: number;
  userId: number;
  tokenHash: string;
  expiresAt: string;
  currentBranchId: number | null;
};

const getMemoryStore = (): MemoryStore => {
  const globalRef = globalThis as typeof globalThis & {
    __leadStore?: MemoryStore;
  };

  if (!globalRef.__leadStore) {
    globalRef.__leadStore = {
      leads: [],
      deletedLeads: [],
      interactions: [],
      schools: [],
      users: [],
      sessions: [],
      callLists: [],
      callListItems: [],
      branches: [],
      userBranches: [],
      nextId: 1,
      nextInteractionId: 1,
      nextSchoolId: 1,
      nextUserId: 1,
      nextSessionId: 1,
      nextCallListId: 1,
      nextCallListItemId: 1,
      nextBranchId: 1,
    };
  }

  // Ensure new fields exist on existing stores
  const store = globalRef.__leadStore;
  if (!store.callLists) store.callLists = [];
  if (!store.callListItems) store.callListItems = [];
  if (!store.deletedLeads) store.deletedLeads = [];
  if (!store.nextCallListId) store.nextCallListId = 1;
  if (!store.nextCallListItemId) store.nextCallListItemId = 1;
  if (!store.branches) store.branches = [];
  if (!store.userBranches) store.userBranches = [];
  if (!store.nextBranchId) store.nextBranchId = 1;

  return globalRef.__leadStore;
};

export const hasPostgres = () => Boolean(getDatabaseUrl());

export const getDatabaseInfo = () => {
  // Return debug info about database connection (without exposing credentials)
  if (process.env.POSTGRES_URL) {
    return {
      source: 'POSTGRES_URL',
      present: true,
      length: process.env.POSTGRES_URL.length
    };
  }

  if (process.env.DATABASE_URL) {
    return {
      source: 'DATABASE_URL',
      present: true,
      length: process.env.DATABASE_URL.length
    };
  }

  return {
    source: 'none',
    present: false,
    length: 0,
    availableVars: Object.keys(process.env).filter(key =>
      key.includes('DATABASE') || key.includes('POSTGRES')
    )
  };
};

/** SSL for remote Postgres. Parsed URLs with sslmode=require set ssl to `{}`, which defaults to verify CA and breaks many hosted DBs. */
const resolvePoolSsl = (
  parsed: ReturnType<typeof parseDatabaseUrl>,
  isLocalhost: boolean
): PoolConfig["ssl"] => {
  if (parsed.ssl === false) return false;
  if (isLocalhost) return false;
  const fromUrl = parsed.ssl;
  if (fromUrl && typeof fromUrl === "object" && !Array.isArray(fromUrl)) {
    return { ...fromUrl, rejectUnauthorized: false } as PoolConfig["ssl"];
  }
  return { rejectUnauthorized: false };
};

export const getPool = (() => {
  let pool: Pool | null = null;
  let lastUrl: string | null = null;
  return () => {
    const databaseUrl = getDatabaseUrl();
    if (!databaseUrl) {
      return null;
    }
    // Recreate pool if URL changed
    if (!pool || databaseUrl !== lastUrl) {
      lastUrl = databaseUrl;
      const parsed = parseDatabaseUrl(databaseUrl);
      const host = (parsed.host ?? "").toLowerCase();
      const isLocalhost =
        host === "localhost" ||
        host === "127.0.0.1" ||
        host === "::1";
      // toClientConfig + explicit ssl: passing connectionString + ssl together lets parse() overwrite ssl in pg (sslmode=require → verify chain).
      const config: PoolConfig = {
        ...toClientConfig(parsed),
        ssl: resolvePoolSsl(parsed, isLocalhost),
      };
      pool = new Pool(config);
      // Add error handler
      pool.on('error', (err) => {
        console.error('[PostgreSQL Pool Error]', err.message);
      });
      console.log('[getPool] Created new pool, SSL:', !isLocalhost);
    }
    return pool;
  };
})();

let ensureTablePromise: Promise<void> | null = null;

const ensureTable = async () => {
  if (!hasPostgres()) {
    return;
  }

  if (!ensureTablePromise) {
    ensureTablePromise = (async () => {
      const pool = getPool();
      if (!pool) {
        throw new Error("ensureTable: getPool returned null");
      }

  try {
    // Test connection first
    console.log('[ensureTable] Testing connection...');
    await pool.query('SELECT 1');
    console.log('[ensureTable] Connection OK');
  } catch (e: any) {
    console.error('[ensureTable] Connection test FAILED');
    // Handle ErrorEvent (has type property) vs regular Error
    const isErrorEvent = e?.type === 'error';
    const errMsg = isErrorEvent
      ? `Connection error event - check if PostgreSQL is running on localhost:5432`
      : (e?.message || e?.toString?.() || JSON.stringify(e) || 'Unknown error');
    console.error('Error details:', errMsg);
    throw new Error(`ensureTable connection test failed: ${errMsg}`);
  }

  try {
    // Create branches table first
    console.log('[ensureTable] Creating branches table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS branches (
        id SERIAL PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log('[ensureTable] Branches table OK');

    // Ensure code column exists
    console.log('[ensureTable] Adding code column...');
    await pool.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS code TEXT;`);
    console.log('[ensureTable] Code column OK');
  } catch (e: any) {
    console.error('[ensureTable] SQL error:', e?.message);
    throw new Error(`ensureTable SQL failed: ${e?.message}`);
  }

  // Create default branch if none exists
  await pool.query(`
    INSERT INTO branches (name, code)
    SELECT 'Main Branch', 'MAIN'
    WHERE NOT EXISTS (SELECT 1 FROM branches WHERE name = 'Main Branch');
  `);
  
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schools (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    );
  `);
  
  // Add branch_id to schools if it doesn't exist
  await pool.query(`
    ALTER TABLE schools
    ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
  `);
  await pool.query(`
    ALTER TABLE schools
    ADD COLUMN IF NOT EXISTS category TEXT,
    ADD COLUMN IF NOT EXISTS avg_fees INTEGER,
    ADD COLUMN IF NOT EXISTS board TEXT,
    ADD COLUMN IF NOT EXISTS area TEXT,
    ADD COLUMN IF NOT EXISTS affordability_segment TEXT,
    ADD COLUMN IF NOT EXISTS confidence NUMERIC,
    ADD COLUMN IF NOT EXISTS prompt_context JSONB,
    ADD COLUMN IF NOT EXISTS prompt_version INTEGER DEFAULT 1;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'staff',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  
  // Create user_branches junction table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_branches (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, branch_id)
    );
  `);
  
  // Create user_sessions table with branch support
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      current_branch_id INTEGER REFERENCES branches(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL
    );
  `);

  // Migration: Drop old id column if exists (for existing tables)
  await pool.query(`
    ALTER TABLE user_sessions DROP COLUMN IF EXISTS id;
  `);

  // Migration: Add token_hash if not exists (for tables that had id instead)
  await pool.query(`
    ALTER TABLE user_sessions 
    ADD COLUMN IF NOT EXISTS token_hash TEXT;
  `);

  // If we just added token_hash, we need to handle the primary key change
  // This is a best-effort migration - if token_hash is null, rows are invalid anyway
  await pool.query(`
    UPDATE user_sessions SET token_hash = 'migrated_' || user_id || '_' || created_at 
    WHERE token_hash IS NULL;
  `);

  // Try to make token_hash the primary key (may fail if constraint exists, which is fine)
  try {
    await pool.query(`ALTER TABLE user_sessions ADD PRIMARY KEY (token_hash);`);
  } catch {
    // Ignore if already primary key or constraint exists
  }


  await pool.query(`
    CREATE TABLE IF NOT EXISTS leads (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      company TEXT,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      source TEXT,
      notes TEXT,
      father_name TEXT,
      student_name TEXT,
      school_id INTEGER REFERENCES schools(id),
      followup_date DATE,
      last_processed_at TIMESTAMPTZ,
      assigned_until TIMESTAMPTZ,
      assigned_user_id INTEGER REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS assigned_user_id INTEGER REFERENCES users(id);
  `);
  
  // Add branch_id to leads
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS school_id INTEGER REFERENCES schools(id);
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS father_name TEXT;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS student_name TEXT;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS parent_name TEXT;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS followup_date DATE;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS gender TEXT;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS source_of_data TEXT;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS comments TEXT;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS last_processed_at TIMESTAMPTZ;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS assigned_until TIMESTAMPTZ;
  `);
  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS assigned_date DATE;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS lead_interactions (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      notes TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id),
      call_level TEXT,
      connected_option TEXT,
      stream TEXT,
      interest_level TEXT,
      next_action TEXT,
      followup_date DATE,
      remarks TEXT,
      not_interested_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id);
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS call_level TEXT;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS connected_option TEXT;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS stream TEXT;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS interest_level TEXT;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS next_action TEXT;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS followup_date DATE;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS remarks TEXT;
  `);
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS not_interested_reason TEXT;
  `);
  
  // Add branch_id to lead_interactions
  await pool.query(`
    ALTER TABLE lead_interactions
    ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_saved_queries (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      sql TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS call_lists (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS call_list_items (
      id SERIAL PRIMARY KEY,
      call_list_id INTEGER NOT NULL REFERENCES call_lists(id) ON DELETE CASCADE,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      sequence INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  
  // Add branch_id to call_lists
  await pool.query(`
    ALTER TABLE call_lists
    ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS deleted_leads (
      id INTEGER PRIMARY KEY,
      school_id INTEGER,
      name TEXT NOT NULL,
      gender TEXT,
      email TEXT,
      phone TEXT,
      parent_name TEXT,
      status TEXT NOT NULL,
      followup_date DATE,
      source_of_data TEXT,
      comments TEXT,
      last_processed_at TIMESTAMPTZ,
      assigned_user_id INTEGER,
      assigned_date DATE,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL,
      deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_by INTEGER REFERENCES users(id)
    );
  `);
  
  // Add branch_id to deleted_leads
  await pool.query(`
    ALTER TABLE deleted_leads
    ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id);
  `);
  
  // Create indexes for better performance
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_leads_branch_id ON leads(branch_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_schools_branch_id ON schools(branch_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_call_lists_branch_id ON call_lists(branch_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_lead_interactions_branch_id ON lead_interactions(branch_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_user_branches_user_id ON user_branches(user_id);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_user_branches_branch_id ON user_branches(branch_id);
  `);
  
  // Assign default branch to existing data that doesn't have a branch
  await pool.query(`
    UPDATE leads
    SET branch_id = (SELECT id FROM branches WHERE name = 'Main Branch' LIMIT 1)
    WHERE branch_id IS NULL;
  `);
  await pool.query(`
    UPDATE schools
    SET branch_id = (SELECT id FROM branches WHERE name = 'Main Branch' LIMIT 1)
    WHERE branch_id IS NULL;
  `);
  await pool.query(`
    UPDATE call_lists
    SET branch_id = (SELECT id FROM branches WHERE name = 'Main Branch' LIMIT 1)
    WHERE branch_id IS NULL;
  `);
  await pool.query(`
    UPDATE lead_interactions
    SET branch_id = (SELECT id FROM branches WHERE name = 'Main Branch' LIMIT 1)
    WHERE branch_id IS NULL;
  `);
  
  // Assign all existing users to the default branch if they don't have any branches
  await pool.query(`
    INSERT INTO user_branches (user_id, branch_id)
    SELECT u.id, b.id
    FROM users u
    CROSS JOIN branches b
    WHERE b.name = 'Main Branch'
    AND NOT EXISTS (
      SELECT 1 FROM user_branches ub WHERE ub.user_id = u.id
    )
    ON CONFLICT DO NOTHING;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS student_assessments (
      id SERIAL PRIMARY KEY,
      student_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      student_name TEXT NOT NULL,
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
      test_name TEXT NOT NULL,
      test_date DATE NOT NULL,
      total_score NUMERIC NOT NULL,
      max_score NUMERIC NOT NULL DEFAULT 100,
      percentage NUMERIC NOT NULL,
      subject_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
      strengths TEXT[] DEFAULT '{}',
      weaknesses TEXT[] DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
    })().catch((err) => {
      ensureTablePromise = null;
      throw err;
    });
  }

  return ensureTablePromise;
};

const mapRow = (row: any): Lead => ({
  id: Number(row.id),
  branchId: Number(row.branch_id),
  branchCode: row.branch_code ?? null,
  branchName: row.branch_name ?? null,
  schoolId: row.school_id ?? null,
  schoolName: row.school_name ?? null,
  name: row.name,
  gender: row.gender ?? null,
  email: row.email ?? null,
  phone: row.phone ?? null,
  parentName: row.parent_name ?? null,
  status: row.status,
  followupDate: row.followup_date
    ? new Date(row.followup_date).toISOString().slice(0, 10)
    : null,
  sourceOfData: row.source_of_data ?? null,
  comments: row.comments ?? null,
  lastProcessedAt: row.last_processed_at
    ? new Date(row.last_processed_at).toISOString()
    : null,
  assignedUserId: row.assigned_user_id ?? null,
  assignedDate: row.assigned_date
    ? new Date(row.assigned_date).toISOString().slice(0, 10)
    : null,
  lastCallLevel: row.last_call_level ?? null,
  priorityScore:
    row.priority_score !== undefined && row.priority_score !== null
      ? Number(row.priority_score)
      : undefined,
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ""
});

const mapInteractionRow = (row: any): Interaction => ({
  id: Number(row.id),
  leadId: Number(row.lead_id),
  type: row.type,
  notes: row.notes,
  userId: row.user_id ?? null,
  callLevel: row.call_level ?? null,
  connectedOption: row.connected_option ?? null,
  stream: row.stream ?? null,
  interestLevel: row.interest_level ?? null,
  nextAction: row.next_action ?? null,
  followupDate: row.followup_date
    ? new Date(row.followup_date).toISOString().slice(0, 10)
    : null,
  remarks: row.remarks ?? null,
  notInterestedReason: row.not_interested_reason ?? null,
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
});

const mapUserRow = (row: any): UserRecord => ({
  id: Number(row.id),
  name: row.name,
  email: row.email,
  role: row.role as UserRole,
  passwordHash: row.password_hash,
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
});

export const getStorageMode = (): StorageMode =>
  hasPostgres() ? "postgres" : "memory";

// ============================================================
// Call List Functions
// ============================================================

export const getCallListItem = async (callListId: number, leadId: number): Promise<CallListItem | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const item = store.callListItems.find(
      (item) => item.callListId === callListId && item.leadId === leadId
    );
    return item ? { ...item, leadName: undefined, leadPhone: undefined, leadSchoolName: undefined } : null;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return null;

  const result = await pool.query(
    `SELECT cli.*, l.name AS lead_name, l.phone AS lead_phone, s.name AS lead_school_name
     FROM call_list_items cli
     LEFT JOIN leads l ON l.id = cli.lead_id
     LEFT JOIN schools s ON s.id = l.school_id
     WHERE cli.call_list_id = $1 AND cli.lead_id = $2`,
    [callListId, leadId]
  );

  if (result.rows.length === 0) return null;

  return mapCallListItemRow(result.rows[0]);
};

export const updateCallListItemStatus = async (callListId: number, leadId: number, status: 'pending' | 'done'): Promise<CallListItem | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const item = store.callListItems.find(
      (item) => item.callListId === callListId && item.leadId === leadId
    );
    if (!item) return null;
    item.status = status;
    if (status === 'done') {
      item.completedAt = new Date().toISOString();
    }
    return getCallListItem(callListId, leadId);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return null;

  const result = await pool.query(
    `UPDATE call_list_items SET status = $1, completed_at = CASE WHEN $1 = 'done' THEN NOW() ELSE NULL END WHERE call_list_id = $2 AND lead_id = $3 RETURNING *`,
    [status, callListId, leadId]
  );

  if (result.rows.length === 0) return null;

  return mapCallListItemRow(result.rows[0]);
};

export const listBranches = async (): Promise<Branch[]> => {
  if (!hasPostgres()) {
    return [...getMemoryStore().branches];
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
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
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
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
  };
};

export const getBranchByCode = async (code: string): Promise<Branch | null> => {
  if (!hasPostgres()) return null;
  
  await ensureTable();
  const pool = getPool();
  if (!pool) return null;
  
  const result = await pool.query(
    `SELECT id, code, name, created_at FROM branches WHERE code = $1`,
    [code]
  );
  
  if (result.rows.length === 0) return null;
  
  const row = result.rows[0];
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
  };
};

export const createBranch = async (input: { name: string; code?: string }): Promise<Branch> => {
  if (!hasPostgres()) throw new Error("Database not configured");
  await ensureTable();
  const pool = getPool();
  if (!pool) throw new Error("Database not configured");
  const code = input.code?.trim() || input.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "BR";
  const result = await pool.query(
    `INSERT INTO branches (name, code) VALUES ($1, $2)
     ON CONFLICT (name) DO NOTHING
     RETURNING id, code, name, created_at`,
    [input.name.trim(), code]
  );
  if (result.rows.length === 0) throw new Error("Branch name already exists");
  const row = result.rows[0];
  return { id: row.id, code: row.code ?? "", name: row.name, createdAt: new Date(row.created_at).toISOString() };
};

/** Like createBranch but returns the existing row if the name already exists — safe for seeding. */
export const upsertBranch = async (input: { name: string; code?: string }): Promise<{ branch: Branch; created: boolean }> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const existing = store.branches.find(b => b.name === input.name || (input.code && b.code === input.code));
    if (existing) return { branch: existing, created: false };
    const code = input.code?.trim() || input.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "BR";
    const branch: Branch = { id: store.nextBranchId++, code, name: input.name, createdAt: new Date().toISOString() };
    store.branches.push(branch);
    return { branch, created: true };
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) throw new Error("Database not configured");

  // Test connection first
  try {
    console.log('[upsertBranch] Testing connection...');
    await pool.query('SELECT 1');
    console.log('[upsertBranch] Connection test OK');
  } catch (connErr: any) {
    console.error('[upsertBranch] Connection test FAILED:', connErr.message);
    throw new Error(`Database connection failed: ${connErr.message}`);
  }
  const code = input.code?.trim() || input.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "BR";
  const existingResult = await pool.query(
    `SELECT id, code, name, created_at FROM branches WHERE name = $1`,
    [input.name.trim()]
  );
  if (existingResult.rows.length > 0) {
    const row = existingResult.rows[0];
    return {
      branch: { id: row.id, code: row.code ?? "", name: row.name, createdAt: new Date(row.created_at).toISOString() },
      created: false,
    };
  }
  const result = await pool.query(
    `INSERT INTO branches (name, code) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET code = COALESCE(EXCLUDED.code, branches.code)
     RETURNING id, code, name, created_at`,
    [input.name.trim(), code]
  );
  const row = result.rows[0];
  return {
    branch: { id: row.id, code: row.code ?? "", name: row.name, createdAt: new Date(row.created_at).toISOString() },
    created: true,
  };
};

export const updateBranch = async (id: number, input: { name: string; code?: string }): Promise<Branch | null> => {
  if (!hasPostgres()) return null;
  await ensureTable();
  const pool = getPool();
  if (!pool) return null;
  const code = input.code?.trim() || input.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  const result = await pool.query(
    `UPDATE branches SET name = $1, code = $2 WHERE id = $3 RETURNING id, code, name, created_at`,
    [input.name.trim(), code, id]
  );
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  return { id: row.id, code: row.code ?? "", name: row.name, createdAt: new Date(row.created_at).toISOString() };
};

export const deleteBranch = async (id: number): Promise<boolean> => {
  if (!hasPostgres()) return false;
  await ensureTable();
  const pool = getPool();
  if (!pool) return false;
  const result = await pool.query(`DELETE FROM branches WHERE id = $1 RETURNING id`, [id]);
  return result.rows.length > 0;
};

export const getBranchStats = async (id: number): Promise<{ userCount: number; leadCount: number }> => {
  if (!hasPostgres()) return { userCount: 0, leadCount: 0 };
  await ensureTable();
  const pool = getPool();
  if (!pool) return { userCount: 0, leadCount: 0 };
  const result = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM user_branches WHERE branch_id = $1)::int AS user_count,
       (SELECT COUNT(*) FROM leads WHERE branch_id = $1)::int AS lead_count`,
    [id]
  );
  const row = result.rows[0];
  return { userCount: Number(row.user_count), leadCount: Number(row.lead_count) };
};

export const getUserBranches = async (userId: number): Promise<Branch[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const user = store.users.find((item) => item.id === userId);
    if (user?.role === "super_admin") {
      return [...store.branches].sort((a, b) => a.name.localeCompare(b.name));
    }

    return store.userBranches
      .filter((item) => item.userId === userId)
      .map((item) => store.branches.find((branch) => branch.id === item.branchId))
      .filter((branch): branch is Branch => branch != null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return [];

  // Check if user is super_admin
  const userResult = await pool.query(
    `SELECT role FROM users WHERE id = $1`,
    [userId]
  );
  const isSuperAdmin = userResult.rows[0]?.role === 'super_admin';

  if (isSuperAdmin) {
    // Super admin sees ALL branches
    const result = await pool.query(
      `SELECT id, code, name, created_at FROM branches ORDER BY name`
    );
    return result.rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
    }));
  }

  // Regular users only see assigned branches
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
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
  }));
};

export const getAssignedUserBranches = async (userId: number): Promise<Branch[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.userBranches
      .filter((item) => item.userId === userId)
      .map((item) => store.branches.find((branch) => branch.id === item.branchId))
      .filter((branch): branch is Branch => branch != null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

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
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
  }));
};

export const setUserBranches = async (userId: number, branchIds: number[]): Promise<void> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    store.userBranches = store.userBranches.filter((item) => item.userId !== userId);
    for (const branchId of branchIds) {
      if (store.branches.some((branch) => branch.id === branchId)) {
        store.userBranches.push({ userId, branchId });
      }
    }
    return;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return;

  await pool.query(`DELETE FROM user_branches WHERE user_id = $1`, [userId]);

  if (branchIds.length > 0) {
    const values = branchIds.map((_, i) => `($1, $${i + 2})`).join(", ");
    await pool.query(
      `INSERT INTO user_branches (user_id, branch_id) VALUES ${values} ON CONFLICT DO NOTHING`,
      [userId, ...branchIds]
    );
  }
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

type LeadFilters = {
  branchId?: number | null;
  branchIds?: number[]; // For filtering by multiple accessible branches
  assignedUserId?: number | null;
  schoolId?: number;
  status?: LeadStatus;
  followupDate?: string;
  callFilter?: string;
  interestFilter?: string;
  search?: string;
  limit?: number;
  offset?: number;
  /** Default follow-up ordering; `priority` enables rule-based call ranking */
  sort?: LeadSortMode;
};

export type EodReport = {
  date: string;
  schoolId?: number | null;
  userId?: number | null;
  totalLeads: number;
  positives: number;
  warmLeads: number;
  notLifting: number;
  notInterested: number;
  campusVisits: number;
  wrongNo: number;
};

export type StaffCallSummary = {
  staffName: string;
  uniqueLeads: number;
  connected: number;
  notConnected: number;
  wrongNumber: number;
  noData: number;
  positive: number;
  warm: number;
  walkIns: number;
};

export type EodInteractionRow = {
  id: number;
  leadId: number;
  leadName: string;
  parentName: string | null;
  phone: string | null;
  schoolId: number | null;
  schoolName: string | null;
  leadStatus: LeadStatus;
  userId: number | null;
  userName: string | null;
  type: string;
  notes: string;
  callLevel: string | null;
  connectedOption: string | null;
  stream: string | null;
  interestLevel: string | null;
  nextAction: string | null;
  followupDate: string | null;
  remarks: string | null;
  notInterestedReason: string | null;
  createdAt: string;
};

export type RawSqlResult = {
  command: string;
  rowCount: number;
  fields: string[];
  rows: Record<string, unknown>[];
};

export type SavedQuery = {
  id: number;
  name: string;
  sql: string;
  createdAt: string;
  updatedAt: string;
};

export type AssignmentStatus = "all" | "assigned" | "unassigned";

export const getNextLeadForUser = async (
  currentLeadId: number,
  assignedUserId: number
): Promise<Lead | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const cfg = getResolvedLeadScoring();
    const candidates = store.leads.filter(
      (lead) => lead.assignedUserId === assignedUserId && lead.id !== currentLeadId
    );
    if (candidates.length === 0) {
      return null;
    }
    const scored = candidates
      .map((lead) => {
        const interactions = store.interactions.filter((i) => i.leadId === lead.id);
        const lastInteraction = interactions.sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        )[0];
        const score = computeLeadPriorityScore(lead, interactions, cfg);
        return {
          lead: {
            ...lead,
            lastCallLevel: lastInteraction?.callLevel ?? null,
            priorityScore: score
          } satisfies Lead
        };
      })
      .sort((a, b) => b.lead.priorityScore! - a.lead.priorityScore! || b.lead.id - a.lead.id);
    return scored[0]!.lead;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const prioSql = sqlPriorityScoreExpression(getResolvedLeadScoring());
  const result = await pool.query(
    `
    SELECT leads.*,
      schools.name AS school_name,
      branches.code AS branch_code,
      branches.name AS branch_name,
      (SELECT call_level FROM lead_interactions
       WHERE lead_id = leads.id
       ORDER BY created_at DESC LIMIT 1) AS last_call_level,
      (${prioSql}) AS priority_score
    FROM leads
    LEFT JOIN schools ON schools.id = leads.school_id
    LEFT JOIN branches ON branches.id = leads.branch_id
    WHERE leads.assigned_user_id = $1
      AND leads.id <> $2
    ORDER BY priority_score DESC NULLS LAST, leads.id DESC
    LIMIT 1;
  `,
    [assignedUserId, currentLeadId]
  );
  if (result.rows.length === 0) {
    return null;
  }
  return mapRow(result.rows[0]);
};

export const listLeads = async (filters: LeadFilters = {}): Promise<Lead[]> => {
  console.log('[listLeads] Called with branchIds:', filters.branchIds);

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const leadsWithCallLevel = store.leads.map((lead) => {
      const interactions = store.interactions.filter((i) => i.leadId === lead.id);
      const lastInteraction = interactions.sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      )[0];
      return {
        ...lead,
        lastCallLevel: lastInteraction?.callLevel ?? null
      };
    });

    const filtered = leadsWithCallLevel.filter((lead) => {
      if (
        filters.assignedUserId !== undefined &&
        filters.assignedUserId !== null &&
        lead.assignedUserId !== filters.assignedUserId
      ) {
        return false;
      }
      if (filters.schoolId && lead.schoolId !== filters.schoolId) {
        return false;
      }
      if (filters.status && lead.status !== filters.status) {
        return false;
      }
      if (filters.followupDate && lead.followupDate !== filters.followupDate) {
        return false;
      }
      
      // Staff mobile filters
      if (filters.callFilter) {
        if (filters.callFilter === "connected" && lead.lastCallLevel !== "connected") {
          return false;
        }
        if (filters.callFilter === "not_connected" && lead.lastCallLevel !== "not_connected") {
          return false;
        }
        if (filters.callFilter === "closed" && lead.status !== "closed") {
          return false;
        }
        if (filters.callFilter === "with_followup" && !lead.followupDate) {
          return false;
        }
      }
      
      if (filters.interestFilter) {
        const interactions = store.interactions.filter((i) => i.leadId === lead.id);
        const lastInteraction = interactions.sort((a, b) => 
          b.createdAt.localeCompare(a.createdAt)
        )[0];
        const lastInterestLevel = lastInteraction?.interestLevel ?? null;
        
        if (filters.interestFilter === "positive" && lastInterestLevel !== "Positive") {
          return false;
        }
        if (filters.interestFilter === "warm" && lastInterestLevel !== "Warm") {
          return false;
        }
      }
      
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const normalizedQuery = query.replace(/\s+/g, "").replace(/^\+91/, "");
        const normalizedPhone = (lead.phone ?? "").replace(/\s+/g, "").replace(/^\+91/, "");
        const matches = 
          lead.name.toLowerCase().includes(query) ||
          (lead.parentName ?? "").toLowerCase().includes(query) ||
          normalizedPhone.includes(normalizedQuery);
        if (!matches) return false;
      }
      
      return true;
    });

    const sortMode = filters.sort ?? "followup";
    let sorted: typeof filtered;
    if (sortMode === "priority") {
      const cfg = getResolvedLeadScoring();
      sorted = [...filtered]
        .map((lead) => {
          const interactions = store.interactions.filter((i) => i.leadId === lead.id);
          const score = computeLeadPriorityScore(lead, interactions, cfg);
          return { ...lead, priorityScore: score };
        })
        .sort((a, b) => {
          if ((b.priorityScore ?? 0) !== (a.priorityScore ?? 0)) {
            return (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
          }
          return b.id - a.id;
        });
    } else {
      sorted = [...filtered].sort((a, b) => {
        // Sort by followup date (earliest first), leads without followup at the end
        if (!a.followupDate && !b.followupDate) return b.id - a.id;
        if (!a.followupDate) return 1;
        if (!b.followupDate) return -1;
        return a.followupDate.localeCompare(b.followupDate);
      });
    }

    const start = filters.offset ?? 0;
    const end = filters.limit ? start + filters.limit : undefined;
    return sorted.slice(start, end);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }

  const conditions: string[] = [];
  const values: Array<string | number> = [];

  console.log('[listLeads] Building query with filters.branchIds:', filters.branchIds);

  // Filter by multiple branch IDs (user's accessible branches)
  if (filters.branchIds && filters.branchIds.length > 0) {
    const branchPlaceholders = filters.branchIds.map((_, i) => `$${values.length + i + 1}`).join(', ');
    values.push(...filters.branchIds);
    conditions.push(`leads.branch_id IN (${branchPlaceholders})`);
    console.log('[listLeads] Added branch filter:', `leads.branch_id IN (${branchPlaceholders})`, 'with values:', filters.branchIds);
  } else if (filters.branchId !== undefined) {
    // Single branch filter (legacy or current branch selection)
    if (filters.branchId === null) {
      conditions.push(`leads.branch_id IS NULL`);
    } else {
      values.push(filters.branchId);
      conditions.push(`leads.branch_id = $${values.length}`);
    }
  } else {
    console.log('[listLeads] WARNING: No branchIds or branchId in filters!');
  }

  if (filters.assignedUserId !== undefined && filters.assignedUserId !== null) {
    values.push(filters.assignedUserId);
    conditions.push(`assigned_user_id = $${values.length}`);
  } else if (filters.assignedUserId === null) {
    conditions.push(`assigned_user_id IS NULL`);
  }
  if (filters.schoolId) {
    values.push(filters.schoolId);
    conditions.push(`school_id = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }
  if (filters.followupDate) {
    values.push(filters.followupDate);
    conditions.push(`followup_date = $${values.length}`);
  }
  
  // Staff mobile filters
  if (filters.callFilter) {
    if (filters.callFilter === "connected") {
      conditions.push(`(SELECT call_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'connected'`);
    } else if (filters.callFilter === "not_connected") {
      conditions.push(`(SELECT call_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'not_connected'`);
    } else if (filters.callFilter === "closed") {
      conditions.push(`leads.status = 'closed'`);
    } else if (filters.callFilter === "with_followup") {
      conditions.push(`leads.followup_date IS NOT NULL`);
    }
  }
  
  if (filters.interestFilter) {
    if (filters.interestFilter === "positive") {
      conditions.push(`(SELECT interest_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'Positive'`);
    } else if (filters.interestFilter === "warm") {
      conditions.push(`(SELECT interest_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'Warm'`);
    }
  }
  
  if (filters.search) {
    values.push(`%${filters.search.toLowerCase()}%`);
    const searchParam = `$${values.length}`;
    conditions.push(`(
      LOWER(leads.name) LIKE ${searchParam} OR 
      LOWER(leads.parent_name) LIKE ${searchParam} OR 
      REPLACE(REPLACE(leads.phone, ' ', ''), '+91', '') LIKE REPLACE(REPLACE(${searchParam}, ' ', ''), '%', '')
    )`);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";
  const limitClause = filters.limit ? `LIMIT ${filters.limit}` : "";
  const offsetClause = filters.offset ? `OFFSET ${filters.offset}` : "";

  const sortMode = filters.sort ?? "followup";
  const prioSql =
    sortMode === "priority"
      ? sqlPriorityScoreExpression(getResolvedLeadScoring())
      : null;

  const sql =
    sortMode === "priority" && prioSql
      ? `
    SELECT * FROM (
      SELECT leads.*,
        schools.name AS school_name,
        branches.code AS branch_code,
        branches.name AS branch_name,
        (SELECT call_level FROM lead_interactions
         WHERE lead_id = leads.id
         ORDER BY created_at DESC LIMIT 1) AS last_call_level,
        (${prioSql}) AS priority_score
      FROM leads
      LEFT JOIN schools ON schools.id = leads.school_id
      LEFT JOIN branches ON branches.id = leads.branch_id
      ${whereClause}
    ) ranked
    ORDER BY ranked.priority_score DESC NULLS LAST, ranked.id DESC
    ${limitClause}
    ${offsetClause};
  `
      : `
    SELECT leads.*,
      schools.name AS school_name,
      branches.code AS branch_code,
      branches.name AS branch_name,
      (SELECT call_level FROM lead_interactions
       WHERE lead_id = leads.id
       ORDER BY created_at DESC LIMIT 1) AS last_call_level
    FROM leads
    LEFT JOIN schools ON schools.id = leads.school_id
    LEFT JOIN branches ON branches.id = leads.branch_id
    ${whereClause}
    ORDER BY
      CASE WHEN leads.followup_date IS NOT NULL
           THEN leads.followup_date
           ELSE '9999-12-31'::date
      END ASC,
      leads.id DESC
    ${limitClause}
    ${offsetClause};
  `;

  console.log('[listLeads] SQL:', sql);
  console.log('[listLeads] Values:', values);

  const result = await pool.query(sql, values);
  return result.rows.map(mapRow);
};

export const listLeadIdsForAssignment = async (filters: {
  schoolId?: number | null;
  status?: LeadStatus | null;
  assignmentStatus?: AssignmentStatus;
  skipPositiveInteractions?: boolean;
  skipClosedStatus?: boolean;
  branchIds?: number[];
}): Promise<number[]> => {
  const assignmentStatus = filters.assignmentStatus ?? "all";
  const skipPositive = filters.skipPositiveInteractions ?? false;
  const skipClosed = filters.skipClosedStatus ?? false;

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const leadsWithInterest = skipPositive
      ? new Set(
          store.interactions
            .filter((i) => i.interestLevel && i.interestLevel.length > 0)
            .map((i) => i.leadId)
        )
      : new Set<number>();

    return store.leads
      .filter((lead) => {
        if (filters.branchIds && filters.branchIds.length > 0 && !filters.branchIds.includes(lead.branchId)) {
          return false;
        }
        if (filters.schoolId && lead.schoolId !== filters.schoolId) {
          return false;
        }
        if (filters.status && lead.status !== filters.status) {
          return false;
        }
        if (assignmentStatus === "assigned" && !lead.assignedUserId) {
          return false;
        }
        if (assignmentStatus === "unassigned" && lead.assignedUserId) {
          return false;
        }
        if (skipClosed && lead.status === "closed") {
          return false;
        }
        if (skipPositive && leadsWithInterest.has(lead.id)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.id - a.id)
      .map((lead) => lead.id);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }

  const conditions: string[] = [];
  const values: Array<string | number> = [];

  // Filter by multiple branch IDs (user's accessible branches)
  if (filters.branchIds && filters.branchIds.length > 0) {
    const branchPlaceholders = filters.branchIds.map((_, i) => `$${values.length + i + 1}`).join(', ');
    values.push(...filters.branchIds);
    conditions.push(`branch_id IN (${branchPlaceholders})`);
  }

  if (filters.schoolId) {
    values.push(filters.schoolId);
    conditions.push(`school_id = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }
  if (assignmentStatus === "assigned") {
    conditions.push(`assigned_user_id IS NOT NULL`);
  }
  if (assignmentStatus === "unassigned") {
    conditions.push(`assigned_user_id IS NULL`);
  }
  if (skipClosed) {
    conditions.push(`status != 'closed'`);
  }
  if (skipPositive) {
    conditions.push(`id NOT IN (
      SELECT DISTINCT lead_id FROM lead_interactions WHERE interest_level IS NOT NULL AND interest_level != ''
    )`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await pool.query(
    `
    SELECT id
    FROM leads
    ${whereClause}
    ORDER BY id DESC;
  `,
    values
  );
  return result.rows.map((row: any) => Number(row.id));
};

export const countLeads = async (filters: LeadFilters = {}): Promise<number> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const leadsWithCallLevel = store.leads.map((lead) => {
      const interactions = store.interactions.filter((i) => i.leadId === lead.id);
      const lastInteraction = interactions.sort((a, b) => 
        b.createdAt.localeCompare(a.createdAt)
      )[0];
      return {
        ...lead,
        lastCallLevel: lastInteraction?.callLevel ?? null
      };
    });
    
    return leadsWithCallLevel.filter((lead) => {
      if (
        filters.assignedUserId !== undefined &&
        filters.assignedUserId !== null &&
        lead.assignedUserId !== filters.assignedUserId
      ) {
        return false;
      }
      if (filters.schoolId && lead.schoolId !== filters.schoolId) {
        return false;
      }
      if (filters.status && lead.status !== filters.status) {
        return false;
      }
      if (filters.followupDate && lead.followupDate !== filters.followupDate) {
        return false;
      }
      
      // Staff mobile filters
      if (filters.callFilter) {
        if (filters.callFilter === "connected" && lead.lastCallLevel !== "connected") {
          return false;
        }
        if (filters.callFilter === "not_connected" && lead.lastCallLevel !== "not_connected") {
          return false;
        }
        if (filters.callFilter === "closed" && lead.status !== "closed") {
          return false;
        }
        if (filters.callFilter === "with_followup" && !lead.followupDate) {
          return false;
        }
      }
      
      if (filters.interestFilter) {
        const interactions = store.interactions.filter((i) => i.leadId === lead.id);
        const lastInteraction = interactions.sort((a, b) => 
          b.createdAt.localeCompare(a.createdAt)
        )[0];
        const lastInterestLevel = lastInteraction?.interestLevel ?? null;
        
        if (filters.interestFilter === "positive" && lastInterestLevel !== "Positive") {
          return false;
        }
        if (filters.interestFilter === "warm" && lastInterestLevel !== "Warm") {
          return false;
        }
      }
      
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const normalizedQuery = query.replace(/\s+/g, "").replace(/^\+91/, "");
        const normalizedPhone = (lead.phone ?? "").replace(/\s+/g, "").replace(/^\+91/, "");
        const matches = 
          lead.name.toLowerCase().includes(query) ||
          (lead.parentName ?? "").toLowerCase().includes(query) ||
          normalizedPhone.includes(normalizedQuery);
        if (!matches) return false;
      }
      
      return true;
    }).length;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return 0;
  }

  const conditions: string[] = [];
  const values: Array<string | number> = [];

  // Filter by multiple branch IDs (user's accessible branches)
  if (filters.branchIds && filters.branchIds.length > 0) {
    const branchPlaceholders = filters.branchIds.map((_, i) => `$${values.length + i + 1}`).join(', ');
    values.push(...filters.branchIds);
    conditions.push(`leads.branch_id IN (${branchPlaceholders})`);
  } else if (filters.branchId !== undefined) {
    // Single branch filter (legacy or current branch selection)
    if (filters.branchId === null) {
      conditions.push(`leads.branch_id IS NULL`);
    } else {
      values.push(filters.branchId);
      conditions.push(`leads.branch_id = $${values.length}`);
    }
  }

  if (filters.assignedUserId !== undefined && filters.assignedUserId !== null) {
    values.push(filters.assignedUserId);
    conditions.push(`assigned_user_id = $${values.length}`);
  } else if (filters.assignedUserId === null) {
    conditions.push(`assigned_user_id IS NULL`);
  }
  if (filters.schoolId) {
    values.push(filters.schoolId);
    conditions.push(`school_id = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }
  if (filters.followupDate) {
    values.push(filters.followupDate);
    conditions.push(`followup_date = $${values.length}`);
  }
  
  // Staff mobile filters
  if (filters.callFilter) {
    if (filters.callFilter === "connected") {
      conditions.push(`(SELECT call_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'connected'`);
    } else if (filters.callFilter === "not_connected") {
      conditions.push(`(SELECT call_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'not_connected'`);
    } else if (filters.callFilter === "closed") {
      conditions.push(`leads.status = 'closed'`);
    } else if (filters.callFilter === "with_followup") {
      conditions.push(`leads.followup_date IS NOT NULL`);
    }
  }
  
  if (filters.interestFilter) {
    if (filters.interestFilter === "positive") {
      conditions.push(`(SELECT interest_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'Positive'`);
    } else if (filters.interestFilter === "warm") {
      conditions.push(`(SELECT interest_level FROM lead_interactions WHERE lead_id = leads.id ORDER BY created_at DESC LIMIT 1) = 'Warm'`);
    }
  }
  
  if (filters.search) {
    values.push(`%${filters.search.toLowerCase()}%`);
    const searchParam = `$${values.length}`;
    conditions.push(`(
      LOWER(leads.name) LIKE ${searchParam} OR 
      LOWER(leads.parent_name) LIKE ${searchParam} OR 
      REPLACE(REPLACE(leads.phone, ' ', ''), '+91', '') LIKE REPLACE(REPLACE(${searchParam}, ' ', ''), '%', '')
    )`);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const result = await pool.query(
    `
    SELECT COUNT(*)::int AS count
    FROM leads
    ${whereClause};
  `,
    values
  );
  return Number(result.rows[0]?.count ?? 0);
};

export const getLead = async (id: number): Promise<Lead | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.leads.find((lead) => lead.id === id) ?? null;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT leads.*, 
      schools.name AS school_name,
      branches.code AS branch_code,
      branches.name AS branch_name
    FROM leads
    LEFT JOIN schools ON schools.id = leads.school_id
    LEFT JOIN branches ON branches.id = leads.branch_id
    WHERE leads.id = $1
    LIMIT 1;
  `,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return mapRow(result.rows[0]);
};

const resolveSchoolId = async (input: LeadInput) => {
  if (input.schoolId) {
    return input.schoolId;
  }
  if (!input.schoolName) {
    return null;
  }
  const existing = await getSchoolByName(input.schoolName);
  if (existing) {
    return existing.id;
  }
  const created = await createSchool(input.schoolName, input.branchId);
  return created.id;
};

export const createLead = async (input: LeadInput): Promise<Lead> => {
  const status = getDefaultStatus(input.status);
  const assignedUserId = input.assignedUserId ?? null;
  const schoolId = await resolveSchoolId(input);

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    const lead: Lead = {
      id: store.nextId++,
      branchId: input.branchId ?? 1,
      schoolId,
      schoolName:
        schoolId && store.schools.length
          ? store.schools.find((s) => s.id === schoolId)?.name ?? null
          : input.schoolName ?? null,
      name: input.name,
      gender: input.gender ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      parentName: input.parentName ?? null,
      status,
      followupDate: input.followupDate ?? null,
      sourceOfData: input.sourceOfData ?? null,
      comments: input.comments ?? null,
      lastProcessedAt: null,
      assignedUserId,
      assignedDate: input.assignedDate ?? null,
      createdAt: now,
      updatedAt: now
    };
    store.leads.unshift(lead);
    return lead;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    INSERT INTO leads (
      branch_id,
      school_id,
      name,
      gender,
      email,
      phone,
      parent_name,
      status,
      followup_date,
      source_of_data,
      comments,
      assigned_user_id,
      assigned_date
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *;
  `,
    [
      input.branchId,
      schoolId,
      input.name,
      input.gender ?? null,
      input.email ?? null,
      input.phone ?? null,
      input.parentName ?? null,
      status,
      input.followupDate ?? null,
      input.sourceOfData ?? null,
      input.comments ?? null,
      assignedUserId,
      input.assignedDate ?? null
    ]
  );

  const created = mapRow(result.rows[0]);
  if (schoolId) {
    created.schoolName = input.schoolName ?? created.schoolName ?? null;
  }
  return created;
};

export const updateLead = async (
  id: number,
  input: LeadInput
): Promise<Lead | null> => {
  const status = getDefaultStatus(input.status);
  const assignedUserId = input.assignedUserId ?? null;
  const schoolId = await resolveSchoolId(input);

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const index = store.leads.findIndex((lead) => lead.id === id);
    if (index === -1) {
      return null;
    }

    const existing = store.leads[index];

    const updated: Lead = {
      ...existing,
      schoolId,
      schoolName:
        schoolId && store.schools.length
          ? store.schools.find((s) => s.id === schoolId)?.name ?? null
          : input.schoolName ?? null,
      name: input.name,
      gender: input.gender ?? null,
      email: input.email ?? existing.email ?? null,
      phone: input.phone ?? null,
      parentName: input.parentName ?? null,
      status,
      followupDate: input.followupDate ?? null,
      sourceOfData: input.sourceOfData ?? null,
      comments: input.comments ?? null,
      lastProcessedAt: existing.lastProcessedAt ?? null,
      assignedUserId,
      assignedDate: input.assignedDate ?? existing.assignedDate ?? null,
      updatedAt: new Date().toISOString()
    };
    store.leads[index] = updated;
    return updated;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const existing = await getLead(id);
  if (!existing) {
    return null;
  }

  const result = await pool.query(
    `
    UPDATE leads
    SET school_id = $1,
        name = $2,
        gender = $3,
        email = $4,
        phone = $5,
        parent_name = $6,
        status = $7,
        followup_date = $8,
        source_of_data = $9,
        comments = $10,
        assigned_user_id = $11,
        assigned_date = COALESCE($12, assigned_date),
        updated_at = NOW()
    WHERE id = $13
    RETURNING *;
  `,
    [
      schoolId,
      input.name,
      input.gender ?? null,
      input.email ?? existing.email ?? null,
      input.phone ?? null,
      input.parentName ?? null,
      status,
      input.followupDate ?? null,
      input.sourceOfData ?? null,
      input.comments ?? null,
      assignedUserId,
      input.assignedDate ?? null,
      id
    ]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return mapRow(result.rows[0]);
};

export const deleteLead = async (id: number): Promise<boolean> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const initialLength = store.leads.length;
    store.leads = store.leads.filter((lead) => lead.id !== id);
    return store.leads.length < initialLength;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return false;
  }
  const result = await pool.query(
    `
    DELETE FROM leads
    WHERE id = $1;
  `,
    [id]
  );
  return (result.rowCount ?? 0) > 0;
};

export const deleteAllLeads = async (options?: { deleteSchools?: boolean }) => {
  const deleteSchools = options?.deleteSchools ?? false;
  if (!hasPostgres()) {
    const store = getMemoryStore();
    store.interactions = [];
    store.leads = [];
    store.deletedLeads = [];
    if (deleteSchools) {
      store.schools = [];
      store.nextSchoolId = 1;
    }
    store.nextId = 1;
    store.nextInteractionId = 1;
    return;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return;
  }
  await pool.query(`DELETE FROM lead_interactions;`);
  await pool.query(`DELETE FROM deleted_leads;`);
  await pool.query(`DELETE FROM leads;`);
  if (deleteSchools) {
    await pool.query(`DELETE FROM schools;`);
  }
};

// Soft delete - move lead to archive
export const softDeleteLead = async (id: number, deletedBy?: number): Promise<boolean> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const leadIndex = store.leads.findIndex((l) => l.id === id);
    if (leadIndex === -1) return false;
    
    const lead = store.leads[leadIndex];
    const deletedLead = {
      ...lead,
      deletedAt: new Date().toISOString(),
      deletedBy: deletedBy ?? null
    };
    store.deletedLeads.unshift(deletedLead);
    store.leads.splice(leadIndex, 1);
    return true;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return false;
  }

  // Insert into deleted_leads first
  await pool.query(
    `
    INSERT INTO deleted_leads (
      id, school_id, name, gender, email, phone, parent_name, status,
      followup_date, source_of_data, comments, last_processed_at,
      assigned_user_id, assigned_date, created_at, updated_at, deleted_by
    )
    SELECT 
      id, school_id, name, gender, email, phone, parent_name, status,
      followup_date, source_of_data, comments, last_processed_at,
      assigned_user_id, assigned_date, created_at, updated_at, $2
    FROM leads WHERE id = $1;
  `,
    [id, deletedBy ?? null]
  );

  // Delete from leads
  const result = await pool.query(
    `DELETE FROM leads WHERE id = $1;`,
    [id]
  );
  return (result.rowCount ?? 0) > 0;
};

// Bulk soft delete - move multiple leads to archive by filter
export const bulkSoftDeleteLeads = async (filters: {
  schoolId?: number;
  status?: LeadStatus;
  assignedUserId?: number | null;
  leadIds?: number[];
}, deletedBy?: number): Promise<number> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    let leadsToDelete = store.leads;
    
    if (filters.leadIds && filters.leadIds.length > 0) {
      leadsToDelete = leadsToDelete.filter((l) => filters.leadIds!.includes(l.id));
    }
    if (filters.schoolId !== undefined) {
      leadsToDelete = leadsToDelete.filter((l) => l.schoolId === filters.schoolId);
    }
    if (filters.status) {
      leadsToDelete = leadsToDelete.filter((l) => l.status === filters.status);
    }
    if (filters.assignedUserId !== undefined) {
      leadsToDelete = leadsToDelete.filter((l) => l.assignedUserId === filters.assignedUserId);
    }
    
    const now = new Date().toISOString();
    const deletedLeads = leadsToDelete.map((lead) => ({
      ...lead,
      deletedAt: now,
      deletedBy: deletedBy ?? null
    }));
    
    store.deletedLeads.unshift(...deletedLeads);
    const idsToDelete = new Set(leadsToDelete.map((l) => l.id));
    store.leads = store.leads.filter((l) => !idsToDelete.has(l.id));
    return deletedLeads.length;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return 0;
  }

  // Build WHERE clause based on filters
  const conditions: string[] = [];
  const values: Array<string | number | null | number[]> = [deletedBy ?? null];

  if (filters.leadIds && filters.leadIds.length > 0) {
    values.push(filters.leadIds);
    conditions.push(`id = ANY($${values.length}::int[])`);
  }
  if (filters.schoolId !== undefined) {
    values.push(filters.schoolId);
    conditions.push(`school_id = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }
  if (filters.assignedUserId !== undefined) {
    if (filters.assignedUserId === null) {
      conditions.push(`assigned_user_id IS NULL`);
    } else {
      values.push(filters.assignedUserId);
      conditions.push(`assigned_user_id = $${values.length}`);
    }
  }

  if (conditions.length === 0) {
    throw new Error("At least one filter must be specified for bulk delete");
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  // Insert into deleted_leads
  await pool.query(
    `
    INSERT INTO deleted_leads (
      id, school_id, name, gender, email, phone, parent_name, status,
      followup_date, source_of_data, comments, last_processed_at,
      assigned_user_id, assigned_date, created_at, updated_at, deleted_by
    )
    SELECT 
      id, school_id, name, gender, email, phone, parent_name, status,
      followup_date, source_of_data, comments, last_processed_at,
      assigned_user_id, assigned_date, created_at, updated_at, $1
    FROM leads
    ${whereClause};
  `,
    values
  );

  // Delete from leads
  const result = await pool.query(
    `DELETE FROM leads ${whereClause};`,
    values
  );
  return result.rowCount ?? 0;
};

// Restore lead from archive
export const restoreLead = async (id: number): Promise<Lead | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const deletedIndex = store.deletedLeads.findIndex((l) => l.id === id);
    if (deletedIndex === -1) return null;
    
    const deletedLead = store.deletedLeads[deletedIndex];
    const { deletedAt, deletedBy, ...lead } = deletedLead;
    store.leads.unshift(lead as Lead);
    store.deletedLeads.splice(deletedIndex, 1);
    return lead as Lead;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }

  // Insert back into leads
  await pool.query(
    `
    INSERT INTO leads (
      id, school_id, name, gender, email, phone, parent_name, status,
      followup_date, source_of_data, comments, last_processed_at,
      assigned_user_id, assigned_date, created_at, updated_at
    )
    SELECT 
      id, school_id, name, gender, email, phone, parent_name, status,
      followup_date, source_of_data, comments, last_processed_at,
      assigned_user_id, assigned_date, created_at, updated_at
    FROM deleted_leads WHERE id = $1;
  `,
    [id]
  );

  // Delete from deleted_leads
  await pool.query(`DELETE FROM deleted_leads WHERE id = $1;`, [id]);

  // Return the restored lead
  return getLead(id);
};

// List archived leads
export const listDeletedLeads = async (): Promise<Lead[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.deletedLeads.map((l) => {
      const { deletedAt, deletedBy, ...lead } = l;
      return lead as Lead;
    });
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }

  const result = await pool.query(
    `
    SELECT 
      d.*, 
      s.name AS school_name,
      u.name AS deleted_by_name
    FROM deleted_leads d
    LEFT JOIN schools s ON s.id = d.school_id
    LEFT JOIN users u ON u.id = d.deleted_by
    ORDER BY d.deleted_at DESC;
  `
  );

  return result.rows.map((row: any) => ({
    id: Number(row.id),
    branchId: Number(row.branch_id),
    schoolId: row.school_id ?? null,
    schoolName: row.school_name ?? null,
    name: row.name,
    gender: row.gender ?? null,
    email: row.email ?? null,
    phone: row.phone ?? null,
    parentName: row.parent_name ?? null,
    status: row.status,
    followupDate: row.followup_date
      ? new Date(row.followup_date).toISOString().slice(0, 10)
      : null,
    sourceOfData: row.source_of_data ?? null,
    comments: row.comments ?? null,
    lastProcessedAt: row.last_processed_at
      ? new Date(row.last_processed_at).toISOString()
      : null,
    assignedUserId: row.assigned_user_id ?? null,
    assignedDate: row.assigned_date
      ? new Date(row.assigned_date).toISOString().slice(0, 10)
      : null,
    lastCallLevel: null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ""
  }));
};

export const listInteractions = async (
  leadId: number
): Promise<Interaction[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.interactions
      .filter((interaction) => interaction.leadId === leadId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  const result = await pool.query(
    `
    SELECT *
    FROM lead_interactions
    WHERE lead_id = $1
    ORDER BY created_at DESC;
  `,
    [leadId]
  );
  return result.rows.map(mapInteractionRow);
};

export const getEodReport = async ({
  date,
  schoolId,
  userId,
  timeZone
}: {
  date: string;
  schoolId?: number | null;
  userId?: number | null;
  timeZone: string;
}): Promise<EodReport> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const interactions = store.interactions.filter((interaction) => {
      const createdDate = interaction.createdAt
        ? new Date(interaction.createdAt).toLocaleDateString("en-CA", {
            timeZone
          })
        : null;
      const lead = store.leads.find((item) => item.id === interaction.leadId);
      return (
        createdDate === date &&
        (!schoolId || lead?.schoolId === schoolId) &&
        (!userId || interaction.userId === userId)
      );
    });

    const uniqueLeads = new Set(interactions.map((i) => i.leadId));
    const countBy = (predicate: (i: Interaction) => boolean) =>
      interactions.filter(predicate).length;

    return {
      date,
      schoolId: schoolId ?? null,
      userId: userId ?? null,
      totalLeads: uniqueLeads.size,
      positives: countBy((i) => i.interestLevel === "Positive"),
      warmLeads: countBy((i) => i.interestLevel === "Warm"),
      notLifting: countBy((i) => i.callLevel === "not_connected"),
      notInterested: countBy((i) => i.connectedOption === "not_interested"),
      campusVisits: countBy((i) => i.nextAction === "Walk in"),
      wrongNo: countBy((i) => i.callLevel === "wrong_number")
    };
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }

  const params: Array<string | number | null> = [date, timeZone];
  const filters: string[] = [
    `(lead_interactions.created_at AT TIME ZONE $2)::date = $1`
  ];

  if (schoolId) {
    params.push(schoolId);
    filters.push(`leads.school_id = $${params.length}`);
  }

  if (userId) {
    params.push(userId);
    filters.push(`lead_interactions.user_id = $${params.length}`);
  }

  const whereClause = `WHERE ${filters.join(" AND ")}`;

  const result = await pool.query(
    `
    SELECT
      COUNT(DISTINCT lead_interactions.lead_id)::int AS total_leads,
      COUNT(*) FILTER (WHERE lead_interactions.interest_level = 'Positive')::int AS positives,
      COUNT(*) FILTER (WHERE lead_interactions.interest_level = 'Warm')::int AS warm_leads,
      COUNT(*) FILTER (WHERE lead_interactions.call_level = 'not_connected')::int AS not_lifting,
      COUNT(*) FILTER (WHERE lead_interactions.connected_option = 'not_interested')::int AS not_interested,
      COUNT(*) FILTER (WHERE lead_interactions.next_action = 'Walk in')::int AS campus_visits,
      COUNT(*) FILTER (WHERE lead_interactions.call_level = 'wrong_number')::int AS wrong_no
    FROM lead_interactions
    JOIN leads ON leads.id = lead_interactions.lead_id
    ${whereClause};
  `,
    params
  );

  const row = result.rows[0] ?? {};
  return {
    date,
    schoolId: schoolId ?? null,
    userId: userId ?? null,
    totalLeads: Number(row.total_leads ?? 0),
    positives: Number(row.positives ?? 0),
    warmLeads: Number(row.warm_leads ?? 0),
    notLifting: Number(row.not_lifting ?? 0),
    notInterested: Number(row.not_interested ?? 0),
    campusVisits: Number(row.campus_visits ?? 0),
    wrongNo: Number(row.wrong_no ?? 0)
  };
};

export const getEodInteractions = async ({
  date,
  schoolId,
  userId,
  timeZone
}: {
  date: string;
  schoolId?: number | null;
  userId?: number | null;
  timeZone: string;
}): Promise<EodInteractionRow[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.interactions
      .filter((interaction) => {
        const createdDate = interaction.createdAt
          ? new Date(interaction.createdAt).toLocaleDateString("en-CA", {
              timeZone
            })
          : null;
        const lead = store.leads.find((item) => item.id === interaction.leadId);
        return (
          createdDate === date &&
          (!schoolId || lead?.schoolId === schoolId) &&
          (!userId || interaction.userId === userId)
        );
      })
      .map((interaction) => {
        const lead = store.leads.find((item) => item.id === interaction.leadId);
        const user = interaction.userId
          ? store.users.find((item) => item.id === interaction.userId)
          : undefined;
        const school = lead?.schoolId
          ? store.schools.find((item) => item.id === lead.schoolId)
          : undefined;
        return {
          id: interaction.id,
          leadId: interaction.leadId,
          leadName: lead?.name ?? "Unknown",
          parentName: lead?.parentName ?? null,
          phone: lead?.phone ?? null,
          schoolId: lead?.schoolId ?? null,
          schoolName: school?.name ?? null,
          leadStatus: lead?.status ?? "new",
          userId: interaction.userId ?? null,
          userName: user?.name ?? null,
          type: interaction.type,
          notes: interaction.notes,
          callLevel: interaction.callLevel ?? null,
          connectedOption: interaction.connectedOption ?? null,
          stream: interaction.stream ?? null,
          interestLevel: interaction.interestLevel ?? null,
          nextAction: interaction.nextAction ?? null,
          followupDate: interaction.followupDate ?? null,
          remarks: interaction.remarks ?? null,
          notInterestedReason: interaction.notInterestedReason ?? null,
          createdAt: interaction.createdAt
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }

  const params: Array<string | number | null> = [date, timeZone];
  const filters: string[] = [
    `(lead_interactions.created_at AT TIME ZONE $2)::date = $1`
  ];

  if (schoolId) {
    params.push(schoolId);
    filters.push(`leads.school_id = $${params.length}`);
  }

  if (userId) {
    params.push(userId);
    filters.push(`lead_interactions.user_id = $${params.length}`);
  }

  const whereClause = `WHERE ${filters.join(" AND ")}`;

  const result = await pool.query(
    `
    SELECT
      lead_interactions.id,
      lead_interactions.lead_id,
      leads.name AS lead_name,
      leads.parent_name,
      leads.phone,
      leads.school_id,
      schools.name AS school_name,
      leads.status AS lead_status,
      lead_interactions.user_id,
      users.name AS user_name,
      lead_interactions.type,
      lead_interactions.notes,
      lead_interactions.call_level,
      lead_interactions.connected_option,
      lead_interactions.stream,
      lead_interactions.interest_level,
      lead_interactions.next_action,
      lead_interactions.followup_date,
      lead_interactions.remarks,
      lead_interactions.not_interested_reason,
      lead_interactions.created_at
    FROM lead_interactions
    JOIN leads ON leads.id = lead_interactions.lead_id
    LEFT JOIN schools ON schools.id = leads.school_id
    LEFT JOIN users ON users.id = lead_interactions.user_id
    ${whereClause}
    ORDER BY lead_interactions.created_at DESC;
  `,
    params
  );

  return result.rows.map((row: any) => ({
    id: Number(row.id),
    leadId: Number(row.lead_id),
    leadName: row.lead_name,
    parentName: row.parent_name ?? null,
    phone: row.phone ?? null,
    schoolId: row.school_id ?? null,
    schoolName: row.school_name ?? null,
    leadStatus: row.lead_status as LeadStatus,
    userId: row.user_id ?? null,
    userName: row.user_name ?? null,
    type: row.type,
    notes: row.notes,
    callLevel: row.call_level ?? null,
    connectedOption: row.connected_option ?? null,
    stream: row.stream ?? null,
    interestLevel: row.interest_level ?? null,
    nextAction: row.next_action ?? null,
    followupDate: row.followup_date
      ? new Date(row.followup_date).toISOString().slice(0, 10)
      : null,
    remarks: row.remarks ?? null,
    notInterestedReason: row.not_interested_reason ?? null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
  }));
};

export const getStaffCallSummary = async ({
  date,
  assignedDate,
  schoolId,
  userId,
  timeZone
}: {
  date: string;
  assignedDate?: string;
  schoolId?: number;
  userId?: number;
  timeZone: string;
}): Promise<StaffCallSummary[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const todayInteractions = store.interactions.filter((interaction) => {
      const createdDate = interaction.createdAt
        ? new Date(interaction.createdAt).toLocaleDateString("en-CA", { timeZone })
        : null;
      if (createdDate !== date) return false;
      const lead = store.leads.find((l) => l.id === interaction.leadId);
      if (assignedDate && lead?.assignedDate !== assignedDate) return false;
      if (schoolId && lead?.schoolId !== schoolId) return false;
      if (userId && interaction.userId !== userId) return false;
      return true;
    });

    const latestByLeadUser = new Map<string, typeof todayInteractions[0]>();
    for (const interaction of todayInteractions) {
      const key = `${interaction.leadId}-${interaction.userId}`;
      const existing = latestByLeadUser.get(key);
      if (!existing || interaction.createdAt > existing.createdAt) {
        latestByLeadUser.set(key, interaction);
      }
    }

    const byUser = new Map<number, typeof todayInteractions>();
    for (const interaction of latestByLeadUser.values()) {
      if (interaction.userId) {
        const list = byUser.get(interaction.userId) ?? [];
        list.push(interaction);
        byUser.set(interaction.userId, list);
      }
    }

    const results: StaffCallSummary[] = [];
    for (const [userId, interactions] of byUser) {
      const user = store.users.find((u) => u.id === userId);
      results.push({
        staffName: user?.name ?? "Unknown",
        uniqueLeads: interactions.length,
        connected: interactions.filter((i) => i.callLevel === "connected").length,
        notConnected: interactions.filter((i) => i.callLevel === "not_connected").length,
        wrongNumber: interactions.filter((i) => i.callLevel === "wrong_number").length,
        noData: interactions.filter((i) => !i.callLevel).length,
        positive: interactions.filter((i) => i.interestLevel === "Positive").length,
        warm: interactions.filter((i) => i.interestLevel === "Warm").length,
        walkIns: interactions.filter((i) => i.nextAction === "Walk in").length
      });
    }
    return results.sort((a, b) => a.staffName.localeCompare(b.staffName));
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }

  const params: (string | number | null)[] = [date, timeZone];
  const filters: string[] = [];
  if (assignedDate) {
    params.push(assignedDate);
    filters.push(`leads.assigned_date = $${params.length}`);
  }
  if (schoolId) {
    params.push(schoolId);
    filters.push(`leads.school_id = $${params.length}`);
  }
  if (userId) {
    params.push(userId);
    filters.push(`li.user_id = $${params.length}`);
  }
  const additionalFilters = filters.length ? `AND ${filters.join(" AND ")}` : "";

  const result = await pool.query(
    `
    WITH latest_interactions AS (
      SELECT DISTINCT ON (li.lead_id, li.user_id)
        li.lead_id,
        li.user_id,
        li.call_level,
        li.connected_option,
        li.interest_level,
        li.next_action
      FROM lead_interactions li
      JOIN leads ON leads.id = li.lead_id
      WHERE (li.created_at AT TIME ZONE $2)::date = $1
      ${additionalFilters}
      ORDER BY li.lead_id, li.user_id, li.created_at DESC
    )
    SELECT 
      users.name AS staff_name,
      COUNT(*) AS unique_leads,
      COUNT(*) FILTER (WHERE call_level = 'connected') AS connected,
      COUNT(*) FILTER (WHERE call_level = 'not_connected') AS not_connected,
      COUNT(*) FILTER (WHERE call_level = 'wrong_number') AS wrong_number,
      COUNT(*) FILTER (WHERE call_level IS NULL) AS no_data,
      COUNT(*) FILTER (WHERE interest_level = 'Positive') AS positive,
      COUNT(*) FILTER (WHERE interest_level = 'Warm') AS warm,
      COUNT(*) FILTER (WHERE next_action = 'Walk in') AS walk_ins
    FROM latest_interactions li
    LEFT JOIN users ON users.id = li.user_id
    GROUP BY users.id, users.name
    ORDER BY users.name;
    `,
    params
  );

  return result.rows.map((row: any) => ({
    staffName: row.staff_name ?? "Unknown",
    uniqueLeads: Number(row.unique_leads ?? 0),
    connected: Number(row.connected ?? 0),
    notConnected: Number(row.not_connected ?? 0),
    wrongNumber: Number(row.wrong_number ?? 0),
    noData: Number(row.no_data ?? 0),
    positive: Number(row.positive ?? 0),
    warm: Number(row.warm ?? 0),
    walkIns: Number(row.walk_ins ?? 0)
  }));
};

export const runRawSql = async (sql: string): Promise<RawSqlResult> => {
  if (!hasPostgres()) {
    throw new Error("Database not configured");
  }
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(sql);
  const fields =
    result.fields?.map((field) => field.name) ??
    Object.keys(result.rows?.[0] ?? {});
  return {
    command: result.command ?? "",
    rowCount: result.rowCount ?? 0,
    fields,
    rows: (result.rows as Record<string, unknown>[]) ?? []
  };
};

export const listSavedQueries = async (): Promise<SavedQuery[]> => {
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    SELECT id, name, sql, created_at, updated_at
    FROM admin_saved_queries
    ORDER BY name ASC;
  `
  );
  return result.rows.map((row: any) => ({
    id: Number(row.id),
    name: row.name,
    sql: row.sql,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ""
  }));
};

export const saveSavedQuery = async (
  name: string,
  sql: string
): Promise<SavedQuery> => {
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    INSERT INTO admin_saved_queries (name, sql)
    VALUES ($1, $2)
    ON CONFLICT (name)
    DO UPDATE SET sql = EXCLUDED.sql, updated_at = NOW()
    RETURNING id, name, sql, created_at, updated_at;
  `,
    [name, sql]
  );
  const row = result.rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    sql: row.sql,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ""
  };
};

export const deleteSavedQuery = async (id: number) => {
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    DELETE FROM admin_saved_queries
    WHERE id = $1;
  `,
    [id]
  );
  return (result.rowCount ?? 0) > 0;
};

export const updateUserEmail = async (
  oldEmail: string,
  newEmail: string
): Promise<User | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const user = store.users.find((item) => item.email === oldEmail);
    if (!user) {
      return null;
    }
    user.email = newEmail;
    const { passwordHash, ...rest } = user;
    return rest;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    UPDATE users
    SET email = $1
    WHERE email = $2
    RETURNING *;
  `,
    [newEmail, oldEmail]
  );
  if (result.rows.length === 0) {
    return null;
  }
  const row = result.rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role as UserRole,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
  };
};

export const listSchools = async (filters?: { branchId?: number; branchIds?: number[]; assignedUserId?: number }): Promise<School[]> => {
  const branchId = filters?.branchId;
  const branchIds = filters?.branchIds;
  const assignedUserId = filters?.assignedUserId;
  
  if (!hasPostgres()) {
    const store = getMemoryStore();
    let filteredSchools = [...store.schools];
    if (assignedUserId) {
      const schoolIdsWithLeads = new Set(
        store.leads
          .filter(lead => lead.assignedUserId === assignedUserId)
          .map(lead => lead.schoolId)
          .filter((id): id is number => id !== null && id !== undefined)
      );
      filteredSchools = filteredSchools.filter(school => schoolIdsWithLeads.has(school.id));
    }
    return filteredSchools.sort((a, b) => a.name.localeCompare(b.name));
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  
  const conditions: string[] = [];
  const params: number[] = [];

  // Filter by multiple branch IDs (user's accessible branches)
  if (branchIds && branchIds.length > 0) {
    const branchPlaceholders = branchIds.map((_, i) => `$${params.length + i + 1}`).join(', ');
    params.push(...branchIds);
    conditions.push(`s.branch_id IN (${branchPlaceholders})`);
  } else if (branchId !== undefined) {
    // Single branch filter (legacy)
    params.push(branchId);
    conditions.push(`s.branch_id = $${params.length}`);
  }

  if (assignedUserId !== undefined) {
    params.push(assignedUserId);
    conditions.push(`l.assigned_user_id = $${params.length}`);
  }
  
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const fromClause = assignedUserId !== undefined ? 'JOIN leads l ON l.school_id = s.id' : '';
  
  let query = `
    SELECT DISTINCT s.*, 
      b.code AS branch_code,
      b.name AS branch_name
    FROM schools s
    LEFT JOIN branches b ON b.id = s.branch_id
    ${fromClause}
    ${whereClause}
    ORDER BY s.name ASC
  `;
  
  const result = await pool.query(query, params);
  return result.rows.map((row: any) => ({
    id: Number(row.id),
    name: row.name,
    category: row.category ?? null,
    avgFees: row.avg_fees !== null && row.avg_fees !== undefined ? Number(row.avg_fees) : null,
    board: row.board ?? null,
    area: row.area ?? null,
    affordabilitySegment: row.affordability_segment ?? null,
    confidence: row.confidence !== null && row.confidence !== undefined ? Number(row.confidence) : null,
    promptContext: row.prompt_context ?? null,
    promptVersion: row.prompt_version !== null && row.prompt_version !== undefined ? Number(row.prompt_version) : 1,
    branchId: row.branch_id ? Number(row.branch_id) : undefined,
    branchCode: row.branch_code ?? null,
    branchName: row.branch_name ?? null
  }));
};

export const getSchoolById = async (id: number): Promise<School | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.schools.find((school) => school.id === id) ?? null;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT s.*,
      b.code AS branch_code,
      b.name AS branch_name
    FROM schools s
    LEFT JOIN branches b ON b.id = s.branch_id
    WHERE s.id = $1
    LIMIT 1;
  `,
    [id]
  );
  if (result.rows.length === 0) {
    return null;
  }
  const row = result.rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    category: row.category ?? null,
    avgFees: row.avg_fees !== null && row.avg_fees !== undefined ? Number(row.avg_fees) : null,
    board: row.board ?? null,
    area: row.area ?? null,
    affordabilitySegment: row.affordability_segment ?? null,
    confidence: row.confidence !== null && row.confidence !== undefined ? Number(row.confidence) : null,
    promptContext: row.prompt_context ?? null,
    promptVersion: row.prompt_version !== null && row.prompt_version !== undefined ? Number(row.prompt_version) : 1,
    branchId: row.branch_id ? Number(row.branch_id) : undefined,
    branchCode: row.branch_code ?? null,
    branchName: row.branch_name ?? null
  };
};

export const getSchoolByName = async (
  name: string
): Promise<School | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const nameLower = name.toLowerCase();
    return store.schools.find((school) => school.name.toLowerCase() === nameLower) ?? null;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT * FROM schools WHERE LOWER(name) = LOWER($1) LIMIT 1;
  `,
    [name]
  );
  if (result.rows.length === 0) {
    return null;
  }
  const row = result.rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    category: row.category ?? null,
    avgFees: row.avg_fees !== null && row.avg_fees !== undefined ? Number(row.avg_fees) : null,
    board: row.board ?? null,
    area: row.area ?? null,
    affordabilitySegment: row.affordability_segment ?? null,
    confidence: row.confidence !== null && row.confidence !== undefined ? Number(row.confidence) : null,
    promptContext: row.prompt_context ?? null,
    promptVersion: row.prompt_version !== null && row.prompt_version !== undefined ? Number(row.prompt_version) : 1
  };
};

export const createSchool = async (name: string, branchId?: number): Promise<School> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const record: School = { id: store.nextSchoolId++, name };
    store.schools.push(record);
    return record;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    INSERT INTO schools (name, branch_id)
    VALUES ($1, $2)
    ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
    RETURNING *, 
      (SELECT code FROM branches WHERE id = schools.branch_id) AS branch_code,
      (SELECT name FROM branches WHERE id = schools.branch_id) AS branch_name;
  `,
    [name, branchId ?? null]
  );
  return { 
    id: Number(result.rows[0].id), 
    name: result.rows[0].name,
    category: result.rows[0].category ?? null,
    avgFees: result.rows[0].avg_fees !== null && result.rows[0].avg_fees !== undefined ? Number(result.rows[0].avg_fees) : null,
    board: result.rows[0].board ?? null,
    area: result.rows[0].area ?? null,
    affordabilitySegment: result.rows[0].affordability_segment ?? null,
    confidence: result.rows[0].confidence !== null && result.rows[0].confidence !== undefined ? Number(result.rows[0].confidence) : null,
    promptContext: result.rows[0].prompt_context ?? null,
    promptVersion: result.rows[0].prompt_version !== null && result.rows[0].prompt_version !== undefined ? Number(result.rows[0].prompt_version) : 1,
    branchId: result.rows[0].branch_id ? Number(result.rows[0].branch_id) : undefined,
    branchCode: result.rows[0].branch_code ?? null,
    branchName: result.rows[0].branch_name ?? null
  };
};

export const addInteraction = async (
  leadId: number,
  input: InteractionInput,
  userId?: number | null
): Promise<Interaction> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    const interaction: Interaction = {
      id: store.nextInteractionId++,
      leadId,
      type: input.type,
      notes: input.notes,
      userId: userId ?? null,
      callLevel: input.callLevel ?? null,
      connectedOption: input.connectedOption ?? null,
      stream: input.stream ?? null,
      interestLevel: input.interestLevel ?? null,
      nextAction: input.nextAction ?? null,
      followupDate: input.followupDate ?? null,
      remarks: input.remarks ?? null,
      notInterestedReason: input.notInterestedReason ?? null,
      createdAt: now
    };
    store.interactions.unshift(interaction);
    const lead = store.leads.find((item) => item.id === leadId);
    if (lead) {
      lead.lastProcessedAt = now;
      if (input.followupDate) {
        lead.followupDate = input.followupDate;
      }
    }
    return interaction;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    INSERT INTO lead_interactions (
      lead_id,
      type,
      notes,
      user_id,
      call_level,
      connected_option,
      stream,
      interest_level,
      next_action,
      followup_date,
      remarks,
      not_interested_reason
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING *;
  `,
    [
      leadId,
      input.type,
      input.notes,
      userId ?? null,
      input.callLevel ?? null,
      input.connectedOption ?? null,
      input.stream ?? null,
      input.interestLevel ?? null,
      input.nextAction ?? null,
      input.followupDate ?? null,
      input.remarks ?? null,
      input.notInterestedReason ?? null
    ]
  );
  await pool.query(
    `
    UPDATE leads
    SET last_processed_at = NOW()
    WHERE id = $1;
  `,
    [leadId]
  );
  if (input.followupDate) {
    await pool.query(
      `
      UPDATE leads
      SET followup_date = $1
      WHERE id = $2;
    `,
      [input.followupDate, leadId]
    );
  }
  return mapInteractionRow(result.rows[0]);
};

export const bulkAssignLeads = async (
  leadIds: number[],
  assignedUserId: number | null,
  assignedDates?: string[]
) => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const dates = assignedDates && assignedDates.length > 0 ? assignedDates : [null];
    const dateCount = dates.length;
    
    store.leads = store.leads.map((lead) => {
      const idx = leadIds.indexOf(lead.id);
      if (idx === -1) return lead;
      const dateIndex = idx % dateCount;
      return {
        ...lead,
        assignedUserId: assignedUserId ?? null,
        assignedDate: dates[dateIndex] ?? lead.assignedDate
      };
    });
    return;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }

  if (!assignedDates || assignedDates.length === 0) {
    await pool.query(
      `
      UPDATE leads
      SET assigned_user_id = $1
      WHERE id = ANY($2::int[]);
    `,
      [assignedUserId, leadIds]
    );
  } else {
    const dateCount = assignedDates.length;
    for (let i = 0; i < leadIds.length; i++) {
      const dateIndex = i % dateCount;
      await pool.query(
        `
        UPDATE leads
        SET assigned_user_id = $1, assigned_date = $2
        WHERE id = $3;
      `,
        [assignedUserId, assignedDates[dateIndex], leadIds[i]]
      );
    }
  }
};

export const countUsers = async (): Promise<number> => {
  if (!hasPostgres()) {
    return getMemoryStore().users.length;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return 0;
  }
  const result = await pool.query(`SELECT COUNT(*)::int AS count FROM users;`);
  return Number(result.rows[0]?.count ?? 0);
};

type UserFilters = {
  name?: string;
  role?: UserRole;
  createdFrom?: string;
  createdTo?: string;
  branchId?: number;
  branchIds?: number[]; // For filtering by multiple branches (e.g., branch_admin's assigned branches)
};

export const listUsers = async (filters: UserFilters = {}): Promise<User[]> => {
  if (!hasPostgres()) {
    const { name, role, createdFrom, createdTo } = filters;
    const fromDate = createdFrom ? new Date(createdFrom) : null;
    const toDate = createdTo ? new Date(createdTo) : null;
    // Memory store has no branch filtering; return all matching
    return getMemoryStore().users
      .filter((user) => {
        if (name && !user.name.toLowerCase().includes(name.toLowerCase())) return false;
        if (role && user.role !== role) return false;
        if (fromDate && new Date(user.createdAt) < fromDate) return false;
        if (toDate && new Date(user.createdAt) > toDate) return false;
        return true;
      })
      .map(({ passwordHash, ...user }) => user);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return [];

  const conditions: string[] = [];
  const values: Array<string | number | UserRole> = [];

  if (filters.branchIds && filters.branchIds.length > 0) {
    // Filter by multiple branch IDs (for branch_admin with multiple assigned branches)
    const branchPlaceholders = filters.branchIds.map((_, i) => `$${values.length + i + 1}`).join(", ");
    values.push(...filters.branchIds);
    conditions.push(`u.id IN (SELECT user_id FROM user_branches WHERE branch_id IN (${branchPlaceholders}))`);
  } else if (filters.branchId) {
    // Single branch ID filter (backward compatibility)
    values.push(filters.branchId);
    conditions.push(`u.id IN (SELECT user_id FROM user_branches WHERE branch_id = $${values.length})`);
  }
  if (filters.name) {
    values.push(`%${filters.name}%`);
    conditions.push(`u.name ILIKE $${values.length}`);
  }
  if (filters.role) {
    values.push(filters.role);
    conditions.push(`u.role = $${values.length}`);
  }
  if (filters.createdFrom) {
    values.push(filters.createdFrom);
    conditions.push(`u.created_at >= $${values.length}`);
  }
  if (filters.createdTo) {
    values.push(filters.createdTo);
    conditions.push(`u.created_at <= $${values.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const result = await pool.query(
    `SELECT u.* FROM users u ${whereClause} ORDER BY u.id ASC;`,
    values
  );
  return result.rows.map((row: any) => {
    const { passwordHash, ...user } = mapUserRow(row);
    return user;
  });
};

export const addUserToBranch = async (userId: number, branchId: number): Promise<void> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const exists = store.userBranches.some(ub => ub.userId === userId && ub.branchId === branchId);
    if (!exists) store.userBranches.push({ userId, branchId });
    return;
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) return;
  await pool.query(
    `INSERT INTO user_branches (user_id, branch_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, branchId]
  );
};

export const getUserByEmail = async (
  email: string
): Promise<UserRecord | null> => {
  if (!hasPostgres()) {
    return (
      getMemoryStore().users.find((user) => user.email === email) ?? null
    );
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT * FROM users WHERE email = $1 LIMIT 1;
  `,
    [email]
  );
  if (result.rows.length === 0) {
    return null;
  }
  return mapUserRow(result.rows[0]);
};

export const getUserById = async (
  id: number
): Promise<UserRecord | null> => {
  if (!hasPostgres()) {
    return getMemoryStore().users.find((user) => user.id === id) ?? null;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT * FROM users WHERE id = $1 LIMIT 1;
  `,
    [id]
  );
  if (result.rows.length === 0) {
    return null;
  }
  return mapUserRow(result.rows[0]);
};

export const createUser = async (input: {
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
}): Promise<User> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    const record: UserRecord = {
      id: store.nextUserId++,
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash: input.passwordHash,
      createdAt: now
    };
    store.users.push(record);
    const { passwordHash, ...user } = record;
    return user;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    INSERT INTO users (name, email, role, password_hash)
    VALUES ($1, $2, $3, $4)
    RETURNING *;
  `,
    [input.name, input.email, input.role, input.passwordHash]
  );
  const { passwordHash, ...user } = mapUserRow(result.rows[0]);
  return user;
};

export const updateUser = async (
  id: number,
  input: {
    name: string;
    email: string;
    role: UserRole;
    passwordHash?: string | null;
  }
): Promise<User | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const index = store.users.findIndex((user) => user.id === id);
    if (index === -1) {
      return null;
    }
    const existing = store.users[index];
    const updated: UserRecord = {
      ...existing,
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash: input.passwordHash ?? existing.passwordHash
    };
    store.users[index] = updated;
    const { passwordHash, ...user } = updated;
    return user;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    UPDATE users
    SET name = $1,
        email = $2,
        role = $3,
        password_hash = COALESCE($4, password_hash)
    WHERE id = $5
    RETURNING *;
  `,
    [input.name, input.email, input.role, input.passwordHash ?? null, id]
  );
  if (result.rows.length === 0) {
    return null;
  }
  const { passwordHash, ...user } = mapUserRow(result.rows[0]);
  return user;
};

export const deleteUser = async (id: number): Promise<boolean> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const initialLength = store.users.length;
    store.users = store.users.filter((user) => user.id !== id);
    return store.users.length < initialLength;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return false;
  }
  const result = await pool.query(
    `
    DELETE FROM users WHERE id = $1;
  `,
    [id]
  );
  return (result.rowCount ?? 0) > 0;
};

export const createSession = async (input: {
  userId: number;
  tokenHash: string;
  expiresAt: string;
  currentBranchId?: number | null;
}) => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const record: SessionRecord = {
      id: store.nextSessionId++,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      currentBranchId: input.currentBranchId ?? null,
    };
    store.sessions.push(record);
    return record;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  await pool.query(
    `
    INSERT INTO user_sessions (user_id, token_hash, expires_at, current_branch_id)
    VALUES ($1, $2, $3, $4);
  `,
    [input.userId, input.tokenHash, input.expiresAt, input.currentBranchId ?? null]
  );
};

export const getSessionUser = async (
  tokenHash: string
): Promise<User | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const session = store.sessions.find((item) => item.tokenHash === tokenHash);
    if (!session) return null;
    if (new Date(session.expiresAt) <= new Date()) return null;
    const user = store.users.find((item) => item.id === session.userId);
    if (!user) return null;
    const { passwordHash, ...safeUser } = user;
    const currentBranch = session.currentBranchId != null
      ? (store.branches.find(b => b.id === session.currentBranchId) ?? null)
      : null;
    const accessibleBranches = store.userBranches
      .filter(ub => ub.userId === user.id)
      .map(ub => store.branches.find(b => b.id === ub.branchId))
      .filter((b): b is Branch => b != null);
    const accessibleIds = accessibleBranches.map((branch) => branch.id);
    if (currentBranch && !accessibleIds.includes(currentBranch.id)) {
      session.currentBranchId = user.role !== "super_admin"
        ? accessibleBranches[0]?.id ?? null
        : null;
    } else if (!currentBranch && user.role !== "super_admin" && accessibleBranches.length > 0) {
      session.currentBranchId = accessibleBranches[0].id;
    }
    const selectedBranch = session.currentBranchId != null
      ? (store.branches.find(b => b.id === session.currentBranchId) ?? null)
      : null;
    return { ...safeUser, currentBranch: selectedBranch, accessibleBranches };
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT u.*, 
      b.id AS current_branch_id, 
      b.code AS current_branch_code, 
      b.name AS current_branch_name
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN branches b ON b.id = s.current_branch_id
    WHERE s.token_hash = $1
      AND s.expires_at > NOW()
    LIMIT 1;
  `,
    [tokenHash]
  );
  if (result.rows.length === 0) {
    return null;
  }
  
  const row = result.rows[0];
  const { passwordHash, ...user } = mapUserRow(row);
  
  // Try to fetch accessible branches (may fail if branches table doesn't exist yet)
  let accessibleBranches: Branch[] = [];
  try {
    accessibleBranches = await getUserBranches(user.id);
  } catch (e) {
    // Branches table might not exist yet, ignore error
  }

  // Get current branch from session
  let currentBranch = row.current_branch_id ? {
    id: Number(row.current_branch_id),
    code: row.current_branch_code,
    name: row.current_branch_name,
    createdAt: ""
  } : null;

  // If current branch is not in accessible branches, reset to first accessible
  const accessibleIds = accessibleBranches.map(b => b.id);
  if (currentBranch && !accessibleIds.includes(currentBranch.id)) {
    console.log(`[getSessionUser] Resetting branch ${currentBranch.id} -> ${accessibleBranches[0]?.id || null} (no access)`);
    currentBranch = accessibleBranches[0] || null;
    // Update session in background
    updateSessionBranch(row.token_hash, currentBranch?.id || null).catch(() => {});
  }

  // If no branch is currently selected for a non-super-admin user, default to the first accessible branch.
  if (!currentBranch && user.role !== 'super_admin' && accessibleBranches.length > 0) {
    currentBranch = accessibleBranches[0];
    console.log(`[getSessionUser] Defaulting branch to ${currentBranch.id}`);
    updateSessionBranch(row.token_hash, currentBranch.id).catch(() => {});
  }

  return {
    ...user,
    accessibleBranches,
    currentBranch
  };
};

export const updateSessionBranch = async (
  tokenHash: string,
  branchId: number | null
) => {
  console.log('[updateSessionBranch] Updating token', tokenHash.slice(0, 8), '... to branchId:', branchId);

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const session = store.sessions.find(s => s.tokenHash === tokenHash);
    if (session) session.currentBranchId = branchId;
    console.log('[updateSessionBranch] Memory mode - updated to:', branchId);
    return;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }

  const result = await pool.query(
    `UPDATE user_sessions SET current_branch_id = $1 WHERE token_hash = $2 RETURNING current_branch_id`,
    [branchId, tokenHash]
  );
  console.log('[updateSessionBranch] DB updated rows:', result.rowCount, 'branchId:', branchId);
};

export const deleteSession = async (tokenHash: string) => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    store.sessions = store.sessions.filter(
      (session) => session.tokenHash !== tokenHash
    );
    return;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return;
  }
  await pool.query(
    `
    DELETE FROM user_sessions WHERE token_hash = $1;
  `,
    [tokenHash]
  );
};

export type UserLeadStats = {
  name: string;
  new: number;
  inProgress: number;
  closed: number;
  admitted: number;
  totalLeads: number;
};

export const getUserLeadStats = async (branchId?: number | null): Promise<UserLeadStats[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const statsMap = new Map<number, UserLeadStats>();

    const leads = branchId != null
      ? store.leads.filter(l => l.branchId === branchId)
      : store.leads;

    for (const lead of leads) {
      if (!lead.assignedUserId) continue;
      const user = store.users.find((u) => u.id === lead.assignedUserId);
      if (!user) continue;

      if (!statsMap.has(user.id)) {
        statsMap.set(user.id, { name: user.name, new: 0, inProgress: 0, closed: 0, admitted: 0, totalLeads: 0 });
      }

      const stats = statsMap.get(user.id)!;
      stats.totalLeads += 1;
      if (lead.status === "new") stats.new += 1;
      else if (lead.status === "in progress") stats.inProgress += 1;
      else if (lead.status === "closed") stats.closed += 1;
      else if (lead.status === "admitted") stats.admitted += 1;
    }

    return Array.from(statsMap.values());
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) return [];

  const values: (number)[] = [];
  const branchClause = branchId != null
    ? (values.push(branchId), `AND leads.branch_id = $${values.length}`)
    : "";

  const result = await pool.query(`
    SELECT
      users.name,
      COUNT(*) FILTER (WHERE status = 'new') AS "new",
      COUNT(*) FILTER (WHERE status = 'in progress') AS "inProgress",
      COUNT(*) FILTER (WHERE status = 'closed') AS "closed",
      COUNT(*) FILTER (WHERE status = 'admitted') AS "admitted",
      COUNT(*) AS "totalLeads"
    FROM leads
    JOIN users ON users.id = leads.assigned_user_id
    WHERE leads.assigned_user_id IS NOT NULL ${branchClause}
    GROUP BY leads.assigned_user_id, users.name
    ORDER BY users.name;
  `, values);

  return result.rows.map((row) => ({
    name: row.name as string,
    new: Number(row.new),
    inProgress: Number(row.inProgress),
    closed: Number(row.closed),
    admitted: Number(row.admitted),
    totalLeads: Number(row.totalLeads)
  }));
};

// Call List functions
type CallListInput = {
  name: string;
  userId: number;
  createdById: number;
  branchId: number;
};

const mapCallListRow = (row: any): CallList => ({
  id: Number(row.id),
  name: row.name,
  userId: Number(row.user_id),
  userName: row.user_name ?? undefined,
  createdById: Number(row.created_by),
  createdByName: row.created_by_name ?? undefined,
  branchId: Number(row.branch_id),
  branchCode: row.branch_code ?? null,
  branchName: row.branch_name ?? null,
  isActive: Boolean(row.is_active),
  itemCount: row.item_count !== undefined ? Number(row.item_count) : undefined,
  completedCount: row.completed_count !== undefined ? Number(row.completed_count) : undefined,
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ""
});

const mapCallListItemRow = (row: any): CallListItem => ({
  id: Number(row.id),
  callListId: Number(row.call_list_id),
  leadId: Number(row.lead_id),
  leadName: row.lead_name ?? undefined,
  leadPhone: row.lead_phone ?? undefined,
  leadSchoolName: row.lead_school_name ?? undefined,
  sequence: Number(row.sequence),
  status: row.status as "pending" | "done",
  completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : ""
});

export const createCallList = async (input: CallListInput): Promise<CallList> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    const newList: MemoryCallList = {
      id: store.nextCallListId++,
      name: input.name,
      userId: input.userId,
      createdById: input.createdById,
      branchId: input.branchId,
      isActive: true,
      createdAt: now,
      updatedAt: now
    };
    // Deactivate other lists for this user
    store.callLists.forEach(l => {
      if (l.userId === input.userId) l.isActive = false;
    });
    store.callLists.push(newList);
    const user = store.users.find(u => u.id === input.userId);
    const createdBy = store.users.find(u => u.id === input.createdById);
    return {
      ...newList,
      userName: user?.name,
      createdByName: createdBy?.name,
      itemCount: 0,
      completedCount: 0
    };
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`UPDATE call_lists SET is_active = false WHERE user_id = $1`, [input.userId]);
    const result = await client.query(
      `INSERT INTO call_lists (name, user_id, created_by, branch_id) VALUES ($1, $2, $3, $4) RETURNING *`,
      [input.name, input.userId, input.createdById, input.branchId]
    );
    const row = await client.query(
      `SELECT cl.*, u.name AS user_name, cb.name AS created_by_name,
         b.code AS branch_code, b.name AS branch_name,
         0 AS item_count, 0 AS completed_count
       FROM call_lists cl
       LEFT JOIN users u ON u.id = cl.user_id
       LEFT JOIN users cb ON cb.id = cl.created_by
       LEFT JOIN branches b ON b.id = cl.branch_id
      WHERE cl.id = $1`,
      [result.rows[0].id]
    );
    await client.query("COMMIT");
    return mapCallListRow(row.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const listCallLists = async (userId?: number, branchIds?: number[]): Promise<CallList[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    let filtered = store.callLists;
    if (userId) {
      filtered = filtered.filter(l => l.userId === userId);
    }
    if (branchIds && branchIds.length > 0) {
      filtered = filtered.filter(l => branchIds.includes(l.branchId));
    }
    return filtered.map(l => {
      const user = store.users.find(u => u.id === l.userId);
      const createdBy = store.users.find(u => u.id === l.createdById);
      const items = store.callListItems.filter(i => i.callListId === l.id);
      return {
        ...l,
        userName: user?.name,
        createdByName: createdBy?.name,
        itemCount: items.length,
        completedCount: items.filter(i => i.status === "done").length
      };
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }

  const conditions: string[] = [];
  const params: number[] = [];

  if (userId) {
    params.push(userId);
    conditions.push(`cl.user_id = $${params.length}`);
  }

  if (branchIds && branchIds.length > 0) {
    const branchPlaceholders = branchIds.map((_, i) => `$${params.length + i + 1}`).join(', ');
    params.push(...branchIds);
    conditions.push(`cl.branch_id IN (${branchPlaceholders})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const query = `SELECT cl.*, u.name AS user_name, cb.name AS created_by_name,
         b.code AS branch_code, b.name AS branch_name,
         (SELECT COUNT(*) FROM call_list_items WHERE call_list_id = cl.id) AS item_count,
         (SELECT COUNT(*) FROM call_list_items WHERE call_list_id = cl.id AND status = 'done') AS completed_count
       FROM call_lists cl
       LEFT JOIN users u ON u.id = cl.user_id
       LEFT JOIN users cb ON cb.id = cl.created_by
       LEFT JOIN branches b ON b.id = cl.branch_id
       ${whereClause}
       ORDER BY cl.updated_at DESC`;

  const result = await pool.query(query, params);
  return result.rows.map(mapCallListRow);
};

export const getCallList = async (id: number): Promise<CallList | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const list = store.callLists.find(l => l.id === id);
    if (!list) return null;
    const user = store.users.find(u => u.id === list.userId);
    const createdBy = store.users.find(u => u.id === list.createdById);
    const items = store.callListItems.filter(i => i.callListId === list.id);
    return {
      ...list,
      userName: user?.name,
      createdByName: createdBy?.name,
      itemCount: items.length,
      completedCount: items.filter(i => i.status === "done").length
    };
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `SELECT cl.*, u.name AS user_name, cb.name AS created_by_name,
       (SELECT COUNT(*) FROM call_list_items WHERE call_list_id = cl.id) AS item_count,
       (SELECT COUNT(*) FROM call_list_items WHERE call_list_id = cl.id AND status = 'done') AS completed_count
     FROM call_lists cl
     LEFT JOIN users u ON u.id = cl.user_id
     LEFT JOIN users cb ON cb.id = cl.created_by
     WHERE cl.id = $1`,
    [id]
  );
  return result.rows.length > 0 ? mapCallListRow(result.rows[0]) : null;
};

export const updateCallList = async (id: number, name: string): Promise<CallList | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const list = store.callLists.find(l => l.id === id);
    if (!list) return null;
    list.name = name;
    list.updatedAt = new Date().toISOString();
    return getCallList(id);
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `UPDATE call_lists SET name = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [name, id]
  );
  return result.rows.length > 0 ? mapCallListRow(result.rows[0]) : null;
};

export const deleteCallList = async (id: number): Promise<boolean> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const idx = store.callLists.findIndex(l => l.id === id);
    if (idx === -1) return false;
    store.callLists.splice(idx, 1);
    store.callListItems = store.callListItems.filter(i => i.callListId !== id);
    return true;
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return false;
  }
  const result = await pool.query(`DELETE FROM call_lists WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
};

export const getCallListItems = async (callListId: number): Promise<CallListItem[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return store.callListItems
      .filter(i => i.callListId === callListId)
      .sort((a, b) => a.sequence - b.sequence)
      .map(i => {
        const lead = store.leads.find(l => l.id === i.leadId);
        const school = lead?.schoolId ? store.schools.find(s => s.id === lead.schoolId) : null;
        return {
          ...i,
          leadName: lead?.name,
          leadPhone: lead?.phone ?? undefined,
          leadSchoolName: school?.name
        };
      });
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  const result = await pool.query(
    `SELECT cli.*, l.name AS lead_name, l.phone AS lead_phone, s.name AS lead_school_name
     FROM call_list_items cli
     LEFT JOIN leads l ON l.id = cli.lead_id
     LEFT JOIN schools s ON s.id = l.school_id
     WHERE cli.call_list_id = $1
     ORDER BY cli.sequence ASC`,
    [callListId]
  );
  return result.rows.map(mapCallListItemRow);
};

export const addCallListItems = async (
  callListId: number,
  leadIds: number[]
): Promise<CallListItem[]> => {
  if (leadIds.length === 0) {
    return [];
  }
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const list = store.callLists.find(l => l.id === callListId);
    if (!list) return [];
    const existingItems = store.callListItems.filter(i => i.callListId === callListId);
    let maxSeq = existingItems.reduce((max, i) => Math.max(max, i.sequence), 0);
    const items: CallListItem[] = [];
    const now = new Date().toISOString();
    for (const leadId of leadIds) {
      maxSeq += 1;
      const newItem: MemoryCallListItem = {
        id: store.nextCallListItemId++,
        callListId,
        leadId,
        sequence: maxSeq,
        status: "pending",
        completedAt: null,
        createdAt: now
      };
      store.callListItems.push(newItem);
      const lead = store.leads.find(l => l.id === leadId);
      items.push({
        ...newItem,
        leadName: lead?.name,
        leadPhone: lead?.phone ?? undefined
      });
    }
    list.updatedAt = now;
    return items;
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  // Get current max sequence
  const maxSeqResult = await pool.query(
    `SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM call_list_items WHERE call_list_id = $1`,
    [callListId]
  );
  let sequence = Number(maxSeqResult.rows[0].max_seq);

  const items: CallListItem[] = [];
  for (const leadId of leadIds) {
    sequence += 1;
    const result = await pool.query(
      `INSERT INTO call_list_items (call_list_id, lead_id, sequence) 
       VALUES ($1, $2, $3) 
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [callListId, leadId, sequence]
    );
    if (result.rows.length > 0) {
      items.push(mapCallListItemRow(result.rows[0]));
    }
  }
  // Update call list timestamp
  await pool.query(`UPDATE call_lists SET updated_at = NOW() WHERE id = $1`, [callListId]);
  return items;
};

export const markCallListItemDone = async (
  callListId: number,
  leadId: number
): Promise<CallListItem | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const item = store.callListItems.find(i => i.callListId === callListId && i.leadId === leadId);
    if (!item) return null;
    item.status = "done";
    item.completedAt = new Date().toISOString();
    const lead = store.leads.find(l => l.id === item.leadId);
    return {
      ...item,
      leadName: lead?.name,
      leadPhone: lead?.phone ?? undefined
    };
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `UPDATE call_list_items 
     SET status = 'done', completed_at = NOW() 
     WHERE call_list_id = $1 AND lead_id = $2 
     RETURNING *`,
    [callListId, leadId]
  );
  return result.rows.length > 0 ? mapCallListItemRow(result.rows[0]) : null;
};

export const getNextCallListItem = async (
  callListId: number,
  currentLeadId: number
): Promise<CallListItem | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const currentItem = store.callListItems.find(i => i.callListId === callListId && i.leadId === currentLeadId);
    if (!currentItem) return null;
    const nextItem = store.callListItems
      .filter(i => i.callListId === callListId && i.sequence > currentItem.sequence && i.status === "pending")
      .sort((a, b) => a.sequence - b.sequence)[0];
    if (!nextItem) return null;
    const lead = store.leads.find(l => l.id === nextItem.leadId);
    return {
      ...nextItem,
      leadName: lead?.name,
      leadPhone: lead?.phone ?? undefined
    };
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  // Get current sequence
  const currentResult = await pool.query(
    `SELECT sequence FROM call_list_items WHERE call_list_id = $1 AND lead_id = $2`,
    [callListId, currentLeadId]
  );
  if (currentResult.rows.length === 0) {
    return null;
  }
  const currentSequence = Number(currentResult.rows[0].sequence);
  
  // Get next pending item
  const result = await pool.query(
    `SELECT cli.*, l.name AS lead_name, l.phone AS lead_phone
     FROM call_list_items cli
     LEFT JOIN leads l ON l.id = cli.lead_id
     WHERE cli.call_list_id = $1 AND cli.sequence > $2 AND cli.status = 'pending'
     ORDER BY cli.sequence ASC
     LIMIT 1`,
    [callListId, currentSequence]
  );
  return result.rows.length > 0 ? mapCallListItemRow(result.rows[0]) : null;
};

// ============================================================
// Dashboard Stats
// ============================================================

export type DashboardStats = {
  stats: {
    totalLeads: number;
    admittedToday: number;
    pendingFollowups: number;
    overdueFollowups: number;
    inProgressLeads: number;
  };
  funnel: Array<{ label: string; value: number }>;
  priority: { high: number; medium: number; low: number; total: number };
  leaderboard: Array<{ name: string; leads: number; calls: number; admissions: number }>;
};

export const getDashboardStats = async (branchId?: number | null): Promise<DashboardStats> => {
  const today = new Date().toISOString().slice(0, 10);
  const in3days = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const leads = branchId ? store.leads.filter((l) => l.branchId === branchId) : store.leads;

    const admittedToday = leads.filter(
      (l) => l.status === "admitted" && l.updatedAt?.slice(0, 10) === today
    ).length;
    const pendingFollowups = leads.filter(
      (l) =>
        l.followupDate &&
        l.followupDate <= today &&
        l.status !== "admitted" &&
        l.status !== "closed"
    ).length;
    const overdueFollowups = leads.filter(
      (l) =>
        l.followupDate &&
        l.followupDate < today &&
        l.status !== "admitted" &&
        l.status !== "closed"
    ).length;

    const statusLabels: Record<string, string> = {
      new: "New",
      "in progress": "In Progress",
      closed: "Closed",
      admitted: "Admitted",
    };
    const funnel = (["new", "in progress", "closed", "admitted"] as LeadStatus[]).map((s) => ({
      label: statusLabels[s],
      value: leads.filter((l) => l.status === s).length,
    }));

    const high = leads.filter(
      (l) => l.followupDate && l.followupDate <= today && l.status !== "admitted" && l.status !== "closed"
    ).length;
    const medium = leads.filter(
      (l) =>
        l.followupDate &&
        l.followupDate > today &&
        l.followupDate <= in3days &&
        l.status !== "admitted" &&
        l.status !== "closed"
    ).length;
    const low = Math.max(0, leads.length - high - medium);

    const todayInteractions = store.interactions.filter((i) => i.createdAt?.slice(0, 10) === today);
    const userMap = new Map<number, { name: string; leads: Set<number>; calls: Set<number>; admissions: number }>();
    for (const lead of leads) {
      if (!lead.assignedUserId) continue;
      const user = store.users.find((u) => u.id === lead.assignedUserId);
      if (!user) continue;
      if (!userMap.has(user.id)) userMap.set(user.id, { name: user.name, leads: new Set(), calls: new Set(), admissions: 0 });
      const entry = userMap.get(user.id)!;
      entry.leads.add(lead.id);
      if (lead.status === "admitted" && lead.updatedAt?.slice(0, 10) === today) entry.admissions++;
    }
    for (const i of todayInteractions) {
      if (!i.userId) continue;
      userMap.get(i.userId)?.calls.add(i.leadId);
    }
    const leaderboard = Array.from(userMap.values())
      .map((e) => ({ name: e.name, leads: e.leads.size, calls: e.calls.size, admissions: e.admissions }))
      .sort((a, b) => b.admissions - a.admissions || b.calls - a.calls)
      .slice(0, 10);

    return {
      stats: {
        totalLeads: leads.length,
        admittedToday,
        pendingFollowups,
        overdueFollowups,
        inProgressLeads: leads.filter((l) => l.status === "in progress").length,
      },
      funnel,
      priority: { high, medium, low, total: leads.length },
      leaderboard,
    };
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return {
      stats: { totalLeads: 0, admittedToday: 0, pendingFollowups: 0, overdueFollowups: 0, inProgressLeads: 0 },
      funnel: [],
      priority: { high: 0, medium: 0, low: 0, total: 0 },
      leaderboard: [],
    };
  }

  const params: (number | string)[] = [];
  const branchClause = branchId ? `AND branch_id = $${(params.push(branchId), params.length)}` : "";

  const statsResult = await pool.query(
    `SELECT
       COUNT(*)                                                                                              AS total_leads,
       COUNT(*) FILTER (WHERE status = 'admitted' AND DATE(updated_at) = CURRENT_DATE)                      AS admitted_today,
       COUNT(*) FILTER (WHERE followup_date IS NOT NULL AND followup_date::date <= CURRENT_DATE
                         AND status NOT IN ('admitted','closed'))                                            AS pending_followups,
       COUNT(*) FILTER (WHERE followup_date IS NOT NULL AND followup_date::date < CURRENT_DATE
                         AND status NOT IN ('admitted','closed'))                                            AS overdue_followups,
       COUNT(*) FILTER (WHERE status = 'in progress')                                                       AS in_progress_leads,
       COUNT(*) FILTER (WHERE followup_date IS NOT NULL AND followup_date::date <= CURRENT_DATE
                         AND status NOT IN ('admitted','closed'))                                            AS priority_high,
       COUNT(*) FILTER (WHERE followup_date IS NOT NULL AND followup_date::date > CURRENT_DATE
                         AND followup_date::date <= CURRENT_DATE + INTERVAL '3 days'
                         AND status NOT IN ('admitted','closed'))                                            AS priority_medium
     FROM leads WHERE 1=1 ${branchClause}`,
    params
  );

  const p2: (number | string)[] = branchId ? [branchId] : [];
  const b2 = branchId ? `AND branch_id = $1` : "";

  const funnelResult = await pool.query(
    `SELECT status, COUNT(*) AS count
     FROM leads WHERE 1=1 ${b2}
     GROUP BY status
     ORDER BY CASE status WHEN 'new' THEN 1 WHEN 'in progress' THEN 2 WHEN 'closed' THEN 3 WHEN 'admitted' THEN 4 ELSE 5 END`,
    p2
  );

  const lb: (number | string)[] = branchId ? [branchId] : [];
  const lbBranch = branchId ? `AND l.branch_id = $1` : "";

  const leaderboardResult = await pool.query(
    `SELECT u.name,
            COUNT(DISTINCT l.id)                                                                           AS total_leads,
            COUNT(DISTINCT i.lead_id) FILTER (WHERE DATE(i.created_at) = CURRENT_DATE)                    AS calls_today,
            COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'admitted' AND DATE(l.updated_at) = CURRENT_DATE) AS admitted_today
     FROM users u
     JOIN leads l ON l.assigned_user_id = u.id ${lbBranch}
     LEFT JOIN lead_interactions i ON i.lead_id = l.id AND i.user_id = u.id
     WHERE u.role = 'staff'
     GROUP BY u.id, u.name
     ORDER BY admitted_today DESC, calls_today DESC
     LIMIT 10`,
    lb
  );

  const row = statsResult.rows[0];
  const totalLeads = Number(row.total_leads);
  const high = Number(row.priority_high);
  const medium = Number(row.priority_medium);

  const statusLabels: Record<string, string> = {
    new: "New",
    "in progress": "In Progress",
    closed: "Closed",
    admitted: "Admitted",
  };

  return {
    stats: {
      totalLeads,
      admittedToday: Number(row.admitted_today),
      pendingFollowups: Number(row.pending_followups),
      overdueFollowups: Number(row.overdue_followups),
      inProgressLeads: Number(row.in_progress_leads),
    },
    funnel: funnelResult.rows.map((r: Record<string, unknown>) => ({
      label: statusLabels[r.status as string] ?? String(r.status),
      value: Number(r.count),
    })),
    priority: { high, medium, low: Math.max(0, totalLeads - high - medium), total: totalLeads },
    leaderboard: leaderboardResult.rows.map((r: Record<string, unknown>) => ({
      name: r.name as string,
      leads: Number(r.total_leads),
      calls: Number(r.calls_today),
      admissions: Number(r.admitted_today),
    })),
  };
};

export const clearCallListItems = async (callListId: number): Promise<boolean> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    store.callListItems = store.callListItems.filter(i => i.callListId !== callListId);
    const list = store.callLists.find(l => l.id === callListId);
    if (list) list.updatedAt = new Date().toISOString();
    return true;
  }
  // PostgreSQL path continues below
  if (false) {
    return false;
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return false;
  }
  await pool.query(`DELETE FROM call_list_items WHERE call_list_id = $1`, [callListId]);
  await pool.query(`UPDATE call_lists SET updated_at = NOW() WHERE id = $1`, [callListId]);
  return true;
};

export const getActiveCallListForUser = async (userId: number): Promise<CallList | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const activeList = store.callLists
      .filter(l => l.userId === userId && l.isActive)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (!activeList) return null;
    const user = store.users.find(u => u.id === activeList.userId);
    const createdBy = store.users.find(u => u.id === activeList.createdById);
    const items = store.callListItems.filter(i => i.callListId === activeList.id);
    return {
      ...activeList,
      userName: user?.name,
      createdByName: createdBy?.name,
      itemCount: items.length,
      completedCount: items.filter(i => i.status === "done").length
    };
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `SELECT cl.*, u.name AS user_name, cb.name AS created_by_name,
       (SELECT COUNT(*) FROM call_list_items WHERE call_list_id = cl.id) AS item_count,
       (SELECT COUNT(*) FROM call_list_items WHERE call_list_id = cl.id AND status = 'done') AS completed_count
     FROM call_lists cl
     LEFT JOIN users u ON u.id = cl.user_id
     LEFT JOIN users cb ON cb.id = cl.created_by
     WHERE cl.user_id = $1 AND cl.is_active = true
     ORDER BY cl.updated_at DESC
     LIMIT 1`,
    [userId]
  );
  return result.rows.length > 0 ? mapCallListRow(result.rows[0]) : null;
};

export const setActiveCallList = async (userId: number, callListId: number): Promise<boolean> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    // Deactivate all other lists for this user
    store.callLists.forEach(l => {
      if (l.userId === userId) l.isActive = false;
    });
    // Activate the selected list
    const list = store.callLists.find(l => l.id === callListId && l.userId === userId);
    if (!list) return false;
    list.isActive = true;
    list.updatedAt = new Date().toISOString();
    return true;
  }
  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return false;
  }
  // Deactivate all other lists for this user
  await pool.query(`UPDATE call_lists SET is_active = false WHERE user_id = $1`, [userId]);
  // Activate the selected list
  const result = await pool.query(
    `UPDATE call_lists SET is_active = true, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
    [callListId, userId]
  );
  return (result.rowCount ?? 0) > 0;
};

export const listStudentAssessments = async (options?: {
  studentName?: string;
  studentId?: number;
  branchId?: number;
}): Promise<any[]> => {
  await ensureTable();
  const pool = getPool();
  if (!pool) return [];

  let query = `
    SELECT 
      sa.*,
      b.name as branch_name
    FROM student_assessments sa
    LEFT JOIN branches b ON b.id = sa.branch_id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (options?.studentName) {
    params.push(`%${options.studentName}%`);
    query += ` AND sa.student_name ILIKE $${params.length}`;
  }
  if (options?.studentId) {
    params.push(options.studentId);
    query += ` AND sa.student_id = $${params.length}`;
  }
  if (options?.branchId) {
    params.push(options.branchId);
    query += ` AND sa.branch_id = $${params.length}`;
  }

  query += ` ORDER BY sa.student_name ASC, sa.test_date ASC`;

  const result = await pool.query(query, params);
  return result.rows.map((row) => ({
    id: Number(row.id),
    studentId: row.student_id ? Number(row.student_id) : null,
    studentName: row.student_name,
    branchId: row.branch_id ? Number(row.branch_id) : null,
    branchName: row.branch_name,
    testName: row.test_name,
    testDate: new Date(row.test_date).toISOString().slice(0, 10),
    totalScore: Number(row.total_score),
    maxScore: Number(row.max_score),
    percentage: Number(row.percentage),
    subjectScores: typeof row.subject_scores === 'string' ? JSON.parse(row.subject_scores) : row.subject_scores,
    strengths: Array.isArray(row.strengths) ? row.strengths : [],
    weaknesses: Array.isArray(row.weaknesses) ? row.weaknesses : [],
    createdAt: new Date(row.created_at).toISOString()
  }));
};

export const createStudentAssessment = async (input: {
  studentId?: number | null;
  studentName: string;
  branchId?: number | null;
  testName: string;
  testDate: string;
  totalScore: number;
  maxScore?: number;
  percentage?: number;
  subjectScores: Record<string, any>;
  strengths?: string[];
  weaknesses?: string[];
}) => {
  await ensureTable();
  const pool = getPool();
  if (!pool) throw new Error("Database not connected");

  const maxScore = input.maxScore ?? 100;
  const percentage = input.percentage ?? Math.round((input.totalScore / maxScore) * 100);

  const result = await pool.query(
    `INSERT INTO student_assessments (
      student_id, student_name, branch_id, test_name, test_date, 
      total_score, max_score, percentage, subject_scores, strengths, weaknesses
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *`,
    [
      input.studentId ?? null,
      input.studentName,
      input.branchId ?? null,
      input.testName,
      input.testDate,
      input.totalScore,
      maxScore,
      percentage,
      JSON.stringify(input.subjectScores),
      input.strengths ?? [],
      input.weaknesses ?? []
    ]
  );
  return result.rows[0];
};

export const seedStudentAssessments = async () => {
  await ensureTable();
  const pool = getPool();
  if (!pool) return;

  const countRes = await pool.query(`SELECT COUNT(*)::int as count FROM student_assessments`);
  if (countRes.rows[0].count > 0) {
    return; // Already seeded
  }

  const branchRes = await pool.query(`SELECT id FROM branches LIMIT 1`);
  const branchId = branchRes.rows[0]?.id ?? 1;

  // Realistic sample students with 3 progressive tests
  const students = [
    // --- TOP IMPROVING STUDENTS ---
    {
      name: "Aarav Sharma",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 54, max: 100, pct: 54,
          subjects: { Physics: { score: 50, max: 100, topics: { Mechanics: 55, Optics: 45 } }, Chemistry: { score: 56, max: 100, topics: { Organic: 50, Inorganic: 62 } }, Mathematics: { score: 56, max: 100, topics: { Calculus: 50, Algebra: 62 } } },
          strengths: ["Algebra"], weaknesses: ["Calculus", "Optics"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 72, max: 100, pct: 72,
          subjects: { Physics: { score: 70, max: 100, topics: { Mechanics: 75, Optics: 65 } }, Chemistry: { score: 74, max: 100, topics: { Organic: 72, Inorganic: 76 } }, Mathematics: { score: 72, max: 100, topics: { Calculus: 70, Algebra: 74 } } },
          strengths: ["Algebra", "Mechanics"], weaknesses: ["Optics"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 91, max: 100, pct: 91,
          subjects: { Physics: { score: 90, max: 100, topics: { Mechanics: 92, Optics: 88 } }, Chemistry: { score: 92, max: 100, topics: { Organic: 90, Inorganic: 94 } }, Mathematics: { score: 91, max: 100, topics: { Calculus: 90, Algebra: 92 } } },
          strengths: ["Mechanics", "Inorganic Chemistry", "Calculus", "Algebra"], weaknesses: [] }
      ]
    },
    {
      name: "Sneha Reddy",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 58, max: 100, pct: 58,
          subjects: { Physics: { score: 52, max: 100, topics: { Thermodynamics: 50, Waves: 54 } }, Chemistry: { score: 62, max: 100, topics: { Physical: 60, Organic: 64 } }, Mathematics: { score: 60, max: 100, topics: { Vectors: 60, CoordinateGeometry: 60 } } },
          strengths: ["Organic Chemistry"], weaknesses: ["Thermodynamics"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 76, max: 100, pct: 76,
          subjects: { Physics: { score: 74, max: 100, topics: { Thermodynamics: 72, Waves: 76 } }, Chemistry: { score: 80, max: 100, topics: { Physical: 78, Organic: 82 } }, Mathematics: { score: 74, max: 100, topics: { Vectors: 75, CoordinateGeometry: 73 } } },
          strengths: ["Organic Chemistry", "Physical Chemistry"], weaknesses: ["Thermodynamics"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 93, max: 100, pct: 93,
          subjects: { Physics: { score: 92, max: 100, topics: { Thermodynamics: 90, Waves: 94 } }, Chemistry: { score: 96, max: 100, topics: { Physical: 95, Organic: 97 } }, Mathematics: { score: 91, max: 100, topics: { Vectors: 92, CoordinateGeometry: 90 } } },
          strengths: ["Organic Chemistry", "Waves", "Physical Chemistry"], weaknesses: [] }
      ]
    },
    {
      name: "Rohan Varma",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 48, max: 100, pct: 48,
          subjects: { Physics: { score: 45, max: 100, topics: { Electromagnetism: 40, Kinematics: 50 } }, Chemistry: { score: 50, max: 100, topics: { PeriodicTable: 55, Thermodynamics: 45 } }, Mathematics: { score: 49, max: 100, topics: { Trigonometry: 45, Probability: 53 } } },
          strengths: ["Periodic Table"], weaknesses: ["Electromagnetism", "Trigonometry"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 68, max: 100, pct: 68,
          subjects: { Physics: { score: 66, max: 100, topics: { Electromagnetism: 64, Kinematics: 68 } }, Chemistry: { score: 70, max: 100, topics: { PeriodicTable: 75, Thermodynamics: 65 } }, Mathematics: { score: 68, max: 100, topics: { Trigonometry: 65, Probability: 71 } } },
          strengths: ["Periodic Table", "Probability"], weaknesses: ["Electromagnetism"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 85, max: 100, pct: 85,
          subjects: { Physics: { score: 84, max: 100, topics: { Electromagnetism: 82, Kinematics: 86 } }, Chemistry: { score: 88, max: 100, topics: { PeriodicTable: 90, Thermodynamics: 86 } }, Mathematics: { score: 83, max: 100, topics: { Trigonometry: 80, Probability: 86 } } },
          strengths: ["Periodic Table", "Kinematics", "Probability"], weaknesses: ["Trigonometry"] }
      ]
    },
    {
      name: "Pooja Hegde",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 60, max: 100, pct: 60,
          subjects: { Physics: { score: 58, max: 100, topics: { Mechanics: 60, Magnetism: 56 } }, Chemistry: { score: 62, max: 100, topics: { Organic: 60, Inorganic: 64 } }, Mathematics: { score: 60, max: 100, topics: { Calculus: 58, Matrices: 62 } } },
          strengths: ["Inorganic Chemistry"], weaknesses: ["Magnetism"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 75, max: 100, pct: 75,
          subjects: { Physics: { score: 72, max: 100, topics: { Mechanics: 74, Magnetism: 70 } }, Chemistry: { score: 78, max: 100, topics: { Organic: 76, Inorganic: 80 } }, Mathematics: { score: 75, max: 100, topics: { Calculus: 74, Matrices: 76 } } },
          strengths: ["Inorganic Chemistry", "Organic Chemistry"], weaknesses: [] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 89, max: 100, pct: 89,
          subjects: { Physics: { score: 87, max: 100, topics: { Mechanics: 88, Magnetism: 86 } }, Chemistry: { score: 92, max: 100, topics: { Organic: 90, Inorganic: 94 } }, Mathematics: { score: 88, max: 100, topics: { Calculus: 88, Matrices: 88 } } },
          strengths: ["Inorganic Chemistry", "Organic Chemistry", "Mechanics"], weaknesses: [] }
      ]
    },
    {
      name: "Vikram Sengupta",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 55, max: 100, pct: 55,
          subjects: { Physics: { score: 54, max: 100, topics: { CurrentElectricity: 50, Mechanics: 58 } }, Chemistry: { score: 58, max: 100, topics: { ChemicalBonding: 60, Organic: 56 } }, Mathematics: { score: 53, max: 100, topics: { Sequences: 55, Integration: 51 } } },
          strengths: ["Chemical Bonding"], weaknesses: ["Current Electricity", "Integration"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 70, max: 100, pct: 70,
          subjects: { Physics: { score: 68, max: 100, topics: { CurrentElectricity: 66, Mechanics: 70 } }, Chemistry: { score: 74, max: 100, topics: { ChemicalBonding: 76, Organic: 72 } }, Mathematics: { score: 68, max: 100, topics: { Sequences: 70, Integration: 66 } } },
          strengths: ["Chemical Bonding", "Mechanics"], weaknesses: ["Integration"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 84, max: 100, pct: 84,
          subjects: { Physics: { score: 83, max: 100, topics: { CurrentElectricity: 82, Mechanics: 84 } }, Chemistry: { score: 88, max: 100, topics: { ChemicalBonding: 90, Organic: 86 } }, Mathematics: { score: 81, max: 100, topics: { Sequences: 84, Integration: 78 } } },
          strengths: ["Chemical Bonding", "Organic Chemistry", "Sequences"], weaknesses: ["Integration"] }
      ]
    },

    // --- STRUGGLING / DECLINING STUDENTS ---
    {
      name: "Karan Johar",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 78, max: 100, pct: 78,
          subjects: { Physics: { score: 80, max: 100, topics: { Kinematics: 85, Optics: 75 } }, Chemistry: { score: 82, max: 100, topics: { Polymers: 85, Organic: 79 } }, Mathematics: { score: 72, max: 100, topics: { Matrices: 78, Calculus: 66 } } },
          strengths: ["Kinematics", "Polymers"], weaknesses: ["Calculus"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 64, max: 100, pct: 64,
          subjects: { Physics: { score: 65, max: 100, topics: { Kinematics: 70, Optics: 60 } }, Chemistry: { score: 68, max: 100, topics: { Polymers: 70, Organic: 66 } }, Mathematics: { score: 59, max: 100, topics: { Matrices: 65, Calculus: 53 } } },
          strengths: ["Polymers"], weaknesses: ["Calculus", "Optics"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 51, max: 100, pct: 51,
          subjects: { Physics: { score: 52, max: 100, topics: { Kinematics: 55, Optics: 49 } }, Chemistry: { score: 55, max: 100, topics: { Polymers: 58, Organic: 52 } }, Mathematics: { score: 46, max: 100, topics: { Matrices: 50, Calculus: 42 } } },
          strengths: [], weaknesses: ["Calculus", "Optics", "Organic Chemistry"] }
      ]
    },
    {
      name: "Meera Nair",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 74, max: 100, pct: 74,
          subjects: { Physics: { score: 72, max: 100, topics: { ModernPhysics: 76, Waves: 68 } }, Chemistry: { score: 78, max: 100, topics: { Electrochemistry: 80, Biomolecules: 76 } }, Mathematics: { score: 72, max: 100, topics: { Trigonometry: 75, Sets: 69 } } },
          strengths: ["Electrochemistry"], weaknesses: ["Waves"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 61, max: 100, pct: 61,
          subjects: { Physics: { score: 58, max: 100, topics: { ModernPhysics: 62, Waves: 54 } }, Chemistry: { score: 66, max: 100, topics: { Electrochemistry: 70, Biomolecules: 62 } }, Mathematics: { score: 59, max: 100, topics: { Trigonometry: 62, Sets: 56 } } },
          strengths: ["Electrochemistry"], weaknesses: ["Waves", "Sets"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 49, max: 100, pct: 49,
          subjects: { Physics: { score: 48, max: 100, topics: { ModernPhysics: 50, Waves: 46 } }, Chemistry: { score: 52, max: 100, topics: { Electrochemistry: 55, Biomolecules: 49 } }, Mathematics: { score: 47, max: 100, topics: { Trigonometry: 48, Sets: 46 } } },
          strengths: [], weaknesses: ["Waves", "Biomolecules", "Sets"] }
      ]
    },
    {
      name: "Deepak Chawla",
      tests: [
        { name: "Test 1 - Diagnostic", date: "2026-06-15", total: 69, max: 100, pct: 69,
          subjects: { Physics: { score: 70, max: 100, topics: { Mechanics: 72, Gravitation: 68 } }, Chemistry: { score: 71, max: 100, topics: { Equilibrium: 72, Solutions: 70 } }, Mathematics: { score: 66, max: 100, topics: { ConicSections: 65, Functions: 67 } } },
          strengths: ["Mechanics"], weaknesses: ["Conic Sections"] },
        { name: "Test 2 - Midterm Assessment", date: "2026-07-20", total: 58, max: 100, pct: 58,
          subjects: { Physics: { score: 58, max: 100, topics: { Mechanics: 60, Gravitation: 56 } }, Chemistry: { score: 60, max: 100, topics: { Equilibrium: 62, Solutions: 58 } }, Mathematics: { score: 56, max: 100, topics: { ConicSections: 52, Functions: 60 } } },
          strengths: ["Equilibrium"], weaknesses: ["Conic Sections", "Gravitation"] },
        { name: "Test 3 - Final Mock Exam", date: "2026-08-25", total: 47, max: 100, pct: 47,
          subjects: { Physics: { score: 46, max: 100, topics: { Mechanics: 48, Gravitation: 44 } }, Chemistry: { score: 50, max: 100, topics: { Equilibrium: 52, Solutions: 48 } }, Mathematics: { score: 45, max: 100, topics: { ConicSections: 40, Functions: 50 } } },
          strengths: [], weaknesses: ["Conic Sections", "Gravitation", "Solutions"] }
      ]
    }
  ];

  for (const s of students) {
    for (const t of s.tests) {
      await createStudentAssessment({
        studentName: s.name,
        branchId,
        testName: t.name,
        testDate: t.date,
        totalScore: t.total,
        maxScore: t.max,
        percentage: t.pct,
        subjectScores: t.subjects,
        strengths: t.strengths,
        weaknesses: t.weaknesses
      });
    }
  }
};

