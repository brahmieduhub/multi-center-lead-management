import { NextResponse } from "next/server";

// ⚠️ WARNING: THIS ENDPOINT EXPOSES ALL ENVIRONMENT VARIABLES INCLUDING SECRETS!
// DELETE THIS FILE AFTER DEBUGGING!

export const GET = async () => {
  const allEnv: Record<string, string> = {};
  
  // Get all environment variables
  for (const [key, value] of Object.entries(process.env)) {
    allEnv[key] = value || '';
  }
  
  // Separate database-related ones for easier viewing
  const dbKeys = Object.keys(allEnv).filter(key => 
    key.includes('DATABASE') || 
    key.includes('POSTGRES') || 
    key.includes('DB_') ||
    key.includes('SUPABASE')
  );
  
  const dbEnv: Record<string, string> = {};
  dbKeys.forEach(key => {
    dbEnv[key] = allEnv[key];
  });
  
  return NextResponse.json({
    warning: "⚠️ THIS EXPOSES ALL SECRETS - DELETE AFTER DEBUGGING!",
    databaseRelated: dbEnv,
    allEnvironmentVariables: allEnv,
    totalCount: Object.keys(allEnv).length
  }, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    }
  });
};
