/** Postgres URL resolution: `POSTGRES_URL` (Vercel/Supabase) then `DATABASE_URL`. */
export const getDatabaseUrl = (): string | null => {
  if (process.env.POSTGRES_URL) {
    return process.env.POSTGRES_URL;
  }
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  return null;
};
