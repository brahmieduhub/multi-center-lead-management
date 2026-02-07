import { Pool } from "@neondatabase/serverless";
import {
  getDefaultStatus,
  type Interaction,
  type InteractionInput,
  type Lead,
  type LeadInput
} from "./types";

type StorageMode = "postgres" | "memory";

type MemoryStore = {
  leads: Lead[];
  interactions: Interaction[];
  nextId: number;
  nextInteractionId: number;
};

const getMemoryStore = (): MemoryStore => {
  const globalRef = globalThis as typeof globalThis & {
    __leadStore?: MemoryStore;
  };

  if (!globalRef.__leadStore) {
    globalRef.__leadStore = {
      leads: [],
      interactions: [],
      nextId: 1,
      nextInteractionId: 1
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
    CREATE TABLE IF NOT EXISTS leads (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      company TEXT,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      source TEXT,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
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

export const getStorageMode = (): StorageMode =>
  hasPostgres() ? "postgres" : "memory";

export const listLeads = async (): Promise<Lead[]> => {
  if (!hasPostgres()) {
    const store = getMemoryStore();
    return [...store.leads].sort((a, b) => b.id - a.id);
  }

  await ensureTable();
  const pool = getPool();
  if (!pool) {
    return [];
  }
  const result = await pool.query(`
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
    INSERT INTO leads (name, email, company, phone, status, source, notes)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *;
  `,
    [
      input.name,
      input.email ?? null,
      input.company ?? null,
      input.phone ?? null,
      status,
      input.source ?? null,
      input.notes ?? null
    ]
  );

  return mapRow(result.rows[0]);
};

export const updateLead = async (
  id: number,
  input: LeadInput
): Promise<Lead | null> => {
  const status = getDefaultStatus(input.status);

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
        updated_at = NOW()
    WHERE id = $8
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
