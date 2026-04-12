import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getPool, hasPostgres } from "@/lib/db";

export const GET = async (request: Request) => {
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

  const { searchParams } = new URL(request.url);
  const staffId = searchParams.get("staffId");
  const schoolId = searchParams.get("schoolId");
  const minDaysOverdue = searchParams.get("minDaysOverdue");
  const maxDaysOverdue = searchParams.get("maxDaysOverdue");

  try {
    let query = `
      SELECT 
        l.id as lead_id,
        l.name as student_name,
        l.parent_name,
        l.phone,
        s.name as school_name,
        s.id as school_id,
        l.followup_date,
        (CURRENT_DATE - l.followup_date)::int as days_overdue,
        u.id as staff_id,
        u.name as assigned_to,
        u.email as staff_email,
        l.comments,
        MAX(i.created_at) as last_interaction_date,
        CASE 
          WHEN MAX(i.created_at) IS NOT NULL 
          THEN EXTRACT(DAY FROM (CURRENT_DATE - MAX(i.created_at)::date))::int
          ELSE NULL
        END as days_since_last_interaction
      FROM leads l
      JOIN users u ON l.assigned_user_id = u.id
      LEFT JOIN schools s ON l.school_id = s.id
      LEFT JOIN lead_interactions i ON l.id = i.lead_id
      WHERE l.status = 'in progress'
        AND l.followup_date IS NOT NULL
        AND l.followup_date < CURRENT_DATE
    `;

    const params: any[] = [];
    let paramIndex = 1;

    if (staffId) {
      query += ` AND u.id = $${paramIndex}`;
      params.push(Number(staffId));
      paramIndex++;
    }

    if (schoolId) {
      query += ` AND l.school_id = $${paramIndex}`;
      params.push(Number(schoolId));
      paramIndex++;
    }

    query += ` GROUP BY l.id, l.name, l.parent_name, l.phone, s.name, s.id, l.followup_date, u.id, u.name, u.email, l.comments`;

    if (minDaysOverdue) {
      query += ` HAVING (CURRENT_DATE - l.followup_date) >= $${paramIndex}`;
      params.push(Number(minDaysOverdue));
      paramIndex++;
    }

    if (maxDaysOverdue) {
      query += ` ${minDaysOverdue ? 'AND' : 'HAVING'} (CURRENT_DATE - l.followup_date) <= $${paramIndex}`;
      params.push(Number(maxDaysOverdue));
      paramIndex++;
    }

    query += ` ORDER BY (CURRENT_DATE - l.followup_date) DESC, l.followup_date ASC`;

    const result = await pool.query(query, params);
    
    console.log('Detail query:', query);
    console.log('Detail params:', params);
    console.log('Detail result count:', result.rows.length);

    return NextResponse.json({ data: result.rows });
  } catch (err) {
    console.error("Error fetching delayed followups detail:", err);
    return NextResponse.json(
      { error: "Failed to fetch delayed followups detail" },
      { status: 500 }
    );
  }
};
