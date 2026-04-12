import { NextResponse } from "next/server";

export const GET = async () => {
  // Get all environment variable keys that might be related to database
  const allEnvKeys = Object.keys(process.env);
  
  const dbRelatedKeys = allEnvKeys.filter(key => 
    key.includes('DATABASE') || 
    key.includes('POSTGRES') || 
    key.includes('DB') ||
    key.includes('SUPABASE')
  );
  
  // Check specific variables we're looking for
  const checks = {
    leadmulticenter_POSTGRES_URL: {
      exists: !!process.env.leadmulticenter_POSTGRES_URL,
      length: process.env.leadmulticenter_POSTGRES_URL?.length || 0,
      startsWithPostgres: process.env.leadmulticenter_POSTGRES_URL?.startsWith('postgres') || false
    },
    DATABASE_URL: {
      exists: !!process.env.DATABASE_URL,
      length: process.env.DATABASE_URL?.length || 0,
      startsWithPostgres: process.env.DATABASE_URL?.startsWith('postgres') || false
    }
  };
  
  // Find any variables ending with _POSTGRES_URL
  const postgresUrlVars = allEnvKeys.filter(key => key.endsWith('_POSTGRES_URL'));
  
  return NextResponse.json({
    dbRelatedKeys,
    postgresUrlVars,
    checks,
    totalEnvVars: allEnvKeys.length,
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV
  });
};
