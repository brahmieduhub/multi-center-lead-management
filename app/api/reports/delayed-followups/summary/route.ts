import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getPool, hasPostgres } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!hasPostgres()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 500 }
    );
  }

  const pool = getPool();
  if (!pool) {
    return NextResponse.json(
      { error: "Database not available" },
      { status: 500 }
    );
  }

  try {
    const result = await pool.query(`
      SELECT 
        u.id as staff_id,
        u.name as staff_name,
        u.email as staff_email,
        COUNT(l.id)::int as delayed_followups_count,
        MIN(l.followup_date) as oldest_delayed_date,
        MAX(l.followup_date) as newest_delayed_date,
        MAX(CURRENT_DATE - l.followup_date)::int as max_days_overdue
      FROM leads l
      JOIN users u ON l.assigned_user_id = u.id
      WHERE l.status = 'in progress'
        AND l.followup_date IS NOT NULL
        AND l.followup_date < CURRENT_DATE
      GROUP BY u.id, u.name, u.email
      ORDER BY delayed_followups_count DESC
    `);

    return NextResponse.json({ data: result.rows });
  } catch (err) {
    console.error("Error fetching delayed followups summary:", err);
    return NextResponse.json(
      { error: "Failed to fetch delayed followups summary" },
      { status: 500 }
    );
  }
};
