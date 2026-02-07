import { Pool } from "@neondatabase/serverless";
import {
  getDefaultStatus,
  type Interaction,
  type InteractionInput,
  type Lead,
  type LeadInput,
  type User,
  type UserRole
} from "./types";

type StorageMode = "postgres" | "memory";

type MemoryStore = {
  leads: Lead[];
  interactions: Interaction[];
  users: UserRecord[];
  sessions: SessionRecord[];
  nextId: number;
  nextInteractionId: number;
  nextUserId: number;
  nextSessionId: number;
};

type UserRecord = User & { passwordHash: string };
type SessionRecord = {
  id: number;
  userId: number;
  tokenHash: string;
  expiresAt: string;
};

const getMemoryStore = (): MemoryStore => {
  const globalRef = globalThis as typeof globalThis & {
    __leadStore?: MemoryStore;
  };

  if (!globalRef.__leadStore) {
    globalRef.__leadStore = {
      leads: [],
      interactions: [],
      users: [],
      sessions: [],
      nextId: 1,
      nextInteractionId: 1,
      nextUserId: 1,
      nextSessionId: 1
    };
  }

  return globalRef.__leadStore;
};

const hasPostgres = () => Boolean(process.env.DATABASE_URL);

const getPool = (() => {
  let pool: Pool | null = null;
  return () => {
    if (!hasPostgres()) {
      return null;
    }
    if (!pool) {
      pool = new Pool({ connectionString: process.env.DATABASE_URL });
    }
    return pool;
  };
})();

const ensureTable = async () => {
  if (!hasPostgres()) {
    return;
  }

  const pool = getPool();
  if (!pool) {
    return;
  }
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
      assigned_user_id INTEGER REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS assigned_user_id INTEGER REFERENCES users(id);
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS lead_interactions (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL
    );
  `);
};

const mapRow = (row: any): Lead => ({
  id: Number(row.id),
  name: row.name,
  email: row.email ?? null,
  company: row.company ?? null,
  phone: row.phone ?? null,
  status: row.status,
  source: row.source ?? null,
  notes: row.notes ?? null,
  assignedUserId: row.assigned_user_id ?? null,
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ""
});

const mapInteractionRow = (row: any): Interaction => ({
  id: Number(row.id),
  leadId: Number(row.lead_id),
  type: row.type,
  notes: row.notes,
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

export const listLeads = async (
  assignedUserId?: number
): Promise<Lead[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const filtered = assignedUserId
      ? store.leads.filter((lead) => lead.assignedUserId === assignedUserId)
      : store.leads;
    return [...filtered].sort((a, b) => b.id - a.id);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  const result = assignedUserId
    ? await pool.query(
        `
      SELECT *
      FROM leads
      WHERE assigned_user_id = $1
      ORDER BY id DESC;
    `,
        [assignedUserId]
      )
    : await pool.query(`
      SELECT *
      FROM leads
      ORDER BY id DESC;
    `);
  return result.rows.map(mapRow);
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
    SELECT *
    FROM leads
    WHERE id = $1
    LIMIT 1;
  `,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return mapRow(result.rows[0]);
};

export const createLead = async (input: LeadInput): Promise<Lead> => {
  const status = getDefaultStatus(input.status);
  const assignedUserId = input.assignedUserId ?? null;

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    const lead: Lead = {
      id: store.nextId++,
      name: input.name,
      email: input.email ?? null,
      company: input.company ?? null,
      phone: input.phone ?? null,
      status,
      source: input.source ?? null,
      notes: input.notes ?? null,
      assignedUserId,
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
      name,
      email,
      company,
      phone,
      status,
      source,
      notes,
      assigned_user_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *;
  `,
    [
      input.name,
      input.email ?? null,
      input.company ?? null,
      input.phone ?? null,
      status,
      input.source ?? null,
      input.notes ?? null,
      assignedUserId
    ]
  );

  return mapRow(result.rows[0]);
};

export const updateLead = async (
  id: number,
  input: LeadInput
): Promise<Lead | null> => {
  const status = getDefaultStatus(input.status);
  const assignedUserId = input.assignedUserId ?? null;

  if (!hasPostgres()) {
    const store = getMemoryStore();
    const index = store.leads.findIndex((lead) => lead.id === id);
    if (index === -1) {
      return null;
    }

    const existing = store.leads[index];
    const updated: Lead = {
      ...existing,
      name: input.name,
      email: input.email ?? null,
      company: input.company ?? null,
      phone: input.phone ?? null,
      status,
      source: input.source ?? null,
      notes: input.notes ?? null,
      assignedUserId,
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
  const result = await pool.query(
    `
    UPDATE leads
    SET name = $1,
        email = $2,
        company = $3,
        phone = $4,
        status = $5,
        source = $6,
        notes = $7,
        assigned_user_id = $8,
        updated_at = NOW()
    WHERE id = $9
    RETURNING *;
  `,
    [
      input.name,
      input.email ?? null,
      input.company ?? null,
      input.phone ?? null,
      status,
      input.source ?? null,
      input.notes ?? null,
      assignedUserId,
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

export const addInteraction = async (
  leadId: number,
  input: InteractionInput
): Promise<Interaction> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    const interaction: Interaction = {
      id: store.nextInteractionId++,
      leadId,
      type: input.type,
      notes: input.notes,
      createdAt: now
    };
    store.interactions.unshift(interaction);
    return interaction;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    throw new Error("Database not configured");
  }
  const result = await pool.query(
    `
    INSERT INTO lead_interactions (lead_id, type, notes)
    VALUES ($1, $2, $3)
    RETURNING *;
  `,
    [leadId, input.type, input.notes]
  );
  return mapInteractionRow(result.rows[0]);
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

export const listUsers = async (): Promise<User[]> => {
  if (!hasPostgres()) {
    return getMemoryStore().users.map(({ passwordHash, ...user }) => user);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  const result = await pool.query(`SELECT * FROM users ORDER BY id ASC;`);
  return result.rows.map((row: any) => {
    const { passwordHash, ...user } = mapUserRow(row);
    return user;
  });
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
}) => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const record: SessionRecord = {
      id: store.nextSessionId++,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt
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
    INSERT INTO user_sessions (user_id, token_hash, expires_at)
    VALUES ($1, $2, $3);
  `,
    [input.userId, input.tokenHash, input.expiresAt]
  );
};

export const getSessionUser = async (
  tokenHash: string
): Promise<User | null> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    const session = store.sessions.find(
      (item) => item.tokenHash === tokenHash
    );
    if (!session) {
      return null;
    }
    if (new Date(session.expiresAt) <= new Date()) {
      return null;
    }
    const user = store.users.find((item) => item.id === session.userId);
    if (!user) {
      return null;
    }
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return null;
  }
  const result = await pool.query(
    `
    SELECT u.*
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1
      AND s.expires_at > NOW()
    LIMIT 1;
  `,
    [tokenHash]
  );
  if (result.rows.length === 0) {
    return null;
  }
  const { passwordHash, ...user } = mapUserRow(result.rows[0]);
  return user;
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
